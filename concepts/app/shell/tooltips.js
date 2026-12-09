// Tooltips for icon only controls, app wide. A button or link with no visible
// text names itself with aria-label, a screen reader only span or a title; this
// shows that name in one styled tooltip, the same one everywhere, instead of the
// browser's slow plain one. One observer covers every screen, dialog and menu,
// including ones drawn later and ones whose label changes with the language.
// A control that draws its own `.tip` keeps it.
//
// The name stays the accessible name: a name that came from `title` moves to
// `aria-label` first, so removing the native tooltip never leaves a bare icon.
// The tooltip is hidden from screen readers for that reason, and goes away on
// Escape, scroll, press and leaving the control. Touch has no hover, so it
// shows for the mouse and for keyboard focus only.
const ICON_ONLY = 'button, a[href], summary, [role="button"], [role="menuitem"]'
const SHOW_DELAY_MS = 250
const GAP = 6
const EDGE = 4

// Text a sighted user can read on the control, ignoring icons and sr-only text.
function visibleText(node) {
  if (node.nodeType === Node.TEXT_NODE) return node.textContent.trim()
  if (node.nodeType !== Node.ELEMENT_NODE) return ''
  if (node.matches('svg, [hidden], .sr-only, [aria-hidden="true"]')) return ''
  return [...node.childNodes].map(visibleText).join('')
}

function nameOf(control) {
  const label = control.getAttribute('aria-label')
  if (label) return label.trim()
  const hidden = [...control.querySelectorAll('.sr-only')].map(span => span.textContent.trim()).join(' ').trim()
  return hidden || (control.getAttribute('title') || '').trim()
}

function sync(control) {
  const text = control.querySelector('.tip') || visibleText(control) ? '' : nameOf(control)
  if (!text) {
    control.removeAttribute('data-tip')
    return
  }
  if (control.hasAttribute('title')) {
    if (!control.hasAttribute('aria-label') && !control.querySelector('.sr-only')) control.setAttribute('aria-label', text)
    control.removeAttribute('title')
  }
  if (control.dataset.tip !== text) control.dataset.tip = text
}

function scan(root) {
  if (root.nodeType !== Node.ELEMENT_NODE) return
  if (root.matches(ICON_ONLY)) sync(root)
  root.querySelectorAll(ICON_ONLY).forEach(sync)
}

function createTip() {
  const tip = document.createElement('div')
  tip.className = 'app-tooltip'
  tip.setAttribute('aria-hidden', 'true')
  // The top layer keeps it above dialogs; without it the fixed position still works.
  if ('showPopover' in tip) tip.popover = 'manual'
  return tip
}

export function mountTooltips(root = document.body) {
  if (!('MutationObserver' in window)) return () => {}
  scan(root)

  const tip = createTip()
  let current = null
  let timer = 0

  function hide() {
    clearTimeout(timer)
    timer = 0
    current = null
    tip.removeAttribute('data-open')
    if (tip.isConnected) {
      if ('showPopover' in tip && tip.matches(':popover-open')) tip.hidePopover()
      tip.remove()
    }
  }

  function show(control) {
    if (!control.isConnected || !control.dataset.tip) return hide()
    tip.textContent = control.dataset.tip
    // Measure while hidden, then place under the control, or above when the
    // viewport has no room, and keep it inside the viewport sideways.
    document.body.append(tip)
    if ('showPopover' in tip) tip.showPopover()
    const box = control.getBoundingClientRect()
    const width = tip.offsetWidth
    const height = tip.offsetHeight
    const below = box.bottom + GAP + height <= window.innerHeight - EDGE
    tip.style.top = `${below ? box.bottom + GAP : Math.max(EDGE, box.top - GAP - height)}px`
    tip.style.left = `${Math.min(Math.max(EDGE, box.left + box.width / 2 - width / 2), window.innerWidth - width - EDGE)}px`
    tip.setAttribute('data-open', '')
    current = control
  }

  function schedule(control, delay) {
    hide()
    current = control
    if (delay) timer = window.setTimeout(() => show(control), delay)
    else show(control)
  }

  const onOver = event => {
    if (event.pointerType === 'touch') return
    const control = event.target.closest?.('[data-tip]')
    if (!control) return hide()
    if (control !== current) schedule(control, SHOW_DELAY_MS)
  }
  const onOut = event => {
    if (current && !(event.relatedTarget && current.contains(event.relatedTarget))) hide()
  }
  const onFocus = event => {
    const control = event.target.closest?.('[data-tip]')
    if (control && control.matches(':focus-visible')) schedule(control, 0)
  }
  const onKey = event => {
    if (event.key === 'Escape') hide()
  }

  document.addEventListener('pointerover', onOver, true)
  document.addEventListener('pointerout', onOut, true)
  document.addEventListener('focusin', onFocus, true)
  document.addEventListener('focusout', hide, true)
  document.addEventListener('keydown', onKey, true)
  document.addEventListener('pointerdown', hide, true)
  document.addEventListener('scroll', hide, true)
  document.addEventListener('wheel', hide, {capture: true, passive: true})

  const observer = new MutationObserver(records => {
    for (const record of records) {
      if (record.target === tip || record.target.closest?.('.app-tooltip')) continue
      if (record.type === 'attributes') {
        const control = record.target.closest?.(ICON_ONLY)
        if (control) sync(control)
      } else if (record.type === 'characterData') {
        const control = record.target.parentElement?.closest(ICON_ONLY)
        if (control) sync(control)
      } else {
        record.addedNodes.forEach(scan)
        const control = record.target.closest?.(ICON_ONLY)
        if (control) sync(control)
      }
    }
    // The control that owns the open tooltip left or changed its name.
    if (current && (!current.isConnected || !current.dataset.tip)) hide()
    else if (current && tip.isConnected && tip.textContent !== current.dataset.tip) tip.textContent = current.dataset.tip
  })
  observer.observe(root, {subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['aria-label', 'class', 'hidden', 'title']})

  return () => {
    observer.disconnect()
    hide()
    document.removeEventListener('pointerover', onOver, true)
    document.removeEventListener('pointerout', onOut, true)
    document.removeEventListener('focusin', onFocus, true)
    document.removeEventListener('focusout', hide, true)
    document.removeEventListener('keydown', onKey, true)
    document.removeEventListener('pointerdown', hide, true)
    document.removeEventListener('scroll', hide, true)
    document.removeEventListener('wheel', hide, true)
  }
}
