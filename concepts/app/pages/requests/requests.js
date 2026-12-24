// PROTOTYPE: two throwaway takes on Employee Requests, one state.
// A1 = modal, B1 = responsive drawer.

import {uiLocale} from '../../core/locale.js'
import {nextTab} from '../../core/tabs.js'
import {pageHead} from '../../components/page-head.js'
import {escapeHtml, icon, field, textarea, viewRow, searchBox, countTabs, emptyState, setFieldError, TABLE_CLASS, ROW_BUTTON_CLASS, VIEW_LIST_CLASS, SECTION_TITLE_CLASS} from '../../components/collab/fields.js'
import {PEOPLE, VIEWERS, TYPES, ACTIONS, HOST_SCREEN, DOC_STATUS, createSamples, stageState, stageDone, isLate, isVisible, canSeeSalary, needsFinancialCorrection, actionsFor, awaits, apply, priorStages, transferTargets} from './model.js'
import {CHIP_CLASS, selectInput, textInput} from '../../components/collab/fields.js'

const {t} = uiLocale
const tr = (key, values = {}) => Object.entries(values).reduce((text, [name, value]) => text.replace(`{${name}}`, value), t(key))
const local = value => (uiLocale.getLocale() === 'ar' ? value.ar : value.en)
const esc = value => escapeHtml(String(value))
const person = id => esc(local(PEOPLE[id].name))
const ltr = value => `<bdi dir="ltr">${esc(value)}</bdi>`

const STATUS = {
  pending: ['warn', 'Pending'],
  returned: ['warn', 'Returned for correction'],
  info: ['fix', 'Awaiting information'],
  approved: ['ok', 'Approved'],
  rejected: ['danger', 'Rejected'],
  withdrawn: ['gray', 'Withdrawn'],
}
const STAGE_STATE = {
  done: ['ok', 'i-check', 'Done'],
  current: ['warn', 'i-clock', 'Waiting now'],
  waiting: ['gray', 'i-clock', 'Not reached'],
  returned: ['warn', 'i-reply', 'Returned'],
  rejected: ['danger', 'i-x', 'Rejected'],
  skipped: ['gray', 'i-next', 'Skipped'],
}
const DECISION = {approved: ['ok', 'Approved'], rejected: ['danger', 'Rejected'], returned: ['warn', 'Returned']}

const badge = (tone, text) => `<span class="badge ${tone}">${esc(t(text))}</span>`
const statusBadges = r => badge(...STATUS[r.status]) + (r.docStatus && DOC_STATUS[r.docStatus] ? badge(...DOC_STATUS[r.docStatus]) : '') + (isLate(r) ? badge('danger', 'Late') : '') + ((r.cycle || 1) > 1 ? badge('gray', tr('Cycle {n}', {n: r.cycle})) : '')
const button = ({label, attrs, tone = 'out', iconName = ''}) =>
  `<button type="button" class="lbtn ${tone} touch:min-h-11" ${attrs}>${iconName ? icon(iconName) : ''}${esc(t(label))}</button>`
const iconButton = ({label, iconName, attrs, flip = false}) =>
  `<button type="button" class="ibtn touch:min-h-11 touch:min-w-11" aria-label="${esc(t(label))}" title="${esc(t(label))}" ${attrs}><span class="inline-flex${flip ? ' rtl:-scale-x-100' : ''}">${icon(iconName, 15)}</span></button>`
const card = (title, body, extra = '') =>
  `<section class="min-w-0 rounded-lg border border-line bg-surface p-4${extra}"><h2 class="${SECTION_TITLE_CLASS} mb-3">${esc(t(title))}</h2>${body}</section>`

function ruleText(s) {
  if (s.skipped) return t(s.skipped)
  const parts = []
  if (s.parallel) parts.push(t('Parallel stage'))
  if (s.approvers.length >= 2) {
    if (s.mode === 'any') parts.push(t('Any one approval is enough'))
    else if (s.mode === 'min') parts.push(tr('At least {n} of {m} must approve', {n: s.min, m: s.approvers.length}))
    else parts.push(t('All must approve'))
    if (s.rejectPolicy === 'majority') parts.push(t('Majority continues'))
    else parts.push(t('Decisive reject'))
  }
  if (s.slaHours) parts.push(tr('SLA: {n}h', {n: s.slaHours}))
  return parts.join(' · ')
}

function detailsList(r, viewer) {
  const rows = r.rows.map(([label, value]) =>
    viewRow(label, value.secret && !canSeeSalary(r, viewer) ? `<span class="inline-flex items-center gap-1 text-muted">${icon('i-lock', 12)}${esc(t('Hidden for your role'))}</span>` : `<span dir="auto">${esc(local(value))}</span>`)
  )
  const docRow = r.docStatus && DOC_STATUS[r.docStatus] ? viewRow('Document status', badge(...DOC_STATUS[r.docStatus])) : ''
  const hostRow = HOST_SCREEN[r.type] ? viewRow('Host screen', esc(t(HOST_SCREEN[r.type]))) : ''
  return `<dl class="${VIEW_LIST_CLASS}">${viewRow('Request type', esc(t(TYPES[r.type])))}${hostRow}${viewRow('Requester', person(r.requester))}${viewRow('Created', ltr(r.created))}${viewRow('Due date', ltr(r.due))}${docRow}${rows.join('')}</dl>`
}

const attachments = r =>
  r.attachments.length
    ? `<ul class="m-0 flex list-none flex-wrap gap-2 p-0">${r.attachments.map(name => `<li class="inline-flex items-center gap-1.5 rounded-md border border-line px-2 py-1 text-body">${icon('i-clip', 13)}${ltr(name)}</li>`).join('')}</ul>`
    : `<p class="text-body text-muted">${esc(t('No attachments'))}</p>`

/** Internal notes are for approvers only. */
const visibleHistory = (r, viewer) => r.history.filter(e => !e.internal || r.requester !== viewer)

const historyList = (r, viewer) =>
  `<ol class="m-0 grid list-none gap-3 p-0">${visibleHistory(r, viewer)
    .slice()
    .reverse()
    .map(
      e => `<li class="min-w-0 border-s-2 border-line ps-3">
        <p class="text-body text-ink"><strong>${person(e.actor)}</strong> · ${esc(t(e.action))}${e.targetPerson ? ` · ${person(e.targetPerson)}` : e.targetStage != null ? ` · ${esc(t(r.stages[e.targetStage].name))}` : ''}${e.internal ? ` ${badge('fix', 'Internal')}` : ''}</p>
        <p class="text-xs text-muted">${ltr(e.at)}</p>
        ${e.reason ? `<p class="mt-1 rounded-md bg-[var(--line-2)] px-2 py-1 text-body [overflow-wrap:anywhere]" dir="auto">${esc(local(e.reason))}</p>` : ''}
      </li>`
    )
    .join('')}</ol>`

const initials = id => local(PEOPLE[id].name).split(' ').map(part => part[0]).join('')
const avatar = (id, large = false) => `<span class="event-initial-avatar relative ms-0! shrink-0 overflow-hidden ${large ? 'size-12!' : ''}" aria-hidden="true">${esc(initials(id))}<img src="/concepts/assets/requests/${id}.svg" alt="" class="absolute inset-0 size-full object-cover" onerror="this.remove()"></span>`
const personTrigger = (a, index, label, cls = CHIP_CLASS) => `<button type="button" class="${cls} cursor-pointer touch:min-h-11" data-person="${a.id}" data-person-stage="${index}" aria-expanded="false">${avatar(a.id)}${label}</button>`

function approverRow(a, s, index) {
  const decision = a.decision ? badge(...DECISION[a.decision]) : badge('gray', stageDone(s) ? 'Not needed' : 'No decision yet')
  return `<li class="flex flex-wrap items-center justify-between gap-2">
    <span class="min-w-0 text-body">${personTrigger(a, index, person(a.id))} <span class="text-muted">${esc(t(PEOPLE[a.id].role))}</span>
    ${a.delegateFor ? `<span class="block text-xs text-muted">${esc(tr('Delegated by {name}', {name: local(PEOPLE[a.delegateFor].name)}))}</span>` : ''}
    ${a.reassignedBy ? `<span class="block text-xs text-muted">${esc(tr('Reassigned by {name}', {name: local(PEOPLE[a.reassignedBy].name)}))}</span>` : ''}
    ${a.at ? `<span class="block text-xs text-muted">${ltr(a.at)}</span>` : ''}</span>${decision}</li>`
}

export function createRequests({toast, trapFocus, releaseFocus}) {
  const doc = document
  const view = () => doc.querySelector('.requests-view')
  const control = id => doc.getElementById(id)
  const asked = new URLSearchParams(location.search).get('variant')
  const fresh = () => ({tab: 'awaiting', q: '', openId: null, queue: [], pending: null, target: '', editAmount: '', approvalTab: 'path', drafts: {}})
  let samples = createSamples()
  let state = fresh()
  let variant = ['modal', 'drawer'].includes(asked) ? asked : 'modal'
  let autoAdvance = false
  const isDrawer = () => variant !== 'modal'
  let viewer = 'ahmed'
  let overlay = null
  let personCard = null
  let personAnchor = null
  let cardPinned = false

  function hidePersonCard() {
    if (personAnchor) {
      personAnchor.setAttribute('aria-expanded', 'false')
      personAnchor.removeAttribute('aria-describedby')
    }
    if (personCard?.matches(':popover-open')) personCard.hidePopover()
    personCard?.remove()
    personCard = personAnchor = null
    cardPinned = false
  }

  function showPersonCard(anchor, pin = false) {
    if (personAnchor === anchor && personCard) {
      if (pin && cardPinned) hidePersonCard()
      else if (pin) cardPinned = true
      return
    }
    hidePersonCard()
    const r = record()
    const stage = r?.stages[Number(anchor.dataset.personStage)]
    const a = stage?.approvers.find(a => a.id === anchor.dataset.person)
    if (!a || !isVisible(r, viewer)) return
    const role = PEOPLE[a.id].role
    const department = {'Direct manager': 'Operations', 'General manager': 'Management', 'Finance manager': 'Finance', 'HR manager': 'Human resources', 'Procurement officer': 'Procurement'}[role] || 'Operations'
    const panel = doc.createElement('div')
    panel.id = 'request-person-card'
    panel.className = 'fixed z-[200] m-0 w-72 max-w-[calc(100vw-16px)] rounded-lg border border-line bg-surface p-3 text-ink shadow-shell pointer-events-none'
    panel.setAttribute('role', 'tooltip')
    if ('showPopover' in panel) panel.popover = 'manual'
    panel.innerHTML = `<div class="flex items-center gap-3">${avatar(a.id, true)}<div class="min-w-0"><p class="font-semibold text-body">${person(a.id)}</p><p class="text-xs text-muted">${esc(t(role))} · ${esc(t(department))}</p></div></div><div class="mt-3 border-t border-line pt-2"><div class="flex flex-wrap items-center justify-between gap-1"><span class="text-xs text-muted">${esc(t('Stage decision'))}</span>${a.decision ? badge(...DECISION[a.decision]) : badge('gray', stageDone(stage) ? 'Not needed' : 'No decision yet')}</div>${a.at ? `<p class="mt-1 text-xs text-muted">${ltr(a.at)}</p>` : ''}${a.delegateFor ? `<p class="mt-1 text-body">${esc(tr('On behalf of {name}', {name: local(PEOPLE[a.delegateFor].name)}))}</p>` : ''}</div>`
    doc.body.append(panel)
    if ('showPopover' in panel) panel.showPopover()
    anchor.setAttribute('aria-expanded', 'true')
    anchor.setAttribute('aria-describedby', panel.id)
    personAnchor = anchor
    personCard = panel
    cardPinned = pin
    positionPersonCard()
  }

  function positionPersonCard() {
    if (!personAnchor?.isConnected || !personCard) return hidePersonCard()
    const box = personAnchor.getBoundingClientRect()
    const panel = personCard
    const above = box.bottom + 6 + panel.offsetHeight > innerHeight - 8
    const top = above ? box.top - 6 - panel.offsetHeight : box.bottom + 6
    panel.style.top = `${Math.max(8, Math.min(top, innerHeight - panel.offsetHeight - 8))}px`
    panel.style.left = `${Math.min(Math.max(8, box.left + box.width / 2 - panel.offsetWidth / 2), innerWidth - panel.offsetWidth - 8)}px`
  }

  doc.addEventListener('pointerover', event => {
    const anchor = event.target.closest?.('[data-person]')
    if (anchor && overlay?.box.contains(anchor) && event.pointerType !== 'touch' && !cardPinned) showPersonCard(anchor)
  })
  doc.addEventListener('pointerout', event => {
    if (!cardPinned && personAnchor?.contains(event.target) && !personAnchor.contains(event.relatedTarget) && !personCard?.contains(event.relatedTarget)) hidePersonCard()
    if (!cardPinned && personCard?.contains(event.target) && !personCard.contains(event.relatedTarget) && !personAnchor?.contains(event.relatedTarget)) hidePersonCard()
  })
  doc.addEventListener('focusin', event => {
    const anchor = event.target.closest?.('[data-person]')
    if (anchor && overlay?.box.contains(anchor) && anchor.matches(':focus-visible')) showPersonCard(anchor)
    else if (personCard && !cardPinned && !personCard.contains(event.target)) hidePersonCard()
  })
  doc.addEventListener('pointerdown', event => {
    if (personCard && !personCard.contains(event.target) && !event.target.closest?.('[data-person]')) hidePersonCard()
  }, true)
  doc.addEventListener('keydown', event => {
    if (event.key === 'Escape' && personCard) {
      event.preventDefault()
      event.stopImmediatePropagation()
      hidePersonCard()
    }
  }, true)
  doc.addEventListener('scroll', () => { if (personCard) { if (cardPinned) positionPersonCard(); else hidePersonCard() } }, true)
  window.addEventListener('resize', hidePersonCard)

  let active = false
  let bound = null

  const record = () => samples.find(r => r.id === state.openId)
  const visible = () => samples.filter(r => isVisible(r, viewer))
  const inTab = {awaiting: r => awaits(r, viewer), mine: r => r.requester === viewer, all: () => true}
  const listed = () => {
    const q = state.q.trim().toLocaleLowerCase()
    return visible()
      .filter(inTab[state.tab])
      .filter(r => !q || [r.id, local(r.title), local(PEOPLE[r.requester].name), t(TYPES[r.type])].join(' ').toLocaleLowerCase().includes(q))
  }
  const waitingOn = r => {
    if (r.status === 'returned' || r.status === 'info') return person(r.requester)
    if (r.status !== 'pending') return '—'
    const s = r.stages[r.current]
    return s.approvers.filter(a => !a.decision).map(a => person(a.id)).join(uiLocale.getLocale() === 'ar' ? '، ' : ', ')
  }

  /* ---------- shared list ---------- */

  function rows() {
    const items = listed()
    if (!items.length) return emptyState({iconName: 'i-check', title: 'Nothing here', body: state.tab === 'awaiting' ? 'No request is waiting for you.' : 'No request matches this view.'})
    const open = r => `<button type="button" class="${ROW_BUTTON_CLASS} touch:min-h-11" data-open="${r.id}" data-fk="open-${r.id}"><span dir="auto">${esc(local(r.title))}</span></button>`
    return `<div class="hidden overflow-x-auto rounded-lg border border-line bg-surface md:block"><table class="${TABLE_CLASS}">
        <thead><tr>${['Request', 'Requester', 'Status', 'Waiting on', 'Due date'].map(h => `<th scope="col">${esc(t(h))}</th>`).join('')}</tr></thead>
        <tbody>${items
          .map(r => `<tr${r.id === state.openId ? ' class="bg-[var(--line-2)]" aria-current="true"' : ''}><td>${open(r)}<span class="block text-xs text-muted">${ltr(r.id)} · ${esc(t(TYPES[r.type]))}</span></td><td>${person(r.requester)}</td><td><span class="flex flex-wrap gap-1">${statusBadges(r)}</span></td><td>${waitingOn(r)}</td><td class="whitespace-nowrap">${ltr(r.due)}</td></tr>`)
          .join('')}</tbody></table></div>
      <ul class="m-0 grid list-none gap-2 p-0 md:hidden">${items
        .map(r => `<li class="rounded-lg border border-line bg-surface p-3">${open(r)}<p class="text-xs text-muted">${ltr(r.id)} · ${person(r.requester)} · ${ltr(r.due)}</p><p class="mt-1 flex flex-wrap gap-1">${statusBadges(r)}</p></li>`)
        .join('')}</ul>`
  }

  function listHtml() {
    const all = visible()
    const tabs = [
      {value: 'awaiting', text: 'Awaiting me'},
      {value: 'mine', text: 'My requests'},
      {value: 'all', text: 'All I can see'},
    ].map(tab => ({...tab, count: all.filter(inTab[tab.value]).length, attrs: `data-fk="tab-${tab.value}"`}))
    return `${pageHead({t, section: t('Experimental'), title: t('Employee Requests'), note: tr('Viewing as {name}, {role}', {name: local(PEOPLE[viewer].name), role: t(PEOPLE[viewer].role)})})}
      <div class="px-4 [.d1_&]:px-0">
        ${countTabs({label: 'Request views', tabs, current: state.tab})}
        <div class="flex py-3">${searchBox({id: 'request-search', label: 'Search requests', value: state.q})}</div>
        <div data-rows>${rows()}</div>
      </div>`
  }

  /* ---------- shared record parts ---------- */

  function pager() {
    const index = state.queue.indexOf(state.openId)
    return `<span class="inline-flex flex-none items-center gap-1" role="group" aria-label="${esc(t('Record navigation'))}">
      ${iconButton({label: 'Previous record', iconName: 'i-prev', flip: true, attrs: `data-step="-1" data-fk="prev"${index <= 0 ? ' disabled' : ''}`})}
      <span class="whitespace-nowrap text-xs text-muted">${ltr(`${index + 1} / ${state.queue.length}`)}</span>
      ${iconButton({label: 'Next record', iconName: 'i-next', flip: true, attrs: `data-step="1" data-fk="next"${index >= state.queue.length - 1 ? ' disabled' : ''}`})}
    </span>`
  }

  const actionButton = action =>
    button({label: ACTIONS[action].label, tone: ACTIONS[action].tone || 'out', attrs: `data-action="${action}" data-fk="act-${action}"`})

  const noActions = r => `<p class="text-body text-muted">${esc(t(needsFinancialCorrection(r) ? 'Already disbursed. Changes need a financial correction.' : r.status === 'pending' ? 'No action for you at this step.' : 'This request needs no action from you.'))}</p>`

  const reasonField = (r, {required, label = 'Reason'}) =>
    field({id: 'request-reason', label, required, wide: true, control: textarea({id: 'request-reason', value: state.drafts[r.id] || '', rows: isDrawer() ? 2 : 3, required, placeholder: t('Write a short, clear note')})})

  const impact = {
    reject: 'Your rejection is recorded. The stage ends if the required approvals are no longer possible.',
    return: 'The requester corrects and resubmits. It comes back to this stage and earlier approvals stay.',
    previous: 'The selected stage and subsequent stages decide again.',
    delegate: 'The colleague decides on your behalf.',
    reassign: 'The colleague becomes the assigned approver.',
    info: 'The request pauses until the requester replies. Decisions already made stay.',
    remind: 'Sends a reminder to the pending approvers for this overdue stage.',
    escalate: 'Flags the overdue stage for the next responsible manager.',
    revoke: 'Your decision is removed and the request waits at your stage again.',
    reopen: 'Starts a new approval cycle on the current stage and keeps all earlier history.',
    withdraw: 'The request is closed and leaves every approver’s queue.',
    resubmit: 'Choose whether this is a minor clarification or a material change that restarts approval.',
    reply: 'The request returns to the approver who asked.',
  }

  function timeline(r) {
    return `<ol class="m-0 grid list-none p-0">${r.stages
      .map((s, i) => {
        const [tone, iconName, text] = STAGE_STATE[stageState(r, i)]
        const last = i === r.stages.length - 1
        return `<li class="relative min-w-0 ps-8 ${last ? '' : 'pb-4'}">
          ${last ? '' : '<span class="absolute top-6 bottom-0 start-[11px] w-0.5 bg-line" aria-hidden="true"></span>'}
          <span class="badge ${tone} absolute top-0 start-0 grid! size-6 place-items-center rounded-full! p-0!" aria-hidden="true">${icon(iconName, 12)}</span>
          <div class="flex flex-wrap items-center justify-between gap-2"><h3 class="text-body font-semibold text-ink">${esc(t(s.name))}</h3><span class="text-xs text-muted">${esc(t(text))}</span></div>
          ${ruleText(s) ? `<p class="text-xs text-muted">${esc(ruleText(s))}</p>` : ''}
          ${s.skipped ? '' : approverChips(s, i)}
        </li>`
      })
      .join('')}</ol>`
  }

  const approverChips = (s, index) => `<div class="mt-2 flex flex-wrap items-center gap-1">${s.approvers.slice(0, 3).map(a => personTrigger(a, index, `${person(a.id)}${a.decision ? badge(...DECISION[a.decision]) : ''}`)).join('')}${s.approvers.length > 3 ? `<details><summary class="lbtn out cursor-pointer touch:min-h-11" aria-label="${esc(t('All approvers'))}">${ltr(`+${s.approvers.length - 3}`)}</summary><ul class="m-0 mt-1 grid list-none gap-2 rounded-md border border-line bg-surface p-2 shadow-shell">${s.approvers.map(a => approverRow(a, s, index)).join('')}</ul></details>` : ''}</div>`

  function composer(r) {
    const action = state.pending
    if (!action) return ''
    const options = action === 'previous' ? priorStages(r).map(i => [String(i), r.stages[i].name]) : ['delegate', 'reassign'].includes(action) ? transferTargets(r, viewer).map(id => [id, local(PEOPLE[id].name)]) : action === 'resubmit' && r.status === 'returned' ? [['clarify', 'Add attachment or clarification (keep earlier approvals)'], ['material', 'Material change (restart approval from stage 1)']] : null
    const amountField = action === 'resubmit' && state.target === 'material' && r.amount != null
      ? field({id: 'request-amount', label: 'New amount (EGP)', control: textInput({id: 'request-amount', type: 'number', value: state.editAmount || String(r.amount), extra: {min: 1, step: 100, dir: 'ltr'}})})
      : ''
    return `<h3 class="mb-1 text-body font-semibold">${esc(t(ACTIONS[action].label))}</h3>${impact[action] ? `<p class="mb-2 text-xs text-muted">${esc(t(impact[action]))}</p>` : ''}
      ${options ? field({id: 'request-target', label: action === 'previous' ? 'Target stage' : action === 'resubmit' ? 'Change type' : 'Target approver', required: true, control: selectInput({id: 'request-target', value: state.target || (action === 'resubmit' ? 'clarify' : ''), options: action === 'resubmit' ? options : [['', 'Select an option'], ...options], extra: {required: true}})}) : ''}
      ${amountField}
      ${reasonField(r, {required: !!ACTIONS[action].reason, label: ACTIONS[action].reason ? 'Reason' : 'Note (optional)'})}
      `
  }

  function footerActions(r) {
    const available = actionsFor(r, viewer)
    const action = state.pending
    if (action) return `${button({label: 'Back', attrs: 'data-cancel data-fk="cancel"'})}${button({label: ACTIONS[action].label, tone: ACTIONS[action].tone || 'pri', attrs: 'data-confirm data-fk="confirm"'})}`
    if (!available.length) return `<span class="me-auto">${noActions(r)}</span>${button({label: 'Close', attrs: 'data-close data-fk="done"'})}`
    const primary = available.filter(a => ['approve', 'resubmit', 'reply'].includes(a))
    const secondary = available.filter(a => ['reject', 'return', 'withdraw'].includes(a))
    const more = available.filter(a => !primary.includes(a) && !secondary.includes(a))
    return `${more.length ? `<details class="relative me-auto"><summary class="lbtn out cursor-pointer touch:min-h-11" data-fk="more">${esc(t('More actions'))}</summary><div class="absolute bottom-full start-0 z-10 mb-1 grid gap-1 rounded-md border border-line bg-surface p-1.5 shadow-shell whitespace-nowrap">${more.map(actionButton).join('')}</div></details>` : ''}${secondary.map(actionButton).join('')}${primary.map(actionButton).join('')}`
  }

  const documentInfo = r => `${card('Request details', detailsList(r, viewer))}${card('Attachments', attachments(r))}`

  function approvalTabs(r) {
    return `<section class="rec-tabgroup min-w-0 rounded-lg border border-line bg-surface p-3"><div class="rec-tabs sticky [top:0] [z-index:2] flex gap-0.5 bg-surface [border-bottom:1px_solid_var(--line)] mb-3" role="tablist" aria-label="${esc(t('Approval stages'))}">${[['path', 'Approval path'], ['history', 'History']].map(([key, label]) => `<button type="button" class="rec-tab ${state.approvalTab === key ? 'on' : ''} [padding:var(--ds-space-075)_var(--ds-space-100)] [font-size:13px]! font-medium! text-muted! bg-transparent! border-0! [border-bottom:2px_solid_transparent]! [cursor:pointer] [&.on]:text-accent! [&.on]:[border-bottom-color:var(--accent)]! [&:hover:not(.on)]:text-ink! [&:hover:not(.on)]:bg-[var(--line-2)]! [&:focus-visible]:[outline:2px_solid_var(--focus)] [&:focus-visible]:[outline-offset:-2px] touch:min-h-11" role="tab" id="request-tab-${key}" aria-controls="request-panel-${key}" aria-selected="${state.approvalTab === key}" tabindex="${state.approvalTab === key ? 0 : -1}" data-approval-tab="${key}">${esc(t(label))}</button>`).join('')}</div><div class="rec-tabpanel" role="tabpanel" id="request-panel-path" aria-labelledby="request-tab-path" ${state.approvalTab === 'path' ? '' : 'hidden'}>${timeline(r)}</div><div class="rec-tabpanel" role="tabpanel" id="request-panel-history" aria-labelledby="request-tab-history" ${state.approvalTab === 'history' ? '' : 'hidden'}>${historyList(r, viewer)}</div></section>`
  }
  const heading = r => `<div class="dhd flex flex-wrap items-start gap-2 ${isDrawer() ? 'flex-none border-b border-line px-4 py-2' : ''}"><div class="min-w-0 flex-[1_1_12rem]"><h3 id="request-title" dir="auto">${esc(local(r.title))}</h3><p class="dhd-subtitle">${ltr(r.id)} · ${person(r.requester)}</p><div class="mt-1 flex flex-wrap gap-1">${statusBadges(r)}</div></div><span class="ms-auto flex flex-none items-center gap-1">${pager()}${iconButton({label: 'Close', iconName: 'i-x', attrs: 'data-close data-fk="close"'})}</span></div>`

  function recordHtml(r) {
    const draft = state.pending ? card('Your decision', composer(r)) : ''
    const path = approvalTabs(r)
    const info = documentInfo(r)
    const body = isDrawer()
      ? `<div class="min-h-0 flex-1 overflow-auto p-3"><div class="grid gap-3">${card('Approval path', currentStage(r))}${draft}${info}${path}</div></div>`
      : `<div class="flex min-h-0 flex-1 flex-col gap-3 overflow-auto p-3 md:grid md:grid-cols-2 md:overflow-hidden" data-request-layout><div class="min-w-0 max-md:shrink-0 md:min-h-0 md:overflow-auto max-md:order-2">${path}</div><div class="flex min-w-0 flex-col gap-3 max-md:shrink-0 md:min-h-0">${draft}<div class="grid content-start gap-3 md:min-h-0 md:overflow-auto">${info}</div></div></div>`
    const footer = `<footer class="${isDrawer() ? 'flex-none border-t border-line bg-[var(--line-2)]' : 'dfoot'} relative flex flex-wrap items-center justify-end gap-2 [padding:var(--ds-space-150)_var(--ds-space-250)]">${footerActions(r)}</footer>`
    return `${heading(r)}${isDrawer() ? `${body}${footer}` : `<div class="dlg-inner flex min-h-0 flex-1 flex-col">${body}${footer}</div>`}`
  }

  function currentStage(r) {
    const s = r.stages[r.current]
    const [tone, , text] = STAGE_STATE[stageState(r, r.current)]
    return `<div class="flex flex-wrap gap-1 mb-3" aria-label="${esc(t('Approval stages'))}">${r.stages.map((stage, i) => `<span class="${CHIP_CLASS}" ${i === r.current ? 'aria-current="step"' : ''}>${icon(STAGE_STATE[stageState(r, i)][1], 12)}${i + 1}. ${esc(t(stage.name))}</span>`).join('')}</div><div class="flex flex-wrap items-center justify-between gap-2"><strong>${esc(t(s.name))}</strong>${badge(tone, text)}</div><p class="text-xs text-muted">${esc(ruleText(s))}</p>${approverChips(s, r.current)}`
  }


  /* ---------- rendering ---------- */

  function removeOverlay() {
    hidePersonCard()
    if (!overlay) return
    overlay.nodes.forEach(node => node.remove())
    overlay = null
    doc.getElementById('kit-pill')?.classList.remove('max-sm:invisible', 'invisible')
    releaseFocus()
  }

  function mountOverlay() {
    if (overlay?.variant === variant) return overlay
    removeOverlay()
    const scrim = doc.createElement('div')
    const box = doc.createElement(isDrawer() ? 'aside' : 'div')
    box.setAttribute('role', 'dialog')
    box.setAttribute('aria-modal', 'true')
    box.setAttribute('aria-labelledby', 'request-title')
    box.tabIndex = -1
    if (isDrawer()) {
      scrim.className = 'drscrim fixed inset-0 z-[139] [background:var(--scrim)]'
      box.className = 'drawer-w-wide fixed inset-y-0 end-0 z-[140] flex flex-col bg-surface text-ink shadow-shell'
      doc.body.append(scrim, box)
      // On a phone the floating controls button would cover the footer actions.
      doc.getElementById('kit-pill')?.classList.add('max-sm:invisible')
    } else {
      scrim.className = 'dscrim fixed inset-0 z-[190] flex items-center justify-center p-4 [background:var(--scrim)] backdrop-blur-[4px]'
      box.className = 'dlg dlg-w-x-large rounded-xl overflow-hidden flex flex-col [max-height:90vh]'
      box.dataset.tone = 'default'
      scrim.append(box)
      doc.body.append(scrim)
    }
    const nodes = isDrawer() ? [scrim, box] : [scrim]
    nodes.forEach(listen)
    scrim.addEventListener('click', event => {
      if (event.target !== scrim) return
      if (state.pending) cancel()
      else close()
    })
    if (isDrawer())
      box.addEventListener('keydown', event => {
        if (event.key !== 'Escape' || event.defaultPrevented) return
        event.preventDefault()
        if (state.pending) cancel()
        else close()
      })
    overlay = {variant, nodes, box, isNew: true}
    return overlay
  }

  // A list row exists twice (table and phone card); focus the one on screen.
  const find = (scope, key) => [...(scope?.querySelectorAll(`[data-fk="${key}"]:not(:disabled), #${key}`) || [])].find(node => node.getClientRects().length)

  function render({focus} = {}) {
    const root = view()
    if (!root || !active) return
    const held = doc.activeElement?.closest?.('[data-fk]')?.dataset.fk
    const r = record()
    root.innerHTML = listHtml()
    if (r) {
      const current = mountOverlay()
      hidePersonCard()
      current.box.innerHTML = recordHtml(r)
      if (current.isNew) {
        current.isNew = false
        trapFocus(current.box)
        current.box.focus()
      }
    } else removeOverlay()
    const scope = overlay?.box || root
    const target = [focus, held].filter(Boolean).map(key => find(scope, key)).find(Boolean)
    if (target) target.focus()
    else if (held && overlay) overlay.box.focus()
  }

  function open(id) {
    state.queue = listed().map(r => r.id)
    if (!state.queue.includes(id)) state.queue = [id]
    Object.assign(state, {openId: id, pending: null, target: '', approvalTab: 'path'})
    render()
  }

  function close() {
    const id = state.openId
    Object.assign(state, {openId: null, pending: null, target: ''})
    render()
    find(view(), `open-${id}`)?.focus()
  }

  function cancel() {
    const action = state.pending
    state.pending = null
    state.editAmount = ''
    render({focus: ['previous', 'delegate', 'reassign', 'info', 'revoke', 'remind', 'escalate', 'reopen'].includes(action) ? 'more' : `act-${action}`})
  }

  const show = id => {
    Object.assign(state, {openId: id, pending: null, target: '', editAmount: '', approvalTab: 'path'})
    render()
  }

  /** Applies an action. A missing reason keeps the person on the field. */
  function perform(action) {
    const r = record()
    if (!r || !actionsFor(r, viewer).includes(action)) return
    const reason = (state.drafts[r.id] || '').trim()
    const scope = overlay?.box || view()
    if (ACTIONS[action].reason && !reason) {
      setFieldError(scope, 'request-reason', t('Write a reason first.'))
      scope.querySelector('#request-reason')?.focus()
      return
    }
    if (['previous', 'delegate', 'reassign'].includes(action) && !state.target) {
      setFieldError(scope, 'request-target', t('Select an option'))
      scope.querySelector('#request-target')?.focus()
      return
    }
    const extra = action === 'resubmit' && state.target === 'material' && state.editAmount ? {amount: Number(state.editAmount)} : {}
    if (!apply(r, viewer, action, reason, state.target, extra)) return
    delete state.drafts[r.id]
    Object.assign(state, {pending: null, target: '', editAmount: ''})
    toast({tone: 'ok', title: t(ACTIONS[action].log), body: `${r.id} · ${local(r.title)}`})
    if (autoAdvance) {
      const idx = state.queue.indexOf(r.id)
      const nextId = state.queue.slice(idx + 1).find(id => {
        const item = samples.find(x => x.id === id)
        return item && awaits(item, viewer)
      })
      if (nextId) {
        Object.assign(state, {openId: nextId, approvalTab: 'path'})
        render()
        overlay?.box?.focus()
        return
      }
    }
    render()
    ;(overlay?.box || view().querySelector('[data-fk="close"]'))?.focus()
  }

  function onClick(event) {
    const hit = selector => event.target.closest(selector)
    let el
    if ((el = hit('[data-person]'))) showPersonCard(el, true)
    else if ((el = hit('[data-open]'))) open(el.dataset.open)
    else if ((el = hit('[data-approval-tab]'))) selectApprovalTab(el)
    else if (hit('[data-close]')) {
      event.preventDefault()
      close()
    } else if ((el = hit('[data-step]'))) show(state.queue[state.queue.indexOf(state.openId) + Number(el.dataset.step)])
    else if ((el = hit('[data-view-switch] [data-value]'))) {
      state.tab = el.dataset.value
      render()
    } else if (hit('[data-cancel]')) cancel()
    else if (hit('[data-confirm]')) perform(state.pending)
    else if ((el = hit('[data-action]'))) {
      const action = el.dataset.action
      state.pending = action
      state.target = action === 'resubmit' ? 'clarify' : ''
      state.editAmount = ''
      render({focus: ['previous', 'delegate', 'reassign', 'resubmit'].includes(action) ? 'request-target' : 'request-reason'})
    }
  }

  function onInput(event) {
    if (event.target.id === 'request-search') {
      state.q = event.target.value
      view().querySelector('[data-rows]').innerHTML = rows()
    } else if (event.target.id === 'request-reason') state.drafts[state.openId] = event.target.value
    else if (event.target.id === 'request-amount') state.editAmount = event.target.value
  }

  function onChange(event) {
    if (event.target.id === 'request-target') {
      state.target = event.target.value
      if (state.pending === 'resubmit') render({focus: state.target === 'material' ? 'request-amount' : 'request-reason'})
    }
  }

  function selectApprovalTab(tab) {
    hidePersonCard()
    state.approvalTab = tab.dataset.approvalTab
    const list = tab.closest('[role="tablist"]')
    for (const button of list.querySelectorAll('[role="tab"]')) {
      const selected = button === tab
      button.classList.toggle('on', selected)
      button.setAttribute('aria-selected', String(selected))
      button.tabIndex = selected ? 0 : -1
      doc.getElementById(button.getAttribute('aria-controls')).hidden = !selected
    }
  }

  function onTabKey(event) {
    const tab = event.target.closest('[data-approval-tab]')
    if (!tab) return
    const next = nextTab(tab, event.key)
    if (!next) return
    event.preventDefault()
    selectApprovalTab(next)
    next.focus()
  }

  function listen(node) {
    node.addEventListener('click', onClick)
    node.addEventListener('input', onInput)
    node.addEventListener('change', onChange)
    node.addEventListener('keydown', onTabKey)
  }

  doc.addEventListener('change', event => {
    if (event.target.id === 'request-variant') {
      variant = event.target.value
      state.pending = null
    } else if (event.target.id === 'request-auto-advance') {
      autoAdvance = event.target.checked
      return
    } else if (event.target.id === 'request-viewer' && VIEWERS.includes(event.target.value)) {
      viewer = event.target.value
      Object.assign(state, {pending: null, target: '', editAmount: '', drafts: {}})
      if (record() && !isVisible(record(), viewer)) state.openId = null
      state.queue = visible().map(r => r.id)
    } else return
    render()
  })
  doc.addEventListener('click', event => {
    if (event.target.id !== 'request-reset') return
    samples = createSamples()
    state = fresh()
    render()
    toast({tone: 'info', title: t('Requests reset'), body: t('The sample requests are back to the start.')})
  })

  return {
    id: 'requests',
    refreshLocale() {
      render()
    },
    get roots() {
      return view() ? [view()] : []
    },
    activate() {
      const root = view()
      if (!root) return
      if (bound !== root) {
        bound = root
        listen(root)
      }
      if (control('request-variant')) control('request-variant').value = variant
      if (control('request-viewer')) control('request-viewer').value = viewer
      if (control('request-auto-advance')) control('request-auto-advance').checked = autoAdvance
      active = true
      render()
    },
    deactivate() {
      active = false
      removeOverlay()
      Object.assign(state, {openId: null, pending: null, target: ''})
    },
  }
}
