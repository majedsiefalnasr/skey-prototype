// Shared dialog focus facility, first extracted from the single-file legacy
// application script (concepts/app/legacy-app.js). Every overlay in the app
// (print settings, appearance, customize, keyboard shortcuts, AI assistant
// drawer, record pager guard, customer nested drawers, etc.) calls
// trapFocus()/releaseFocus() from this one shared instance.
//
// Open overlays form a stack (#31), so a dialog opened from another dialog
// hands focus and the Tab trap back to its parent when it closes.
// A dialog redrawn in place keeps the return target it opened with.
// releaseFocus() releases the topmost overlay its caller has already hidden;
// if every trapped overlay is still rendered, the call is a no-op. Focus
// returns to the element that opened the overlay, or to the last focused
// element when a menu dropped focus to <body> before the overlay opened.
// A menu item hands focus to the button of its outermost menu, because the
// menu closes around it. An element that was re-rendered is matched by id or
// aria-label; a hidden one falls back to the nearest visible opener: the
// details summary, the .menu button, or the [aria-controls] or
// [aria-haspopup] owner. Failing that, focus goes into the parent overlay.
// returnFocus() applies the same fallback for overlays that keep their own
// focus handling, such as the collaboration confirm.
//
// Escape closes the topmost trapped modal (.dlg) when nothing
// else handled the key: its handler did not close it, call preventDefault()
// or stop the event. It presses the single close button in the dialog
// header, or clicks the backdrop of a dialog without one (the unsaved-changes
// guards), so the dialog's own close logic runs. A popup open inside the
// dialog keeps the key for itself.
//
// A modal opened or closed here also gets its motion (motion.js), and
// `<html data-keyboard>` says whether the last input was a key, which stills it.
//
// createDialogFocus(document) returns {trapFocus, releaseFocus, dispose}.

import {createDialogMotion} from './motion.js'

export const FOCUSABLE =
  'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),summary,[tabindex]:not([tabindex="-1"])'
const MENU = '[role="menu"], .mlist'
const ESCAPE_CLOSES = '.dlg'
const OPEN_POPUP = '[aria-haspopup]:not([aria-haspopup="dialog"])[aria-expanded="true"], details.data-menu[open], .mlist.open'

// A dialog still fading out is closed already.
const rendered = element =>
  Boolean(element?.isConnected && element.getClientRects().length && !element.closest('[data-closing]'))
// What Tab can really reach: nothing inside a closed <details>, and only the
// checked radio of a group.
export const tabbable = (element, box) =>
  element.offsetParent !== null &&
  // A roving tree keeps its other rows out of the Tab order.
  !element.matches('[role="treeitem"][tabindex="-1"]') &&
  !element.closest('details:not([open]) > :not(summary)') &&
  !(element.matches('input[type="radio"]:not(:checked)') &&
    box.querySelector(`input[type="radio"][name="${CSS.escape(element.name)}"]:checked`))
const isMenuItem = element =>
  element.matches('[role^="menuitem"]') || Boolean(element.parentElement?.closest(MENU))

function openerOf(node, document) {
  if (node.matches('details')) return node.querySelector(':scope > summary')
  if (node.matches('.menu')) return node.querySelector(':scope > button')
  const owners = node.id
    ? [...document.querySelectorAll(`[aria-controls~="${CSS.escape(node.id)}"]`)].filter(rendered)
    : []
  if (owners.length === 1) return owners[0]
  if (node.matches(MENU)) return node.parentElement?.querySelector(':scope > [aria-haspopup]') ?? null
  return null
}

function menuButtonOf(item, document) {
  let button = null
  for (let node = item.parentElement; node && node !== document.body; node = node.parentElement) {
    if (node.matches('[role="dialog"], [role="alertdialog"]')) break
    if (!node.matches(`details, .menu, ${MENU}`)) continue
    const opener = openerOf(node, document)
    if (!opener || opener === item) continue
    button = opener
    if (!isMenuItem(opener)) break
  }
  return button
}

function replacementOf(element, document) {
  if (element.isConnected) return null
  if (element.id) return document.getElementById(element.id)
  const label = element.getAttribute('aria-label')
  if (!label) return null
  const matches = [...document.querySelectorAll(`${element.localName}[aria-label="${CSS.escape(label)}"]`)].filter(rendered)
  return matches.length === 1 ? matches[0] : null
}

function returnCandidates(element, document) {
  if (!element || element === document.body) return []
  const candidates = isMenuItem(element)
    ? [menuButtonOf(element, document), element]
    : [element, replacementOf(element, document)]
  for (let node = element?.parentElement; node && node !== document.body; node = node.parentElement) {
    candidates.push(openerOf(node, document))
  }
  return candidates.filter(Boolean)
}

/**
 * Focus `element`, or its nearest stand-in when it is hidden or gone.
 * @param {Element | null} element
 * @param {Document} document
 * @param {Element | null} [within] only accept a target inside this element
 * @returns {boolean} whether a target took focus
 */
export function returnFocus(element, document, within = null) {
  for (const candidate of returnCandidates(element, document)) {
    if (!rendered(candidate) || (within && !within.contains(candidate))) continue
    candidate.focus()
    if (document.activeElement === candidate) return true
  }
  return false
}

function closeByEscape(box) {
  const header = box.querySelector('.dhd, .kh')
  const buttons = header ? [...header.querySelectorAll('button.ibtn')].filter(rendered) : []
  if (buttons.length === 1) buttons[0].click()
  else box.parentElement?.click()
}

/**
 * @param {Document} document
 */
export function createDialogFocus(document) {
  const stack = []
  let trapped = null,
    lastFocused = null,
    escaping = null
  const motion = createDialogMotion(document)

  // `replaces`: the dialog this one redraws in place (a language change). It keeps
  // its place in the stack and the focus is the caller's to keep.
  const trapFocus = (box, replaces = null) => {
    if (!box) return
    const entry = replaces && stack.find(item => item.box === replaces)
    if (entry) {
      entry.box = box
      entry.shown = motion.enter(box, true)
      if (trapped === replaces) trapped = box
      return
    }
    const active = document.activeElement === document.body ? lastFocused : document.activeElement
    const existing = stack.findIndex(entry => entry.box === box || (!entry.box.isConnected && entry.box.contains(active)))
    // A dialog redrawn in place does not arrive again.
    const redraw = existing !== -1
    const returnTo = existing === -1 ? active : stack.splice(existing, 1)[0].returnTo
    const shown = motion.enter(box, redraw)
    stack.push({box, returnTo, shown})
    trapped = box
    const first = box.querySelector(FOCUSABLE)
    ;(first || box).focus?.()
  }
  const releaseFocus = () => {
    const index = stack.findLastIndex(entry => !rendered(entry.box))
    if (index === -1) return
    const [{returnTo, shown}] = stack.splice(index, 1)
    if (!stack.slice(index).some(entry => rendered(entry.box))) {
      trapped = stack.findLast(entry => rendered(entry.box))?.box ?? null
      if (!returnFocus(returnTo, document, trapped) && trapped) (trapped.querySelector(FOCUSABLE) || trapped).focus?.()
    }
    motion.exit(shown)
  }

  const controller = new AbortController()
  // Captured, so it is set before any handler opens or closes something.
  for (const type of ['keydown', 'pointerdown'])
    document.addEventListener(type, () => document.documentElement.toggleAttribute('data-keyboard', type === 'keydown'), {
      capture: true,
      signal: controller.signal,
    })
  document.addEventListener(
    'focusin',
    e => {
      lastFocused = e.target
    },
    {signal: controller.signal}
  )
  document.addEventListener(
    'keydown',
    e => {
      if (e.key !== 'Tab' || !trapped) return
      const items = [...trapped.querySelectorAll(FOCUSABLE)].filter(el => tabbable(el, trapped))
      if (!items.length) return
      const first = items[0],
        last = items[items.length - 1]
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault()
        first.focus()
      }
    },
    {capture: true, signal: controller.signal}
  )
  const view = document.defaultView
  view?.addEventListener(
    'keydown',
    e => {
      escaping = null
      if (e.key !== 'Escape' || e.isComposing || !trapped?.matches(ESCAPE_CLOSES)) return
      if (!trapped.querySelector(OPEN_POPUP)) escaping = trapped
    },
    {capture: true, signal: controller.signal}
  )
  view?.addEventListener(
    'keydown',
    e => {
      const box = escaping
      escaping = null
      if (e.key !== 'Escape' || !box || e.defaultPrevented || box !== trapped || !rendered(box)) return
      e.preventDefault()
      closeByEscape(box)
    },
    {signal: controller.signal}
  )

  function dispose() {
    controller.abort()
    trapped = null
    stack.length = 0
  }

  return {trapFocus, releaseFocus, dispose}
}
