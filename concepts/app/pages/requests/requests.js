// PROTOTYPE: four throwaway takes on Employee Requests, one state.
// A1 = modal, B1 = responsive drawer. A2 and B2 are their second takes (#283):
// photos on the approval path, two-line text, note cards, and in A2 a details rail.

import {uiLocale} from '../../core/locale.js'
import {nextTab} from '../../core/tabs.js'
import {applyExpandCollapseMotion} from '../../components/collapsible/motion.js'
import {pageHead} from '../../components/page-head.js'
import {escapeHtml, icon, field, textarea, viewRow, searchBox, countTabs, emptyState, setFieldError, TABLE_CLASS, ROW_BUTTON_CLASS, VIEW_LIST_CLASS} from '../../components/collab/fields.js'
import {PEOPLE, VIEWERS, TYPES, ACTIONS, HOST_SCREEN, DOC_STATUS, createSamples, markOpened, canBuzz, buzz, logMessage, approverTimes, CONTACT_LOG, stageState, isLate, isVisible, canSeeSalary, needsFinancialCorrection, actionsFor, awaits, apply, priorStages, transferTargets, stageVisits, emailOf, TODAY} from './model.js'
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
  done: ['ok', 'i-check', 'Approved'],
  current: ['warn', 'i-clock', 'Waiting now'],
  waiting: ['gray', 'i-clock', 'Not reached'],
  returned: ['warn', 'i-reply', 'Sent back'],
  rejected: ['danger', 'i-x', 'Rejected'],
  skipped: ['gray', 'i-next', 'Skipped'],
}
const DECISION = {approved: ['ok', 'Approved'], rejected: ['danger', 'Rejected'], returned: ['warn', 'Sent back']}
const ACTION_ICON = {
  return: 'i-reply',
  previous: 'i-undo',
  info: 'i-chat',
  delegate: 'i-user',
  reassign: 'i-account',
  remind: 'i-bell',
  escalate: 'i-warn',
  revoke: 'i-undo',
  reopen: 'i-refresh',
}
// Each decision dialog takes the tone of its consequence, like the invoice record dialogs.
const DECISION_DIALOG = {
  approve: ['success', 'i-check'],
  reject: ['danger', 'i-x'],
  withdraw: ['danger', 'i-undo'],
  return: ['warning', 'i-reply'],
  previous: ['warning', 'i-undo'],
  revoke: ['warning', 'i-undo'],
  reopen: ['warning', 'i-refresh'],
  escalate: ['warning', 'i-warn'],
  info: ['info', 'i-chat'],
  delegate: ['info', 'i-user'],
  reassign: ['info', 'i-account'],
  remind: ['info', 'i-bell'],
  resubmit: ['default', 'i-next'],
  reply: ['default', 'i-chat'],
}

const badge = (tone, text) => `<span class="badge ${tone}">${esc(t(text))}</span>`
const statusBadges = r => badge(...STATUS[r.status]) + (r.docStatus && DOC_STATUS[r.docStatus] ? badge(...DOC_STATUS[r.docStatus]) : '') + (isLate(r) ? badge('danger', 'Late') : '') + ((r.cycle || 1) > 1 ? badge('gray', tr('Cycle {n}', {n: r.cycle})) : '')
const button = ({label, attrs, tone = 'out', iconName = ''}) =>
  `<button type="button" class="lbtn ${tone} touch:min-h-11" ${attrs}>${iconName ? icon(iconName) : ''}${esc(t(label))}</button>`
const iconButton = ({label, iconName, attrs}) =>
  `<button type="button" class="ibtn touch:min-h-11 touch:min-w-11" aria-label="${esc(t(label))}" title="${esc(t(label))}" ${attrs}>${icon(iconName, 15)}</button>`
// Groups are split by a rule and a heading, as in the Edit contact dialog.
const DIVIDED = 'req-divided min-w-0'
const section = (title, body) => `<section class="${DIVIDED}"><h4 class="mb-3! text-sm font-semibold">${esc(t(title))}</h4>${body}</section>`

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
  return `<dl class="${VIEW_LIST_CLASS} [.density-compact_&]:gap-y-2">${viewRow('Request type', esc(t(TYPES[r.type])))}${hostRow}${viewRow('Requester', person(r.requester))}${viewRow('Created', ltr(r.created))}${viewRow('Due date', ltr(r.due))}${docRow}${rows.join('')}</dl>`
}

/** Internal notes are for approvers only, and a message is for its two people. */
const visibleHistory = (r, viewer) => r.history.filter(e => (!e.internal || r.requester !== viewer) && (!e.between || e.between.includes(viewer)))

/** Tone and icon of each action's node in the tree. */
const EVENT_MARK = {
  'Submitted the request': ['gray', 'i-doc'],
  'Resubmitted the request': ['gray', 'i-doc'],
  'Approved': ['ok', 'i-check'],
  'Rejected': ['danger', 'i-x'],
  'Withdrew the request': ['gray', 'i-x'],
  'Sent back for correction': ['warn', 'i-reply'],
  'Returned to an earlier stage': ['warn', 'i-undo'],
  'Revoked a decision': ['warn', 'i-undo'],
  'Reopened the request': ['warn', 'i-refresh'],
  'Requested information': ['gray', 'i-chat'],
  'Replied with information': ['gray', 'i-chat'],
  'Delegated approval to a colleague': ['gray', 'i-user'],
  'Reassigned approval': ['gray', 'i-account'],
  'Sent a reminder': ['gray', 'i-bell'],
  'Escalated overdue stage': ['warn', 'i-warn'],
  'Added an internal note': ['gray', 'i-lock'],
  'Sent an internal message': ['gray', 'i-mail'],
  'Sent a buzz': ['gray', 'i-bell'],
}

/** A node of the approval tree: its circle and the line down to the next one. */
const treeNode = (tone, iconName) => `<span class="absolute top-6 bottom-0 start-[11px] w-0.5 bg-line [li:last-child>&]:hidden" aria-hidden="true"></span>
  <span class="badge ${tone} absolute top-0 start-0 grid! size-6 place-items-center rounded-full! p-0!" aria-hidden="true">${icon(iconName, 12)}</span>`

/** One action, as it reads both under its stage and in the history. `data-line`
 *  marks the text that A2 and B2 keep to two lines. */
const eventNote = e => e.reason ? `<p class="mt-1 rounded-md bg-[var(--line-2)] px-2 py-1 text-body [overflow-wrap:anywhere]" dir="auto" data-line>${esc(local(e.reason))}</p>` : ''

const eventItem = (r, e, context = '', note = eventNote(e)) => `<li class="relative min-w-0 ps-8 pb-4 last:pb-0 [.density-compact_&]:pb-2">
  ${treeNode(...(EVENT_MARK[e.action] || ['gray', 'i-dots']))}
  <p class="text-body text-ink" data-line><strong>${person(e.actor)}</strong> <span class="text-xs text-muted">${esc(t(PEOPLE[e.actor].role))}</span></p>
  <p class="text-body text-ink" data-line>${esc(t(e.action))}${e.targetPerson ? ` · ${person(e.targetPerson)}` : e.targetStage != null ? ` · ${esc(t(r.stages[e.targetStage].name))}` : ''}${e.internal ? ` ${badge('fix', 'Internal')}` : ''}</p>
  ${e.onBehalf ? `<p class="text-xs text-muted" data-line>${esc(tr('On behalf of {name}', {name: local(PEOPLE[e.onBehalf].name)}))}</p>` : ''}
  <p class="text-xs text-muted" data-line>${ltr(e.at)}${context ? ` · ${context}` : ''}</p>
  ${note}
  ${e.mailId ? `<button type="button" class="lbtn out mt-1 touch:min-h-11" data-open-mail="${esc(e.mailId)}">${icon('i-mail')}${esc(t('Open in Mail'))}</button>` : ''}
</li>`

/** Oldest first, as the stages themselves read. */
const eventList = (items, cls = '') => `<ol class="m-0 grid list-none p-0 ${cls}">${items}</ol>`

const moment = at => new Date(at.replace(' ', 'T'))
const now = () => `${TODAY} ${new Date().toTimeString().slice(0, 5)}`

/** The two largest units are enough to judge a wait. */
function duration(from, to) {
  const minutes = Math.max(0, Math.round((moment(to) - moment(from)) / 60000))
  const parts = [[Math.floor(minutes / 1440), '{n} d'], [Math.floor(minutes / 60) % 24, '{n} h'], [minutes % 60, '{n} min']]
  const shown = parts.filter(([n]) => n).slice(0, 2)
  return (shown.length ? shown : [parts[2]]).map(([n, key]) => tr(key, {n})).join(' ')
}

function historyList(r, viewer) {
  const events = visibleHistory(r, viewer)
  const returns = events.filter(e => ['Sent back for correction', 'Returned to an earlier stage'].includes(e.action)).length
  const closed = ['approved', 'rejected', 'withdrawn'].includes(r.status)
  const facts = [tr('Actions: {n}', {n: events.length}), tr('Sent back: {n}', {n: returns}), tr(closed ? 'Took {time}' : 'Open for {time}', {time: duration(r.history[0].at, closed ? r.history.findLast(e => !CONTACT_LOG.includes(e.action)).at : now())})]
  return `<p class="mb-3 text-xs text-muted" data-line>${facts.map(esc).join(' · ')}</p>${eventList(events.map(e => eventItem(r, e, esc(t(r.stages[e.stage].name)))).join(''))}`
}

const initials = id => local(PEOPLE[id].name).split(' ').map(part => part[0]).join('')
const avatar = (id, large = false) => `<span class="event-initial-avatar relative ms-0! shrink-0 overflow-hidden ${large ? 'size-12!' : ''}" aria-hidden="true">${esc(initials(id))}<img src="/concepts/assets/requests/${id}.svg" alt="" class="absolute inset-0 size-full object-cover" onerror="this.remove()"></span>`
// The avatar carries the decision, as the design system's avatar status does.
const DECISION_MARK = {approved: 'i-check', rejected: 'i-x', returned: 'i-reply'}
const markedAvatar = a => `<span class="relative inline-flex flex-none [&>.event-initial-avatar]:size-8!">${avatar(a.id)}${a.decision ? `<span class="badge ${DECISION[a.decision][0]} absolute -bottom-0.5 -end-1 grid! size-3.5 place-items-center rounded-full! p-0! ring-2 ring-surface" aria-hidden="true">${icon(DECISION_MARK[a.decision], 9)}</span>` : ''}</span>`

const personText = (a, extra = '') => `<span class="min-w-0"><span class="block text-body text-ink" data-line>${person(a.id)}</span><span class="block text-xs text-muted">${esc(t(PEOPLE[a.id].role))}</span>${extra}</span>`

const PERSON_BUTTON = 'flex max-w-full cursor-pointer items-center gap-2 rounded-md border-0 bg-transparent p-1 text-start hover:bg-[var(--line-2)] focus-visible:[outline:2px_solid_var(--focus)] touch:min-h-11'

/** An approver row: who, then what can be done. Their times for this stage
 *  expand on request; the card on the name is only about the person. */
function personRow(a, index, tools, times, expandedTimes) {
  const note = a.delegateFor ? `<span class="block text-xs text-muted">${esc(tr('On behalf of {name}', {name: local(PEOPLE[a.delegateFor].name)}))}</span>` : ''
  const facts = times.filter(([, value]) => value)
  const key = `${index}-${a.id}`
  const shut = !expandedTimes.has(key)
  const toggle = facts.length ? `<button type="button" class="ibtn touch:min-h-11 touch:min-w-11" aria-label="${esc(t('Times'))}" title="${esc(t('Times'))}" aria-expanded="${!shut}" aria-controls="request-times-${key}" data-times="${key}" data-fk="times-${key}"><span class="inline-flex ${shut ? '' : 'rotate-180'}">${icon('i-caret', 12)}</span></button>` : ''
  return `<li class="min-w-0 rounded-lg border border-line py-2 ps-2 pe-2 [.density-compact_&]:py-1">
    <div class="flex min-w-0 items-center gap-2"><button type="button" class="${PERSON_BUTTON} min-w-0 [.density-compact_&]:py-0" data-person="${a.id}" data-person-stage="${index}" aria-expanded="false">${markedAvatar(a)}${personText(a, note)}${a.decision ? `<span class="sr-only">${esc(t(DECISION[a.decision][1]))}</span>` : ''}</button><span class="ms-auto flex flex-none gap-1">${tools}${toggle}</span></div>
    ${facts.length ? `<dl id="request-times-${key}" ${shut ? 'hidden' : ''} class="m-0 mt-2 grid grid-cols-2 gap-x-4 gap-y-3 border-t border-line px-1 pt-3 pb-1 text-xs [.density-compact_&]:mt-1.5 [.density-compact_&]:gap-y-1.5 [.density-compact_&]:pt-1.5">${factItems(facts)}</dl>` : ''}
  </li>`
}

const factItems = facts => facts.map(([label, value, iconName]) => `<div class="flex min-w-0 items-start gap-2"><span class="mt-0.5 flex-none text-muted" aria-hidden="true">${icon(iconName, 14)}</span><div class="min-w-0"><dt class="text-muted">${esc(t(label))}</dt><dd class="m-0 mt-0.5 font-medium text-ink"><bdi>${esc(value)}</bdi></dd></div></div>`).join('')

const personRows = (rows, cls = '') => `<ul class="m-0 grid list-none gap-2 p-0 ${cls}">${rows}</ul>`

/** A large group stacks its faces; the rest are in the list behind "+N". */
const stackedPerson = (a, index, attrs = '', overlap = '-ms-1.5 first:ms-0 touch:ms-0') => `<button type="button" class="relative ${overlap} grid size-8 flex-none cursor-pointer place-items-center rounded-full border-0 bg-transparent p-0 hover:[z-index:1] focus-visible:[z-index:1] focus-visible:[outline:2px_solid_var(--focus)] touch:size-11" data-person="${a.id}" data-person-stage="${index}" ${attrs} aria-expanded="false" aria-label="${person(a.id)}${a.decision ? `, ${esc(t(DECISION[a.decision][1]))}` : ''}">${markedAvatar(a)}</button>`

/** A2 and B2: the photo is beside the stage, so the row is the name, then the job title. */
const stageName = (a, index) => `<li class="min-w-0 max-w-full" data-name><button type="button" class="${PERSON_BUTTON}" data-person="${a.id}" data-person-stage="${index}" data-fk="name-${index}-${a.id}" aria-expanded="false"><span class="min-w-0"><span class="block text-body text-ink" data-line><span data-person-name>${person(a.id)}</span> <span class="text-xs text-muted" data-person-role>· ${esc(t(PEOPLE[a.id].role))}</span></span>${a.delegateFor ? `<span class="block text-xs text-muted">${esc(tr('On behalf of {name}', {name: local(PEOPLE[a.delegateFor].name)}))}</span>` : ''}</span></button></li>`

/** On whose behalf, moved by whom, and when. */
function approverNotes(a, times = true) {
  const note = (key, id) => `<span class="block text-xs text-muted" data-line>${esc(tr(key, {name: local(PEOPLE[id].name)}))}</span>`
  return `${a.delegateFor ? note('Delegated by {name}', a.delegateFor) : ''}${a.reassignedBy ? note('Reassigned by {name}', a.reassignedBy) : ''}${times && a.at ? `<span class="block text-xs text-muted">${ltr(a.at)}</span>` : ''}`
}

function approverRow(a, index, times) {
  return `<li><button type="button" class="${PERSON_BUTTON} w-full gap-3! px-2! py-1.5! [.density-compact_&]:py-1!" data-person="${a.id}" data-person-stage="${index}" aria-expanded="false">${markedAvatar(a)}<span class="min-w-0 flex-1">${personText(a, approverNotes(a, times))}</span>${a.decision ? badge(...DECISION[a.decision]) : ''}</button></li>`
}

/** The people the faces have no room for. The circle is drawn inside the button,
 *  so the shared open-menu fill cannot square it off. */
const moreApprovers = (rest, index, fk, place, times = true, label = 'Other approvers', shape = 'rounded-full!') => rest.length ? `<span class="menu relative ${place} inline-flex flex-none"><button type="button" class="group grid size-8 cursor-pointer place-items-center ${shape} border-0 bg-transparent! p-0! focus-visible:[outline:2px_solid_var(--focus)] touch:size-11" aria-haspopup="dialog" aria-expanded="false" aria-label="${esc(t(label))}" data-fk="${fk}-${index}"><span class="grid size-8 flex-none place-items-center rounded-[inherit] border-2 border-surface bg-[var(--line-2)] text-xs font-semibold text-ink group-aria-expanded:bg-[var(--line)]">${ltr(`+${rest.length}`)}</span></button><div class="mlist w-80 max-w-[calc(100vw-24px)]" role="dialog" aria-label="${esc(t(label))}"><p class="px-2 py-1 text-xs font-semibold text-muted">${esc(t(label))}</p><ul class="m-0 grid list-none p-0">${rest.map(a => approverRow(a, index, times)).join('')}</ul></div></span>` : ''

/** Names run along the line; those that do not fit in two are counted in the +N. */
function fitNames(list) {
  const items = [...list.querySelectorAll(':scope > [data-name]')]
  const more = list.querySelector(':scope > [data-names-more]')
  items.forEach(item => (item.hidden = false))
  if (!more) return
  const total = Number(more.dataset.namesMore)
  let shown = items.length
  const count = () => {
    more.hidden = shown === total
    more.querySelector('button bdi').textContent = `+${total - shown}`
  }
  count()
  const line = Math.min(...items.map(item => item.offsetHeight))
  // Two lines are under 2.5 of the shortest; a third would pass it.
  while (shown > 1 && list.offsetHeight > line * 2.5) {
    items[--shown].hidden = true
    count()
  }
}

export function createRequests({toast, trapFocus, releaseFocus, mail}) {
  const doc = document
  const view = () => doc.querySelector('.requests-view')
  const control = id => doc.getElementById(id)
  const VARIANTS = ['modal', 'drawer', 'modal-2', 'drawer-2']
  const asked = new URLSearchParams(location.search).get('variant')
  const fresh = () => ({tab: 'awaiting', q: '', openId: null, queue: [], pending: null, target: '', editAmount: '', approvalTab: 'path', drafts: {}, expanded: new Set(), times: new Set(), notes: new Set(), infoShut: false})
  let samples = createSamples()
  let state = fresh()
  let variant = VARIANTS.includes(asked) ? asked : 'modal'
  let autoAdvance = false
  const isDrawer = () => variant.startsWith('drawer')
  const isNext = () => variant.endsWith('-2')
  let leaveTimer = 0

  /** A2 and B2 keep text to two lines; the shared tooltip shows what is clipped. */
  function clampText(scope) {
    if (!isNext()) return
    for (const node of scope.querySelectorAll('[data-line], dt, dd')) {
      node.classList.add('line-clamp-2', '[overflow-wrap:anywhere]')
      node.dataset.clamp = ''
    }
  }

  /** Clipped text can be focused to read it, shows its full text in the tooltip, and a clipped note gets its expand button. */
  function fitText(node) {
    const clipped = node.scrollHeight > node.clientHeight + 1
    if (node.hasAttribute('data-note-text')) {
      const toggle = node.parentElement.querySelector('[data-note-toggle]')
      toggle.hidden = !clipped && toggle.getAttribute('aria-expanded') !== 'true'
    }
    if (clipped) node.dataset.tip = node.textContent.trim()
    else delete node.dataset.tip
    // Inside a button or link, the control already takes focus.
    if (node.closest('button, a')) return
    if (clipped) node.tabIndex = 0
    else node.removeAttribute('tabindex')
  }
  const textWatch = new ResizeObserver(entries => entries.forEach(entry => (entry.target.hasAttribute('data-name-list') ? fitNames : fitText)(entry.target)))
  function watchText(scope) {
    clampText(scope)
    scope.querySelectorAll('[data-clamp], [data-note-text], [data-name-list]').forEach(node => textWatch.observe(node))
  }
  let viewer = 'ahmed'
  let overlay = null
  let decision = null
  let composer = null
  let personCard = null
  let personAnchor = null
  let cardPinned = false

  function hidePersonCard() {
    clearTimeout(leaveTimer)
    if (personAnchor) {
      personAnchor.setAttribute('aria-expanded', 'false')
      personAnchor.removeAttribute('aria-describedby')
    }
    const leaving = personCard
    if (leaving?.matches(':popover-open')) {
      // Kept until its exit has played; the id goes at once, for the next card.
      leaving.removeAttribute('id')
      leaving.hidePopover()
      setTimeout(() => leaving.remove(), 100)
    } else leaving?.remove()
    personCard = personAnchor = null
    cardPinned = false
  }

  function showPersonCard(anchor, pin = false) {
    if (personAnchor === anchor && personCard) {
      if (!pin) return
      if (cardPinned) return hidePersonCard()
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
    panel.className = 'fixed z-[200] m-0 w-72 max-w-[calc(100vw-16px)] rounded-lg border border-line bg-surface p-3 text-start text-ink shadow-shell'
    // In A2 and B2 the card holds the two actions, so the pointer has to reach it.
    if (!isNext()) panel.classList.add('pointer-events-none')
    panel.setAttribute('role', isNext() ? 'dialog' : 'tooltip')
    if (isNext()) panel.setAttribute('aria-label', local(PEOPLE[a.id].name))
    if ('showPopover' in panel) panel.popover = 'manual'
    // Inside the record, so its buttons are reachable there; the drawer is already scaled.
    if ((overlay.box.currentCSSZoom || 1) === 1) panel.style.zoom = 'var(--ui-scale, 1)'
    panel.dataset.popoverMotion = ''
    panel.innerHTML = `<div class="flex items-center gap-3">${avatar(a.id, true)}<div class="min-w-0"><p class="font-semibold text-body" data-line>${person(a.id)}</p><p class="text-xs text-muted" data-line>${esc(t(role))} · ${esc(t(department))}</p>${isNext() ? approverNotes(a, false) : ''}</div></div>${isNext() ? cardTools(r, Number(anchor.dataset.personStage), a) : ''}`
    clampText(panel)
    // Right after the photo, so Tab goes from it into the card. A list keeps its own styles out.
    if (isNext()) (anchor.closest('.menu') || anchor).after(panel)
    else overlay.box.append(panel)
    if ('showPopover' in panel) panel.showPopover()
    anchor.setAttribute('aria-expanded', 'true')
    anchor.setAttribute('aria-describedby', panel.id)
    personAnchor = anchor
    personCard = panel
    cardPinned = pin
    positionPersonCard()
  }

  function timesFor(r, index, a) {
    const times = approverTimes(r, index, a, now())
    const span = pair => (pair ? duration(...pair) : '')
    const decisionIcon = DECISION_MARK[a.decision] || 'i-check'
    return [
      ['Sent time', times.sent, 'i-cal'],
      [a.decision && a.decision !== 'approved' ? 'Decision time' : 'Approval time', times.decided, decisionIcon],
      ['Waiting duration', span(times.waiting), 'i-clock'],
      ['Processing duration', span(times.processing), 'i-loader'],
    ]
  }

  const approverRows = (s, index, cls) => personRows(s.approvers.map(a => personRow(a, index, contactTools(record(), index, a), timesFor(record(), index, a), state.times)).join(''), cls)

  /** The same two, beside a named approver. */
  function contactTools(r, index, a) {
    if (a.id === viewer) return ''
    const nudge = canBuzz(r, viewer, index, a.id) || a.buzzedAt
    return iconButton({label: 'Send message', iconName: 'i-mail', attrs: `data-message="${a.id}" data-stage="${index}" data-fk="message-${index}-${a.id}"`}) + (nudge ? iconButton({label: a.buzzedAt ? 'Buzz sent' : 'Buzz', iconName: 'i-bell', attrs: `data-buzz="${a.id}" data-stage="${index}" data-fk="buzz-${index}-${a.id}" ${a.buzzedAt ? 'disabled' : ''}`}) : '')
  }

  function cardTools(r, index, a) {
    if (a.id === viewer) return ''
    const nudge = canBuzz(r, viewer, index, a.id) || a.buzzedAt
    return `<div class="mt-3 flex flex-wrap gap-2 border-t border-line pt-3">${button({label: 'Send message', iconName: 'i-mail', attrs: `data-message="${a.id}" data-stage="${index}"`})}${nudge ? button({label: a.buzzedAt ? 'Buzz sent' : 'Buzz', iconName: 'i-bell', attrs: `data-buzz="${a.id}" data-stage="${index}" ${a.buzzedAt ? 'disabled' : ''}`}) : ''}</div>`
  }

  function removeComposer() {
    if (!composer) return
    mail.close()
    composer.scrim.remove()
    composer = null
    releaseFocus()
  }

  /** The app's own internal mail composer, addressed to this approver. */
  const cardReturn = () => personAnchor?.closest('.menu')?.querySelector('[data-fk]') || personAnchor

  /** The card of a listed person sits outside the list, so Tab is steered into it and back. */
  function tabThroughCard(event) {
    const buttons = [...personCard.querySelectorAll('button:not(:disabled)')]
    const at = doc.activeElement
    let next = null
    if (at === personAnchor && !event.shiftKey) next = buttons[0]
    else if (at === buttons[0] && event.shiftKey) next = personAnchor
    else if (at === buttons.at(-1) && !event.shiftKey) {
      const listed = [...(personAnchor.closest('.mlist')?.querySelectorAll('[data-person]') || [])]
      next = listed[listed.indexOf(personAnchor) + 1]
    }
    if (!next) return
    event.preventDefault()
    next.focus()
  }

  function openComposer(id, index) {
    const r = record()
    // Sent from the card: focus goes back to its photo when the composer closes.
    if (personCard?.contains(doc.activeElement)) cardReturn().focus()
    hidePersonCard()
    removeComposer()
    composer = createSheet('email-compose-title', removeComposer, 'z-[125]')
    composer.box.dataset.tone = 'default'
    const user = who => ({id: `req-${who}`, name: local(PEOPLE[who].name), role: t(PEOPLE[who].role), email: emailOf(who)})
    const from = viewer
    mail.compose(composer.box, {
      to: [user(id)],
      from: user(from),
      // One internal directory: the request people, then the mail users.
      people: [...Object.keys(PEOPLE).filter(who => who !== from).map(user), ...mail.users],
      subject: `${r.id} · ${local(r.title)}`,
      onClose: removeComposer,
      onSent: message => {
        removeComposer()
        if ([...message.to, ...message.cc].some(p => p.email === user(id).email)) logMessage(r, from, index, id, now(), message.body.join(' ').trim() || message.subject, message.id)
        render()
      },
    })
    trapFocus(composer.box)
    composer.box.querySelector('#email-compose-body').focus()
  }

  function sendBuzz(id, index) {
    const r = record()
    const photo = cardReturn()?.dataset.fk
    hidePersonCard()
    if (!buzz(r, viewer, index, id, now())) return
    render({focus: photo})
    toast({tone: 'ok', title: tr('Buzz sent to {name}', {name: local(PEOPLE[id].name)}), body: `${r.id} · ${local(r.title)}`})
  }

  function positionPersonCard() {
    if (!personAnchor?.isConnected || !personCard) return hidePersonCard()
    const box = personAnchor.getBoundingClientRect()
    const panel = personCard
    const {width, height} = panel.getBoundingClientRect()
    // The panel is zoomed by the interface scale, so its offsets are too.
    const px = value => `${value / (panel.currentCSSZoom || 1)}px`
    let top = box.bottom + 6 + height > innerHeight - 8 ? box.top - 6 - height : box.bottom + 6
    let left = box.left + box.width / 2 - width / 2
    // From a list, the card opens beside it when there is room, leaving the other names readable.
    const list = personAnchor.closest('.mlist')?.getBoundingClientRect()
    if (list) {
      const after = list.right + 6
      const before = list.left - 6 - width
      const sides = doc.documentElement.dir === 'rtl' ? [before, after] : [after, before]
      const side = sides.find(x => x >= 8 && x + width <= innerWidth - 8)
      // A phone has no side room: below the whole list, or above it.
      const clear = [list.bottom + 6, list.top - 6 - height].find(y => y >= 8 && y + height <= innerHeight - 8)
      if (side !== undefined) [left, top] = [side, box.top]
      else if (clear !== undefined) top = clear
    }
    panel.style.top = px(Math.max(8, Math.min(top, innerHeight - height - 8)))
    panel.style.left = px(Math.min(Math.max(8, left), innerWidth - width - 8))
  }

  // A card with buttons waits a moment, so the pointer can cross the gap to it.
  const leaveCard = () => {
    if (!isNext()) return hidePersonCard()
    clearTimeout(leaveTimer)
    leaveTimer = setTimeout(hidePersonCard, 200)
  }
  doc.addEventListener('pointerover', event => {
    if (personCard?.contains(event.target) || personAnchor?.contains(event.target)) clearTimeout(leaveTimer)
    const anchor = event.target.closest?.('[data-person]')
    // With a list open, only its own names answer, not what lies beneath it.
    const list = overlay?.box.querySelector('.mlist.open')
    if (anchor && overlay?.box.contains(anchor) && (!list || list.contains(anchor)) && event.pointerType !== 'touch' && !cardPinned) showPersonCard(anchor)
  })
  doc.addEventListener('pointerout', event => {
    if (!cardPinned && personAnchor?.contains(event.target) && !personAnchor.contains(event.relatedTarget) && !personCard?.contains(event.relatedTarget)) leaveCard()
    else if (!cardPinned && personCard?.contains(event.target) && !personCard.contains(event.relatedTarget) && !personAnchor?.contains(event.relatedTarget)) leaveCard()
  })
  doc.addEventListener('focusin', event => {
    const anchor = event.target.closest?.('[data-person]')
    if (anchor && overlay?.box.contains(anchor) && anchor.matches(':focus-visible')) showPersonCard(anchor)
    else if (personCard && !personCard.contains(event.target) && (!cardPinned || (isNext() && event.target !== personAnchor))) hidePersonCard()
  })
  doc.addEventListener('pointerdown', event => {
    if (personCard && !personCard.contains(event.target) && !event.target.closest?.('[data-person]')) hidePersonCard()
  }, true)
  doc.addEventListener('keydown', event => {
    if (event.key === 'Tab' && personCard && isNext()) tabThroughCard(event)
    if (event.key === 'Escape' && personCard) {
      event.preventDefault()
      event.stopImmediatePropagation()
      const [photo, inside] = [personAnchor, personCard.contains(doc.activeElement)]
      hidePersonCard()
      if (inside) {
        photo.focus()
        hidePersonCard()
      }
    }
  }, true)
  doc.addEventListener('scroll', () => { if (personCard) { if (cardPinned) positionPersonCard(); else hidePersonCard() } }, true)
  window.addEventListener('resize', hidePersonCard)
  window.addEventListener('resize', () => unpinDialog())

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
    const waiting = s.approvers.filter(a => !a.decision)
    const names = waiting.slice(0, 2).map(a => person(a.id)).join(uiLocale.getLocale() === 'ar' ? '، ' : ', ')
    return waiting.length > 2 ? `${names} ${ltr(`+${waiting.length - 2}`)}` : names
  }

  /* ---------- shared list ---------- */

  function rows() {
    const items = listed()
    if (!items.length) return emptyState({iconName: 'i-check', title: 'Nothing here', body: state.tab === 'awaiting' ? 'No request is waiting for you.' : 'No request matches this view.'})
    const open = r => `<button type="button" class="${ROW_BUTTON_CLASS} touch:min-h-11" data-open="${r.id}" data-fk="open-${r.id}"><span dir="auto" data-line>${esc(local(r.title))}</span></button>`
    return `<div class="hidden overflow-x-auto rounded-lg border border-line bg-surface md:block"><table class="${TABLE_CLASS}">
        <thead><tr>${['Request', 'Requester', 'Status', 'Waiting on', 'Due date'].map(h => `<th scope="col">${esc(t(h))}</th>`).join('')}</tr></thead>
        <tbody>${items
          .map(r => `<tr${r.id === state.openId ? ' class="bg-[var(--line-2)]" aria-current="true"' : ''}><td>${open(r)}<span class="block text-xs text-muted" data-line>${ltr(r.id)} · ${esc(t(TYPES[r.type]))}</span></td><td><span data-line>${person(r.requester)}</span></td><td><span class="flex flex-wrap gap-1">${statusBadges(r)}</span></td><td><span data-line>${waitingOn(r)}</span></td><td class="whitespace-nowrap">${ltr(r.due)}</td></tr>`)
          .join('')}</tbody></table></div>
      <ul class="m-0 grid list-none gap-2 p-0 md:hidden">${items
        .map(r => `<li class="rounded-lg border border-line bg-surface p-3">${open(r)}<p class="text-xs text-muted" data-line>${ltr(r.id)} · ${person(r.requester)} · ${ltr(r.due)}</p><p class="mt-1 flex flex-wrap gap-1">${statusBadges(r)}</p></li>`)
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

  const actionButton = action =>
    button({label: ACTIONS[action].label, tone: ACTIONS[action].tone || 'out', attrs: `data-action="${action}" data-fk="act-${action}"`})

  const noActions = r => `<p class="text-body text-muted">${esc(t(needsFinancialCorrection(r) ? 'Already disbursed. Changes need a financial correction.' : r.status === 'pending' ? 'No action for you at this step.' : 'This request needs no action from you.'))}</p>`

  // A note belongs to the action it was written for, never to another one.
  const draftKey = id => `${id}:${state.pending}`

  const reasonField = (r,{required, label = 'Reason'}) =>
    field({id: 'request-reason', label, required, wide: true, control: textarea({id: 'request-reason', value: state.drafts[draftKey(r.id)] || '', rows: 3, required, placeholder: t('Write a short, clear note')})})

  const impact = {
    approve: 'Your approval is recorded and the request moves on once the stage is complete.',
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

  /** A stage the request has reached opens to show what was done there. */
  function stageHead(s, i, text, expandable) {
    const name = `<h4 class="text-body font-semibold text-ink">${esc(t(s.name))}</h4>`
    const status = badge(STAGE_STATE[stageState(record(), i)][0], text)
    if (!expandable) return `<div class="flex flex-wrap items-center justify-between gap-2">${name}${status}</div>`
    const open = state.expanded.has(i)
    return `<button type="button" class="group flex w-full cursor-pointer flex-wrap items-center justify-between gap-2 rounded-md border-0 bg-transparent p-0 text-start text-ink focus-visible:[outline:2px_solid_var(--focus)] touch:min-h-11" data-stage-toggle="${i}" data-fk="stage-${i}" aria-expanded="${open}" aria-controls="request-actions-${i}">${name}<span class="inline-flex items-center gap-2">${status}<span class="inline-flex text-muted group-aria-expanded:rotate-180">${icon('i-caret', 12)}</span></span></button>`
  }

  function stageSummary(events, visits) {
    if (events.length < 2) return ''
    const returns = visits.filter(v => ['returned', 'earlier'].includes(v.outcome)).length
    return `<p class="text-xs text-muted" data-line>${esc([tr('Actions: {n}', {n: events.length}), returns ? tr('Sent back: {n}', {n: returns}) : ''].filter(Boolean).join(' · '))}</p>`
  }

  function stageActions(r, s, i, events, waiting) {
    const late = waiting && s.slaHours && moment(now()) - moment(waiting.arrived) > s.slaHours * 3600000
    // The open wait is the tree's last node.
    const wait = waiting ? `<li class="relative min-w-0 ps-8">${treeNode('warn', 'i-clock')}<p class="flex min-h-6 flex-wrap items-center gap-2 text-xs text-muted">${esc(tr('Waiting for {time}', {time: duration(waiting.arrived, now())}))}${late ? badge('danger', 'Late') : ''}</p></li>` : ''
    return `<div id="request-actions-${i}" ${state.expanded.has(i) ? '' : 'hidden'}>${!isNext() && s.approvers.length > 3 ? approverRows(s, i, 'mt-2') : ''}${eventList(events.map(e => eventItem(r, e, '', isNext() ? actionNote(r, e, i) : undefined)).join('') + wait, 'mt-3 border-t border-line pt-3')}</div>`
  }

  function toggleStage(button) {
    hidePersonCard()
    pinDialog()
    const index = Number(button.dataset.stageToggle)
    const open = button.getAttribute('aria-expanded') !== 'true'
    state.expanded[open ? 'add' : 'delete'](index)
    button.setAttribute('aria-expanded', String(open))
    const panel = doc.getElementById(button.getAttribute('aria-controls'))
    panel.hidden = !open
    applyExpandCollapseMotion(panel, open)
  }

  function toggleTimes(button) {
    hidePersonCard()
    pinDialog()
    const key = button.dataset.times
    const open = !state.times.has(key)
    state.times[open ? 'add' : 'delete'](key)
    button.setAttribute('aria-expanded', String(open))
    // A caret turns over; the info icon of A2 and B2 stays upright.
    button.querySelector(':scope > span')?.classList.toggle('rotate-180', open)
    const panel = doc.getElementById(button.getAttribute('aria-controls'))
    panel.hidden = !open
    applyExpandCollapseMotion(panel, open)
  }

  /** A stage's visits, its actions, and the wait still open. */
  function stageStory(r, s, i) {
    const visits = s.skipped ? [] : stageVisits(r)[i]
    // A return to this stage was made elsewhere, and still belongs to its story.
    const events = s.skipped ? [] : visibleHistory(r, viewer).filter(e => e.stage === i || e.targetStage === i)
    const waiting = visits.at(-1)?.outcome === 'open' ? visits.at(-1) : null
    return {visits, events, waiting, expandable: events.length > 0 || !!waiting}
  }

  /** A2 and B2: each approver's times, opened from the info button under the stage row. */
  function stageTimes(r, s, i) {
    const groups = s.skipped ? [] : s.approvers.map(a => [a, timesFor(r, i, a).filter(([, value]) => value), approverNotes(a, false)]).filter(([, facts, notes]) => facts.length || notes)
    if (!groups.length) return {button: '', panel: ''}
    const key = `stage-${i}`
    const shut = !state.times.has(key)
    return {
      button: `<button type="button" class="ibtn aria-expanded:bg-[var(--line-2)] touch:min-h-11 touch:min-w-11" aria-label="${esc(t('Times'))}" data-tip="${esc(t('Times'))}" aria-expanded="${!shut}" aria-controls="request-times-${key}" data-times="${key}" data-fk="times-${i}">${icon('i-info', 15)}</button>`,
      panel: `<div id="request-times-${key}" ${shut ? 'hidden' : ''} class="mt-3 rounded-lg border border-line px-3 py-1" data-testid="stage-times">${groups.map(([a, facts, notes]) => `<div class="min-w-0 py-2 [&+&]:border-t [&+&]:border-line"><p class="text-xs font-semibold text-ink" data-line>${person(a.id)}</p>${notes}${facts.length ? `<dl class="m-0 mt-2 grid grid-cols-2 gap-x-4 gap-y-3 text-xs">${factItems(facts)}</dl>` : ''}</div>`).join('')}</div>`
    }
  }

  /** A2 and B2: the stage shows its latest note; earlier ones stay with their action. */
  const latestNote = (r, i) => visibleHistory(r, viewer).findLast(e => e.stage === i && e.reason && !CONTACT_LOG.includes(e.action))

  /** A note, two lines until it is expanded. One action can sit in two stages' trees. */
  function noteText(r, e, stage) {
    const key = `${stage}-${r.history.indexOf(e)}`
    const open = state.notes.has(key)
    return `<div class="flex min-w-0 items-end gap-1"><p id="request-note-${key}" class="min-w-0 flex-1 text-body text-ink [overflow-wrap:anywhere] ${open ? '' : 'line-clamp-2'}" dir="auto" data-note-text ${open ? '' : 'data-clamp'}>${esc(local(e.reason))}</p><button type="button" class="ibtn flex-none touch:min-h-11 touch:min-w-11" data-note-toggle="${key}" data-fk="note-${key}" aria-controls="request-note-${key}" aria-expanded="${open}" aria-label="${esc(t(open ? 'Show less' : 'Show more'))}" hidden><span class="inline-flex ${open ? 'rotate-180' : ''}">${icon('i-caret', 12)}</span></button></div>`
  }

  const actionNote = (r, e, i) => e.reason && e !== latestNote(r, e.stage)
    ? `<div class="mt-1 rounded-md bg-[var(--line-2)] py-1 ps-2 pe-1" data-testid="action-note">${noteText(r, e, i)}</div>`
    : ''

  const noteCard = (r, e) => `<div class="mt-3 min-w-0 rounded-lg border border-line py-2 ps-3 pe-2 [.density-compact_&]:py-1" data-testid="stage-note">
      <p class="text-xs text-muted" data-line>${person(e.actor)} · ${esc(t(e.action))} · ${ltr(e.at)}</p>
      ${noteText(r, e, e.stage)}
    </div>`

  /** A2 and B2: photos stand where the stage icon was, and names sit under the stage. */
  function nextStage(r, i) {
    const s = r.stages[i]
    const [tone, iconName, text] = STAGE_STATE[stageState(r, i)]
    const {visits, events, waiting, expandable} = stageStory(r, s, i)
    const last = i === r.stages.length - 1
    // Later faces lie over earlier ones, so the decision mark moves to the top, clear of the next face.
    const faces = s.skipped
      ? `<span class="badge ${tone} grid! size-8 flex-none place-items-center rounded-full! p-0!" aria-hidden="true">${icon(iconName, 14)}</span>`
      : s.approvers.length > 1
        // Touch: one stack button lists every approver, so the faces don't have to be finger-sized.
        ? `${s.approvers.slice(0, 3).map(a => stackedPerson(a, i, `data-fk="face-${i}-${a.id}"`, '-mt-3 first:mt-0 touch:hidden')).join('')}${moreApprovers(s.approvers.slice(3), i, 'approvers-more', '-mt-3 touch:hidden', false)}<span class="menu relative hidden touch:inline-flex"><button type="button" class="group inline-flex flex-col items-center gap-0! rounded-full! border-0 bg-transparent! p-0! [&>span+span]:-mt-3 focus-visible:[outline:2px_solid_var(--focus)]" aria-haspopup="dialog" aria-expanded="false" aria-label="${esc(t('Approvers'))}" data-fk="face-stack-${i}">${s.approvers.slice(0, 3).map(a => markedAvatar(a)).join('')}</button><div class="mlist w-80 max-w-[calc(100vw-24px)]" role="dialog" aria-label="${esc(t('Approvers'))}"><p class="px-2 py-1 text-xs font-semibold text-muted">${esc(t('Approvers'))}</p><ul class="m-0 grid list-none p-0">${s.approvers.map(a => approverRow(a, i, false)).join('')}</ul></div></span>`
        : `${s.approvers.slice(0, 3).map(a => stackedPerson(a, i, `data-fk="face-${i}-${a.id}"`, '-mt-3 first:mt-0 touch:mt-0')).join('')}`
    const times = stageTimes(r, s, i)
    const toggle = expandable ?`<button type="button" class="ibtn group touch:min-h-11 touch:min-w-11" data-stage-toggle="${i}" data-fk="stage-${i}" aria-expanded="${state.expanded.has(i)}" aria-controls="request-actions-${i}" aria-label="${esc(tr('Actions at {stage}', {stage: t(s.name)}))}"><span class="inline-flex group-aria-expanded:rotate-180">${icon('i-caret', 12)}</span></button>` : ''
    const approved = s.approvers.length > 3 ? tr('{n} of {total} approved', {n: s.approvers.filter(a => a.decision === 'approved').length, total: s.approvers.length}) : ''
    const about = [ruleText(s), approved].filter(Boolean).join(' · ')
    const note = latestNote(r, i)
    // Up to the three whose faces are beside them; its +N lists everyone.
    const others = s.approvers.length > 1 ? `<li data-names-more="${s.approvers.length}">${moreApprovers(s.approvers, i, 'names-more', '', false, 'Approvers', 'rounded-lg!')}</li>` : ''
    const names = s.skipped ? '' : `<ul class="m-0 -ms-1 flex list-none flex-wrap items-center gap-x-3 p-0" data-testid="stage-names" data-name-list>${s.approvers.slice(0, 3).map(a => stageName(a, i)).join('')}${others}</ul>`
    return `<li class="flex min-w-0 gap-3" data-step="${i}">
      <div class="flex w-8 flex-none flex-col items-center gap-1 touch:w-11"><div class="flex flex-col items-center [&>button_.badge]:-top-0.5! [&>button_.badge]:bottom-auto! [&_.event-initial-avatar]:ring-2 [&_.event-initial-avatar]:ring-surface" data-testid="stage-faces">${faces}</div>${last ? '' : '<span class="min-h-4 w-0.5 flex-1 bg-line" aria-hidden="true"></span>'}</div>
      <div class="min-w-0 flex-1 ${last ? '' : 'pb-6 [.density-compact_&]:pb-3'}">
        <div class="flex items-start gap-2"><div class="flex min-h-8 min-w-0 flex-1 items-center touch:min-h-11"><h4 class="min-w-0 text-body text-ink" data-testid="stage-title" data-line><strong class="font-semibold">${esc(t(s.name))}</strong></h4></div><span class="inline-flex min-h-8 flex-none items-center gap-1 touch:min-h-11"><span class="inline-flex" data-testid="stage-state">${badge(tone, text)}</span>${times.button}${toggle}</span></div>
        ${names}
        ${about ? `<p class="mt-2 text-xs text-muted" data-line>${esc(about)}</p>` : ''}
        ${events.length < 2 ? '' : `<div class="mt-1">${stageSummary(events, visits)}</div>`}
        ${times.panel}
        ${note ? noteCard(r, note) : ''}
        ${expandable ? stageActions(r, s, i, events, waiting) : ''}
      </div>
    </li>`
  }

  function timeline(r) {
    if (isNext()) return `<ol class="m-0 grid list-none p-0">${r.stages.map((_, i) => nextStage(r, i)).join('')}</ol>`
    return `<ol class="m-0 grid list-none p-0">${r.stages
      .map((s, i) => {
        const [tone, iconName, text] = STAGE_STATE[stageState(r, i)]
        const {visits, events, waiting, expandable} = stageStory(r, s, i)
        const last = i === r.stages.length - 1
        return `<li class="relative min-w-0 ps-8 ${last ? '' : 'pb-4 [.density-compact_&]:pb-2'}">
          ${last ? '' : '<span class="absolute top-6 bottom-0 start-[11px] w-0.5 bg-line" aria-hidden="true"></span>'}
          <span class="badge ${tone} absolute top-0 start-0 grid! size-6 place-items-center rounded-full! p-0!" aria-hidden="true">${icon(iconName, 12)}</span>
          ${stageHead(s, i, text, expandable)}
          ${ruleText(s) ? `<p class="text-xs text-muted">${esc(ruleText(s))}</p>` : ''}
          ${stageSummary(events, visits)}
          ${s.skipped ? '' : approverChips(s, i)}
          ${expandable ? stageActions(r, s, i, events, waiting) : ''}
        </li>`
      })
      .join('')}</ol>`
  }

  function approverChips(s, index, fkPrefix = 'approvers-more') {
    if (s.approvers.length <= 3) return approverRows(s, index, 'mt-2')
    const shown = 5
    const rest = s.approvers.slice(shown)
    const approved = tr('{n} of {total} approved', {n: s.approvers.filter(a => a.decision === 'approved').length, total: s.approvers.length})
    const more = moreApprovers(rest, index, fkPrefix, '-ms-1.5 touch:ms-0')
    return `<div class="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1"><span class="inline-flex flex-wrap items-center [li:has(>[data-stage-toggle][aria-expanded=true])_&]:hidden">${s.approvers.slice(0, shown).map(a => stackedPerson(a, index)).join('')}${more}</span><span class="text-xs text-muted">${esc(approved)}</span></div>`
  }

  function decisionHtml(r) {
    const action = state.pending
    const options = action === 'previous' ? priorStages(r).map(i => [String(i), r.stages[i].name]) : ['delegate', 'reassign'].includes(action) ? transferTargets(r, viewer).map(id => [id, local(PEOPLE[id].name)]) : action === 'resubmit' && r.status === 'returned' ? [['clarify', 'Add a clarification (keep earlier approvals)'], ['material', 'Material change (restart approval from stage 1)']] : null
    const amountField = action === 'resubmit' && state.target === 'material' && r.amount != null
      ? field({id: 'request-amount', label: 'New amount (EGP)', control: textInput({id: 'request-amount', type: 'number', value: state.editAmount || String(r.amount), extra: {min: 1, step: 100, dir: 'ltr'}})})
      : ''
    return `<div class="dhd flex items-start gap-2 [&_h3]:[font-size:15px] [&_h3]:font-semibold">
        <span class="[margin-top:var(--ds-space-025)]">${icon(DECISION_DIALOG[action][1], 17)}</span>
        <div class="min-w-0"><h3 id="request-decision-title">${esc(t(ACTIONS[action].label))}</h3><p class="dhd-subtitle" dir="auto">${ltr(r.id)} · ${esc(local(r.title))}</p></div>
        <button type="button" class="ibtn touch:min-h-11 touch:min-w-11" style="margin-inline-start: auto" aria-label="${esc(t('Close'))}" data-cancel data-fk="decision-close">${icon('i-x', 15)}</button>
      </div>
      <div class="dlg-inner flex min-h-0 flex-col">
        <div class="dbody req-pane grid min-h-0 content-start gap-3 overflow-auto">
          ${impact[action] ? `<p class="text-body text-ink">${esc(t(impact[action]))}</p>` : ''}
          ${options ? field({id: 'request-target', label: action === 'previous' ? 'Target stage' : action === 'resubmit' ? 'Change type' : 'Target approver', required: true, control: selectInput({id: 'request-target', value: state.target || (action === 'resubmit' ? 'clarify' : ''), options: action === 'resubmit' ? options : [['', 'Select an option'], ...options], extra: {required: true}})}) : ''}
          ${amountField}
          ${reasonField(r, {required: !!ACTIONS[action].reason, label: ACTIONS[action].reason ? 'Reason' : 'Note (optional)'})}
        </div>
        <div class="dfoot flex flex-wrap items-center justify-end gap-2">${button({label: 'Cancel', attrs: 'data-cancel data-fk="cancel"'})}${button({label: ACTIONS[action].label, tone: 'pri', attrs: 'data-confirm data-fk="confirm"'})}</div>
      </div>`
  }

  function actionGroups(r) {
    const available = actionsFor(r, viewer)
    const primary = available.filter(a => ['approve', 'resubmit', 'reply'].includes(a))
    // At most three controls show: "…", one secondary, then the main action last.
    const secondary = available.filter(a => ['reject', 'withdraw'].includes(a))
    const more = available.filter(a => !primary.includes(a) && !secondary.includes(a))
    return {available, primary, secondary, more}
  }

  function moreMenuItem(action) {
    const isDanger = action === 'revoke' || action === 'reopen'
    return `<button type="button" role="menuitem"${isDanger ? ' class="dan"' : ''} data-action="${action}" data-fk="act-${action}">${icon(ACTION_ICON[action] || 'i-dots', 14)}<span>${esc(t(ACTIONS[action].label))}</span></button>`
  }

  function moreMenu(r) {
    const {more} = actionGroups(r)
    if (!more.length) return ''
    const regular = more.filter(a => !['revoke', 'reopen'].includes(a))
    const privileged = more.filter(a => ['revoke', 'reopen'].includes(a))
    const items = `${regular.map(moreMenuItem).join('')}${regular.length && privileged.length ? '<hr>' : ''}${privileged.map(moreMenuItem).join('')}`
    return `<span class="menu relative inline-flex flex-none"><button type="button" class="ibtn touch:min-h-11 touch:min-w-11" aria-haspopup="menu" aria-expanded="false" aria-label="${esc(t('More actions'))}" title="${esc(t('More actions'))}" data-fk="more">${icon('i-dots', 16)}</button><div class="mlist mend mup" role="menu" aria-label="${esc(t('More actions'))}">${items}</div></span>`
  }

  /** Record navigation at the start; at the end "…", the secondary action, then the main one. */
  function footerHtml(r) {
    const {primary, secondary, more} = actionGroups(r)
    // Without a main action, Close takes its place at the end.
    const main = primary.length ? primary.map(actionButton).join('') : button({label: 'Close', attrs: 'data-close data-fk="done"'})
    const note = primary.length || secondary.length || more.length ? '' : noActions(r)
    return `<span class="ms-auto flex flex-wrap items-center justify-end gap-2">${note}${moreMenu(r)}${secondary.map(actionButton).join('')}${main}</span>`
  }

  const documentInfo = r => section('Request details', detailsList(r, viewer))

  function approvalTabs(r) {
    return `<section class="rec-tabgroup ${DIVIDED}"><div class="rec-tabs sticky [top:var(--req-tabs-top,0px)] [z-index:2] flex gap-0.5 bg-surface [border-bottom:1px_solid_var(--line)] mb-3" role="tablist" aria-label="${esc(t('Approval stages'))}">${[['path', 'Approval path'], ['history', 'History']].map(([key, label]) => `<button type="button" class="rec-tab ${state.approvalTab === key ? 'on' : ''} [padding:var(--ds-space-075)_var(--ds-space-100)] [font-size:13px]! font-medium! text-muted! bg-transparent! border-0! [border-bottom:2px_solid_transparent]! [cursor:pointer] [&.on]:text-accent! [&.on]:[border-bottom-color:var(--accent)]! [&:hover:not(.on)]:text-ink! [&:hover:not(.on)]:bg-[var(--line-2)]! [&:focus-visible]:[outline:2px_solid_var(--focus)] [&:focus-visible]:[outline-offset:-2px] touch:min-h-11" role="tab" id="request-tab-${key}" aria-controls="request-panel-${key}" aria-selected="${state.approvalTab === key}" tabindex="${state.approvalTab === key ? 0 : -1}" data-approval-tab="${key}">${esc(t(label))}</button>`).join('')}</div><div class="rec-tabpanel" role="tabpanel" id="request-panel-path" aria-labelledby="request-tab-path" ${state.approvalTab === 'path' ? '' : 'hidden'}>${timeline(r)}</div><div class="rec-tabpanel" role="tabpanel" id="request-panel-history" aria-labelledby="request-tab-history" ${state.approvalTab === 'history' ? '' : 'hidden'}>${historyList(r, viewer)}</div></section>`
  }
  const heading = r => `<div class="dhd flex flex-wrap items-start gap-2 ${isDrawer() ? 'req-head flex-none border-b border-line' : ''}"><div class="min-w-0 flex-[1_1_12rem]"><h3 id="request-title" class="${isDrawer() ? 'text-heading-md font-semibold' : ''}" dir="auto" data-line>${esc(local(r.title))}</h3><p class="${isDrawer() ? 'mt-0.5 text-xs text-muted' : 'dhd-subtitle'}" data-line>${ltr(r.id)} · ${person(r.requester)}</p><div class="mt-1 flex flex-wrap gap-1">${statusBadges(r)}</div></div><span class="ms-auto flex flex-none items-center gap-1">${iconButton({label: 'Close', iconName: 'i-x', attrs: 'data-close data-fk="close"'})}</span></div>`

  function recordHtml(r) {
    const path = approvalTabs(r)
    const info = documentInfo(r)
    const body = isDrawer()
      ? `<div class="dbody req-pane min-h-0 flex-1 overflow-auto" data-scroll>${isNext() ? infoColumn(r) : `${section('Approval path', currentStage(r))}${info}`}${path}</div>`
      : `<div class="dbody flex min-h-0 flex-1 flex-col gap-5 overflow-auto req-pane md:grid ${isNext() && state.infoShut ? 'md:grid-cols-[minmax(0,1fr)_2.75rem]' : 'md:grid-cols-2'} md:overflow-hidden" data-request-layout data-scroll><div class="min-w-0 max-md:shrink-0 md:min-h-0 md:overflow-auto max-md:order-2 max-md:border-t max-md:border-line max-md:pt-4 md:border-e md:border-line md:pe-5" data-scroll>${path}</div><div class="min-w-0 max-md:shrink-0 md:min-h-0 md:overflow-auto" data-scroll data-testid="request-info">${isNext() ? infoColumn(r) : info}</div></div>`
    const footer = `<footer class="dfoot ${isDrawer() ? 'flex-none bg-surface!' : ''} req-foot relative flex flex-wrap items-center gap-2">${footerHtml(r)}</footer>`
    return `${heading(r)}${isDrawer() ? `${body}${footer}` : `<div class="dlg-inner flex min-h-0 flex-1 flex-col">${body}${footer}</div>`}`
  }

  function currentStage(r) {
    const s = r.stages[r.current]
    const [tone, , text] = STAGE_STATE[stageState(r, r.current)]
    const chips = `<div class="flex flex-wrap gap-1 mb-3" aria-label="${esc(t('Approval stages'))}">${r.stages.map((stage, i) => `<span class="${CHIP_CLASS}" ${i === r.current ? 'aria-current="step"' : ''}>${icon(STAGE_STATE[stageState(r, i)][1], 12)}${i + 1}. ${esc(t(stage.name))}</span>`).join('')}</div>`
    return `${chips}<div class="flex flex-wrap items-center justify-between gap-2"><strong>${esc(t(s.name))}</strong>${badge(tone, text)}</div><p class="text-xs text-muted">${esc(ruleText(s))}</p>${approverChips(s, r.current, 'current-approvers-more')}`
  }

  /** A2's details column folds to a rail, as the Geography hierarchy does; B2's folds in place. */
  function infoColumn(r) {
    const shut = state.infoShut
    const rail = shut && !isDrawer()
    const down = `<span class="inline-flex ${isDrawer() ? '' : 'md:hidden'} ${shut ? '' : 'rotate-180'}">${icon('i-caret', 12)}</span>`
    const chevron = isDrawer() ? down : `<span class="inline-flex max-md:hidden rtl:-scale-x-100">${icon(shut ? 'i-prev' : 'i-next', 15)}</span>${down}`
    // Folded in place (B2, and A2 on a phone) the header is a card, as the A2 rail is.
    const card = !shut ? '' : isDrawer() ? 'rounded-lg border border-line' : 'max-md:rounded-lg max-md:border max-md:border-line'
    const inset = !shut ? '' : isDrawer() ? 'px-3' : 'max-md:px-3'
    // One button for the whole header: title first, mark last. The A2 rail stands on end, mark on top.
    return `<section class="min-w-0 ${isDrawer() ? 'mb-6' : ''} ${card} ${rail ? 'md:h-full' : ''}"><h4 class="text-sm font-semibold ${rail ? 'md:h-full' : ''} ${shut ? '' : 'mb-3'}"><button type="button" class="flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 rounded-lg border-0 bg-transparent p-0 ${inset} text-start text-ink hover:text-accent focus-visible:[outline:2px_solid_var(--focus)] touch:min-h-11 ${rail ? 'md:h-full md:flex-col md:justify-start md:border md:border-solid md:border-line md:py-3 md:hover:bg-[var(--line-2)]' : ''}" data-info-toggle data-fk="info-toggle" aria-controls="request-info-body" aria-expanded="${!shut}"><span class="${rail ? 'md:rotate-180 md:[writing-mode:vertical-rl]' : ''}" data-info-title>${esc(t('Request details'))}</span><span class="inline-flex w-8 flex-none justify-center text-muted ${rail ? 'md:order-first' : ''}" aria-hidden="true" data-info-mark>${chevron}</span></button></h4><div id="request-info-body" ${shut ? 'hidden' : ''}>${detailsList(r, viewer)}</div></section>`
  }

  function toggleInfo() {
    hidePersonCard()
    pinDialog()
    state.infoShut = !state.infoShut
    render({focus: 'info-toggle'})
    applyExpandCollapseMotion(doc.getElementById('request-info-body'), !state.infoShut)
  }

  function toggleNote(button) {
    pinDialog()
    const key = button.dataset.noteToggle
    const open = !state.notes.has(key)
    state.notes[open ? 'add' : 'delete'](key)
    button.setAttribute('aria-expanded', String(open))
    button.setAttribute('aria-label', t(open ? 'Show less' : 'Show more'))
    button.firstElementChild.classList.toggle('rotate-180', open)
    const text = doc.getElementById(button.getAttribute('aria-controls'))
    text.classList.toggle('line-clamp-2', !open)
    if (open) delete text.dataset.clamp
    else text.dataset.clamp = ''
  }


  /* ---------- rendering ---------- */

  function removeDecision() {
    if (!decision) return
    decision.scrim.remove()
    decision = null
    releaseFocus()
  }

  /** A medium dialog above the record; `dismiss` answers a click on its backdrop. */
  function createSheet(labelledby, dismiss, layer = 'z-[200]') {
    const scrim = doc.createElement('div')
    const box = doc.createElement('div')
    scrim.className = `dscrim fixed inset-0 ${layer} flex items-center justify-center p-4 [background:var(--scrim)]`
    box.className = 'dlg dlg-w-medium rounded-xl overflow-hidden flex flex-col [max-height:90vh]'
    box.setAttribute('role', 'dialog')
    box.setAttribute('aria-modal', 'true')
    box.setAttribute('aria-labelledby', labelledby)
    box.tabIndex = -1
    scrim.append(box)
    doc.body.append(scrim)
    listen(scrim)
    scrim.addEventListener('click', event => { if (event.target === scrim) dismiss() })
    return {scrim, box}
  }

  /** The decision sits above the record, on the app's toned dialog. */
  function renderDecision(r) {
    if (!r || !state.pending) return removeDecision()
    const isNew = !decision
    if (isNew) decision = createSheet('request-decision-title', cancel)
    decision.box.dataset.tone = DECISION_DIALOG[state.pending][0]
    decision.box.innerHTML = decisionHtml(r)
    if (isNew) trapFocus(decision.box)
  }

  function removeOverlay() {
    removeComposer()
    removeDecision()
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
      scrim.className = 'drscrim fixed inset-0 z-[119] [background:var(--scrim)] backdrop-blur-[4px]'
      box.className = 'drawer-w-wide fixed inset-y-0 end-0 z-[120] flex flex-col bg-surface text-ink shadow-shell [zoom:var(--ui-scale,1)]'
      // The scrim holds the panel, as the assistant drawer does, so both leave together.
      scrim.append(box)
      doc.body.append(scrim)
      // On a phone the floating controls button would cover the footer actions.
      doc.getElementById('kit-pill')?.classList.add('max-sm:invisible')
    } else {
      scrim.className = 'dscrim fixed inset-0 z-[120] flex items-center justify-center p-4 [background:var(--scrim)] backdrop-blur-[4px]'
      box.className = 'dlg dlg-w-x-large rounded-xl overflow-hidden flex flex-col [max-height:90vh]'
      box.dataset.tone = 'default'
      scrim.append(box)
      doc.body.append(scrim)
    }
    const nodes = [scrim]
    nodes.forEach(listen)
    scrim.addEventListener('click', event => {
      if (event.target === scrim) close()
    })
    box.addEventListener('keydown', event => {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      if (box.querySelector('.mlist.open')) return
      if (isDrawer()) {
        event.preventDefault()
        close()
      }
    })
    overlay = {variant, nodes, box, isNew: true}
    return overlay
  }

  /**
   * The dialog is as tall as its content and centred. Once the reader opens
   * something inside it, its top stays where it is and it grows downwards, so
   * what they clicked does not move from under the pointer.
   */
  function pinDialog() {
    if (isDrawer() || !overlay) return
    const [scrim] = overlay.nodes
    const {box} = overlay
    const {top} = box.getBoundingClientRect()
    // Already pinned, or filling a phone's screen.
    if (scrim.style.alignItems || top < 1) return
    scrim.style.alignItems = 'flex-start'
    scrim.style.paddingTop = `${top}px`
    box.style.maxHeight = `${Math.min(innerHeight * 0.9, innerHeight - top - 16) / (box.currentCSSZoom || 1)}px`
  }

  function unpinDialog() {
    if (isDrawer() || !overlay) return
    overlay.nodes[0].style.alignItems = overlay.nodes[0].style.paddingTop = overlay.box.style.maxHeight = ''
  }

  // A list row exists twice (table and phone card); focus the one on screen.
  const find = (scope, key) => [...(scope?.querySelectorAll(`[data-fk="${key}"]:not(:disabled), #${key}`) || [])].find(node => node.getClientRects().length)

  function render({focus} = {}) {
    const root = view()
    if (!root || !active) return
    const held = doc.activeElement?.closest?.('[data-fk]')?.dataset.fk
    const r = record()
    if (r) markOpened(r, viewer, now())
    root.innerHTML = listHtml()
    if (r) {
      const current = mountOverlay()
      hidePersonCard()
      // Redrawing the same record keeps the reader where they were.
      const scrolled = current.recordId === r.id ? [...current.box.querySelectorAll('[data-scroll]')].map(node => node.scrollTop) : []
      if (current.recordId !== r.id) unpinDialog()
      current.recordId = r.id
      current.box.innerHTML = recordHtml(r)
      current.box.querySelectorAll('[data-scroll]').forEach((node, i) => { node.scrollTop = scrolled[i] || 0 })
      if (current.isNew) {
        current.isNew = false
        trapFocus(current.box)
        current.box.focus()
      }
      renderDecision(r)
    } else removeOverlay()
    textWatch.disconnect()
    for (const scope of [root, overlay?.box, decision?.box].filter(Boolean)) watchText(scope)
    const scope = decision?.box || overlay?.box || root
    const target = [focus, held].filter(Boolean).map(key => find(scope, key)).find(Boolean)
    if (target) target.focus()
    else if (held && overlay) (decision?.box || overlay.box).focus()
  }

  function open(id) {
    state.queue = listed().map(r => r.id)
    if (!state.queue.includes(id)) state.queue = [id]
    Object.assign(state, {openId: id, pending: null, target: '', approvalTab: 'path', expanded: new Set(), times: new Set(), notes: new Set()})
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
    render({focus: ['return', 'previous', 'delegate', 'reassign', 'info','revoke', 'remind', 'escalate', 'reopen'].includes(action) ? 'more' : `act-${action}`})
  }

  /** Applies an action. A missing reason keeps the person on the field. */
  function perform(action) {
    const r = record()
    if (!r || !actionsFor(r, viewer).includes(action)) return
    const reason = (state.drafts[draftKey(r.id)] || '').trim()
    const scope = decision?.box || view()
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
    for (const key of Object.keys(state.drafts)) if (key.startsWith(`${r.id}:`)) delete state.drafts[key]
    Object.assign(state, {pending: null, target: '', editAmount: ''})
    toast({tone: 'ok', title: t(ACTIONS[action].log), body: `${r.id} · ${local(r.title)}`})
    if (autoAdvance) {
      const idx = state.queue.indexOf(r.id)
      const nextId = state.queue.slice(idx + 1).find(id => {
        const item = samples.find(x => x.id === id)
        return item && awaits(item, viewer)
      })
      if (nextId) {
        Object.assign(state, {openId: nextId, approvalTab: 'path', expanded: new Set(), times: new Set(), notes: new Set()})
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
    if ((el = hit('[data-stage-toggle]'))) toggleStage(el)
    else if (hit('[data-info-toggle]')) toggleInfo()
    else if ((el = hit('[data-note-toggle]'))) toggleNote(el)
    else if ((el = hit('[data-times]'))) toggleTimes(el)
    else if ((el = hit('[data-message]'))) openComposer(el.dataset.message, Number(el.dataset.stage))
    else if ((el = hit('[data-buzz]'))) sendBuzz(el.dataset.buzz, Number(el.dataset.stage))
    else if ((el = hit('[data-open-mail]'))) mail.open(el.dataset.openMail)
    else if ((el = hit('[data-person]'))) showPersonCard(el, true)
    else if (hit('.menu > button[aria-haspopup]')) {
      hidePersonCard()
      return
    }
    else if ((el = hit('[data-open]'))) open(el.dataset.open)
    else if ((el = hit('[data-approval-tab]'))) selectApprovalTab(el)
    else if (hit('[data-close]')) {
      event.preventDefault()
      close()
    } else if ((el = hit('[data-view-switch] [data-value]'))) {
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
      const list = view().querySelector('[data-rows]')
      list.innerHTML = rows()
      watchText(list)
    } else if (event.target.id === 'request-reason') state.drafts[draftKey(state.openId)] = event.target.value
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
    pinDialog()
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
      const requested = new URLSearchParams(location.search).get('variant')
      if (VARIANTS.includes(requested)) variant = requested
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
