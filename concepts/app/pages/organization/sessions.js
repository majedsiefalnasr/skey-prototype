import {uiLocale} from '../../core/locale.js'
import {canPerformOrganizationAction} from './access.js'
import {createFieldProblem, fadeInMessage, reducedMotion} from '../../core/state-fade.js'

export const ORGANIZATION_SESSION_STATE_KEY = 'skey-proto-organization-session-actions'

export function readOrganizationSessionState(storage) {
  try {
    const saved = JSON.parse(storage.getItem(ORGANIZATION_SESSION_STATE_KEY) || '{}')
    return {
      revokedApplicationIds: Array.isArray(saved.revokedApplicationIds) ? saved.revokedApplicationIds : [],
      terminatedDatabaseIds: Array.isArray(saved.terminatedDatabaseIds) ? saved.terminatedDatabaseIds : [],
      auditEvents: Array.isArray(saved.auditEvents) ? saved.auditEvents : [],
    }
  } catch {
    return {revokedApplicationIds: [], terminatedDatabaseIds: [], auditEvents: []}
  }
}

export function renderOrganizationSessionTarget(kind, row, encodeHtml) {
  const terminating = kind === 'terminate'
  const label = terminating ? 'Database session' : 'Application session'
  const title = terminating
    ? `${encodeHtml(row.id)} · ${encodeHtml(row.workload)}`
    : encodeHtml(row.user)
  const firstLabel = terminating ? 'Account' : 'Device'
  const firstValue = terminating ? row.account : row.device
  const secondLabel = terminating ? 'Current operation' : 'Branch'
  const secondValue = terminating ? row.query : row.branch

  return `<div data-organization-session-summary class="flex items-start gap-3"><span class="flex size-9 flex-none items-center justify-center rounded-md bg-surface text-muted"><svg width="17" height="17" aria-hidden="true"><use href="#i-${terminating ? 'flow' : 'user'}" /></svg></span><div class="min-w-0"><span class="block text-caption font-medium text-muted">${uiLocale.t(label)}</span><strong class="mt-0.5 block text-subtitle leading-5 text-ink">${title}</strong></div></div><dl class="mt-3 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 border-t border-line pt-3 text-xs"><dt class="text-muted">${uiLocale.t(firstLabel)}</dt><dd class="m-0 min-w-0 break-words text-ink">${encodeHtml(firstValue)}</dd><dt class="text-muted">${uiLocale.t(secondLabel)}</dt><dd class="m-0 min-w-0 break-words text-ink">${encodeHtml(secondValue)}</dd></dl>`
}

export function createOrganizationSessionActions({root, role, data, storage, toast, encodeHtml, rerender, trapFocus, releaseFocus}) {
  const dialog = document.getElementById('organization-session-dialog')
  const form = document.getElementById('organization-session-form')
  const title = document.getElementById('organization-session-title')
  const description = document.getElementById('organization-session-description')
  const target = document.getElementById('organization-session-target')
  const reason = document.getElementById('organization-session-reason')
  const error = document.getElementById('organization-session-error')
  const confirm = document.getElementById('organization-session-confirm')
  let pending = null
  const problem = createFieldProblem()
  const clearReasonProblem = () => problem(reason, error, '')

  function close() {
    if (!dialog.classList.contains('open')) return
    dialog.classList.remove('open')
    pending = null
    releaseFocus()
  }

  function open(kind, id) {
    const rows = kind === 'terminate' ? data.databaseSessions : data.applicationSessions
    const row = rows.find(candidate => candidate.id === id)
    const action = kind === 'terminate' ? 'terminate-database-session' : 'revoke-session'
    if (!row || !canPerformOrganizationAction(role, action, row)) return
    pending = {kind, row, action}
    form.reset()
    clearReasonProblem()
    refreshLocale()
    dialog.classList.add('open')
    trapFocus(dialog.querySelector('.dlg'))
  }

  function refreshLocale() {
    if (!pending) return
    const terminating = pending.kind === 'terminate'
    title.textContent = uiLocale.t(terminating ? 'Terminate database session' : 'Revoke application session')
    description.textContent = terminating
      ? uiLocale.t('The selected database workload will be interrupted immediately.')
      : uiLocale.t('The selected user will be signed out from this device immediately.')
    confirm.textContent = uiLocale.t(terminating ? 'Terminate session' : 'Revoke session')
    target.innerHTML = renderOrganizationSessionTarget(pending.kind, pending.row, encodeHtml)
  }

  function submit(event) {
    event.preventDefault()
    if (!pending) return
    const operationalReason = reason.value.trim()
    if (!operationalReason) {
      problem(reason, error, uiLocale.t('Enter an operational reason before continuing.'))
      reason.focus()
      return
    }
    if (!canPerformOrganizationAction(role, pending.action, pending.row)) {
      error.textContent = uiLocale.t('This session is protected or outside your permitted scope.')
      fadeInMessage(error, reducedMotion())
      return
    }

    const state = readOrganizationSessionState(storage)
    const terminating = pending.kind === 'terminate'
    const idKey = terminating ? 'terminatedDatabaseIds' : 'revokedApplicationIds'
    if (!state[idKey].includes(pending.row.id)) state[idKey].push(pending.row.id)
    const now = new Date()
    // The audit table sorts by timestamp string, newest first (real
    // data-list engine, not array-insertion order like the old hand-
    // rolled table) — real wall-clock "now" can predate the fixture
    // rows' hardcoded dates (e.g. under Playwright's fixed test clock),
    // which would sort a freshly-created event behind them. Anchoring to
    // one minute after the latest known event (fixture rows + any prior
    // session-action event) guarantees each new entry sorts first,
    // regardless of what "now" the environment reports.
    const latestKnown = [...data.auditRows, ...state.auditEvents].reduce(
      (latest, row) => (row.timestamp > latest ? row.timestamp : latest),
      '0000-00-00 00:00'
    )
    const anchor = new Date(`${latestKnown.replace(' ', 'T')}:00`)
    const effectiveNow = anchor > now ? new Date(anchor.getTime() + 60000) : now
    const timestamp = effectiveNow.toLocaleString('sv-SE', {hour12: false}).slice(0, 16)
    state.auditEvents.unshift({
      id: `audit-session-${now.getTime()}`,
      timestamp,
      actor: 'Majed Sief Alnasr',
      action: terminating ? 'Terminated session' : 'Revoked session',
      object: terminating ? pending.row.id : `${pending.row.user} · ${pending.row.device}`,
      source: 'Organization Center',
      result: 'Success',
      reason: operationalReason.slice(0, 160),
      inManagerScope: pending.row.inManagerScope === true,
    })
    storage.setItem(ORGANIZATION_SESSION_STATE_KEY, JSON.stringify(state))
    close()
    toast({tone: 'ok', title: terminating ? 'Database session terminated' : 'Application session revoked'})
    rerender()
  }

  function clickDialog(event) {
    if (event.target === dialog || event.target.closest('.c-close')) close()
  }

  function keydown(event) {
    if (event.key === 'Escape' && dialog.classList.contains('open')) {
      event.preventDefault()
      close()
    }
  }

  // Delegated on `root` (not attached per-button) because the data-list
  // engine backing the Application/Database sessions tables regenerates
  // its own canvas innerHTML on every internal search/sort/filter/page
  // change — a direct per-button listener would go stale after the first
  // such re-render, since those buttons live inside a "State" column
  // cell the engine redraws independently of organization.js's own
  // render() cycle.
  function clickRoot(event) {
    const button = event.target.closest('[data-organization-session-action]')
    if (!button || !root.contains(button)) return
    open(button.dataset.organizationSessionAction, button.dataset.sessionId)
  }

  function bind() {
    root.addEventListener('click', clickRoot)
    dialog.addEventListener('click', clickDialog)
    form.addEventListener('submit', submit)
    reason.addEventListener('input', clearReasonProblem)
    document.addEventListener('keydown', keydown)
  }

  function dispose() {
    root.removeEventListener('click', clickRoot)
    dialog.removeEventListener('click', clickDialog)
    form.removeEventListener('submit', submit)
    reason.removeEventListener('input', clearReasonProblem)
    document.removeEventListener('keydown', keydown)
  }

  // The page rebuilds these actions when the language changes (organization.js), so an
  // open dialog hands its state to the new instance, which repaints it in place (#190).
  function snapshot() {
    return dialog.classList.contains('open') ? pending : null
  }

  function restore(state) {
    if (!state) return
    pending = state
    refreshLocale()
  }

  return {bind, open, dispose, refreshLocale, snapshot, restore}
}
