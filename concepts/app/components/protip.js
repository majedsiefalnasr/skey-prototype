// Quiet contextual ProTips under data lists and empty list states, the
// app-wide opt-out dialog, and the per-visit dismissal. Copy that teaches a
// keyboard command prints the chord that command uses on this device; copy
// that teaches a visible control names that control, never a chord the screen
// does not answer. Eligibility and device state live in core/protips.js.
//
// The presenter watches the DOM (a MutationObserver on document.body) rather
// than having each list announce its state: lists redraw in place, and this
// keeps every list screen out of the ProTip code. The watch is narrowed to
// class and hidden attributes; locale, input mode and motion arrive from their
// stores.
import {createProTips, eligibleTips} from '../core/protips.js'
import {bindingsForScreen, currentScreen, detectPlatform, formatKeys, isVisible} from '../core/shortcuts.js'
import {escapeHtml, KEY_CHIP_CLASS} from './collab/fields.js'
import {renderToggle} from './toggle.js'

const LIST_SCREENS = new Set([
  'list',
  'customers-list',
  'geo-list',
  'notes',
  'people',
  'notifications',
])
const ADD_CONTROL = '#list-add, #customer-list-add, #geo-list-add, [data-collab-new]'
const WATCH = {
  subtree: true,
  childList: true,
  attributes: true,
  attributeFilter: ['class', 'hidden'],
}
const TIP_TEXT = {
  'copy-value': 'Press {keys} to copy the value of the focused cell.',
  'new': 'Use {control} to create a new one.',
  help: 'Press {keys} to see every shortcut on this screen.',
  'touch-open': 'Tap the record link to open it.',
  'touch-double-open': 'Double-tap a row to open it.',
  'touch-start': 'Tap {control} to create a new one.',
  expressive: 'Try Expressive motion in Profile to add more movement to screens.',
}

const visible = (root, selector) => [...root.querySelectorAll(selector)].filter(isVisible)

// The visible list shell, or the visible page-level empty state, of the active
// list screen. `state` is `empty` when the list has nothing to show.
function findSurface(document) {
  const pool = visible(document, '.page-content [data-empty], .page-content .data-list-shell')
  for (const element of pool) {
    if (element.matches('.data-list-shell')) {
      if (element.closest('.dlg, .dscrim')) continue
      const hasRows = visible(element, '[data-list-row-key], [data-row-id]').length > 0
      const empty = !hasRows || [...element.querySelectorAll('.customer-lookup-empty, .data-adaptive-empty')].some(isVisible)
      return {anchor: element, state: empty ? 'empty' : 'list'}
    }
    if (element.closest('.dlg, .dscrim, .data-list-shell')) continue
    if (element.closest('#profile-canvas, [data-record-surface]')) continue
    return {anchor: element, state: 'empty'}
  }
  return null
}

function controlFor(document) {
  return visible(document, ADD_CONTROL).find(element => !element.closest('[hidden]')) ?? null
}

function tipMarkup({tip, t, platform, control, bindings}) {
  const binding = tip.bindingId ? bindings.find(item => item.id === tip.bindingId) : null
  const keys = binding
    ? `<kbd dir="ltr" class="${KEY_CHIP_CLASS}">${escapeHtml(formatKeys(binding, platform))}</kbd>`
    : ''
  const label = escapeHtml((control?.textContent ?? '').trim() || String(t('Add')))
  const bodyHtml = escapeHtml(String(t(TIP_TEXT[tip.id] ?? '')))
    .replace('{keys}', keys)
    .replace('{control}', `<span class="font-semibold text-ink">${label}</span>`)
  return {
    bodyHtml,
    html: `<div class="mt-3 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-center text-body text-muted" role="note">
      <svg width="15" height="15" aria-hidden="true" class="flex-none"><use href="#i-bulb" /></svg>
      <span class="min-w-0">${bodyHtml}</span>
      <button type="button" class="ibtn flex-none" data-protip-dismiss aria-label="${escapeHtml(String(t('Dismiss tip')))}">
        <svg width="14" height="14" aria-hidden="true"><use href="#i-x" /></svg>
      </button>
    </div>`,
  }
}

export function createProTipPresenter({document, t, locale, inputMode, motion, proTips = createProTips(), getScreen, trapFocus, releaseFocus}) {
  const platform = detectPlatform()
  let lastScreen = ''
  let lastPath = location.pathname
  let lastVisit = ''
  let current = null // {visit, bodyHtml, anchor, element}
  let dialog = null
  let dialogReturnTo = null
  const dialogHost = document.createElement('div')
  const expressiveVisits = new Set()
  let scheduled = false
  let observer = null

  function removeTip() {
    current?.element.remove()
    current = null
  }

  function endVisit() {
    if (!current) return
    proTips.leave(current.visit)
    removeTip()
  }

  // Keep the Expressive tip eligible for its current visit after marking it
  // seen, so a redraw does not replace it mid-visit.
  function eligibleFor({state, control, anchor, bindings}, visit) {
    const actions = bindings.map(({id}) => id)
    const hasRecordLink = visible(anchor, 'button[data-list-open-record], button[data-row-open]').length > 0
    const hasDoubleTapRow = visible(anchor, '.data-list-record-row[data-list-row-key]').length > 0
    if (state === 'list' && hasRecordLink) actions.push('open-row')
    if (state === 'list' && hasDoubleTapRow) actions.push('double-tap-open')
    if (state === 'empty' && control) actions.push('new')
    const seenTips = proTips.hasSeen('expressive') && !expressiveVisits.has(visit) ? ['expressive'] : []
    return eligibleTips({
      state,
      actions,
      touch: Boolean(inputMode?.touch),
      motionPreference: motion?.preference ?? 'auto',
      seenTips,
    })
  }

  function build(html) {
    const template = document.createElement('template')
    template.innerHTML = html.trim()
    const element = template.content.firstElementChild
    element.querySelector('[data-protip-dismiss]')?.addEventListener('click', dismissCurrent)
    return element
  }

  function render({anchor, control, visit, bindings}, tip) {
    const {html, bodyHtml} = tipMarkup({tip, t, platform, control, bindings})
    if (tip.id === 'expressive') {
      expressiveVisits.add(visit)
      proTips.markSeen('expressive')
    }
    const sameAnchor = current && current.element.isConnected && current.anchor === anchor
    if (sameAnchor && current.element.previousElementSibling === anchor) {
      if (current.bodyHtml === bodyHtml) return
      const element = build(html)
      current.element.replaceWith(element)
      current = {...current, bodyHtml, element}
      return
    }
    removeTip()
    const element = build(html)
    anchor.insertAdjacentElement('afterend', element)
    current = {visit, bodyHtml, anchor, element}
  }

  function resetVisit() {
    removeTip()
    proTips.leave()
    proTips.clearDismissals()
    expressiveVisits.clear()
    lastVisit = ''
  }

  function sync() {
    const screen = getScreen()
    const path = location.pathname
    const screenChanged = screen !== lastScreen || path !== lastPath
    if (screenChanged) {
      resetVisit()
      lastScreen = screen
      lastPath = path
    }
    const enabled = proTips.isEnabled()
    const found = LIST_SCREENS.has(screen) && enabled ? findSurface(document) : null
    if (!found) {
      if ((!LIST_SCREENS.has(screen) || !enabled) && !screenChanged) resetVisit()
      return
    }
    const visit = `${path}:${screen}`
    if (visit !== lastVisit) {
      if (!screenChanged) resetVisit()
      lastVisit = visit
    }
    const control = controlFor(document)
    const bindings = bindingsForScreen(currentScreen(document))
    const context = {...found, control, bindings, visit}
    const tip = proTips.enter(visit, eligibleFor(context, visit))
    if (!tip) return removeTip()
    render(context, tip)
  }

  function dismissCurrent(event) {
    if (!current) return
    const returnTo = visible(document, '[data-list-search]')[0] ?? controlFor(document)
    proTips.dismiss(current.visit)
    endVisit()
    if (proTips.shouldAskToDisable()) openDisableDialog(returnTo)
    else if (event.detail === 0 && returnTo?.isConnected) returnTo.focus()
  }

  function closeDialog() {
    if (!dialog) return
    dialog.remove()
    dialog = null
    releaseFocus()
    if (document.activeElement === document.body && dialogReturnTo?.isConnected) dialogReturnTo.focus()
    dialogReturnTo = null
  }

  // "Don't ask again" only silences this prompt; closing the dialog any way
  // other than "Turn off" keeps ProTips on.
  function openDisableDialog(returnTo = null) {
    if (dialog) return
    dialogReturnTo = returnTo
    const template = document.createElement('template')
    template.innerHTML = `<div class="dscrim open fixed [inset:0] [background:var(--scrim)] backdrop-blur-[4px] [z-index:130] flex items-center justify-center [padding:var(--ds-space-300)]">
      <div class="dlg dlg-w-small rounded-xl overflow-hidden flex flex-col" data-tone="warning" role="dialog" aria-modal="true" aria-labelledby="protip-disable-title" aria-describedby="protip-disable-body">
        <div class="dhd flex items-start gap-3">
          <svg width="17" height="17" aria-hidden="true" class="[margin-top:var(--ds-space-025)]"><use href="#i-bulb" /></svg>
          <div><h3 class="text-heading font-bold" id="protip-disable-title">${escapeHtml(String(t('Turn off ProTips everywhere?')))}</h3></div>
          <button type="button" class="ibtn ms-auto" data-protip-close aria-label="${escapeHtml(String(t('Close')))}"><svg width="15" height="15" aria-hidden="true"><use href="#i-x" /></svg></button>
        </div>
        <div class="dlg-inner">
          <div class="dbody [padding:var(--ds-space-200)_var(--ds-space-200)] text-body text-ink">
            <p id="protip-disable-body">${escapeHtml(String(t('ProTips stay hidden on every screen on this device. You can show them again from Profile.')))}</p>
            <div class="mt-3">${renderToggle({id: 'protip-skip-confirm', label: String(t("Don't ask again"))})}</div>
          </div>
          <div class="dfoot [padding:var(--ds-space-150)_var(--ds-space-200)] flex justify-end gap-2">
            <button type="button" class="lbtn out" data-protip-keep>${escapeHtml(String(t('Keep ProTips')))}</button>
            <button type="button" class="lbtn pri" data-protip-off>${escapeHtml(String(t('Turn off ProTips')))}</button>
          </div>
        </div>
      </div>
    </div>`
    const element = template.content.firstElementChild
    if (!dialogHost.isConnected) document.body.append(dialogHost)
    dialogHost.append(element)
    dialog = element
    const skip = element.querySelector('#protip-skip-confirm')
    const saveChoiceAndClose = () => {
      if (skip.checked) proTips.setSkipConfirmation(true)
      closeDialog()
    }
    element.querySelectorAll('[data-protip-close], [data-protip-keep]').forEach(button =>
      button.addEventListener('click', saveChoiceAndClose)
    )
    element.addEventListener('click', event => {
      if (event.target === element) saveChoiceAndClose()
    })
    element.querySelector('[data-protip-off]').addEventListener('click', () => {
      saveChoiceAndClose()
      proTips.setEnabled(false)
      sync()
    })
    trapFocus(element.querySelector('.dlg'))
  }

  const observe = () => observer.observe(document.body, WATCH)
  const schedule = () => {
    if (scheduled) return
    scheduled = true
    requestAnimationFrame(() => {
      scheduled = false
      observer.disconnect()
      try {
        sync()
      } finally {
        observe()
      }
    })
  }

  return {
    start() {
      observer = new MutationObserver(schedule)
      observe()
      locale?.subscribe?.(schedule)
      inputMode?.subscribe(schedule)
      motion?.subscribe?.(schedule)
      sync()
    },
  }
}
