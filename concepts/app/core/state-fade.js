// Which records changed state since the last render of the same list. Only a
// record that was seen before and now has a different state counts: a first
// render, an unchanged redraw and a timer refresh with the same state return
// nothing, so their indicators do not fade.
export function changedStateKeys(seen, records, keyOf, stateOf) {
  const changed = []
  const next = new Map()
  for (const record of records) {
    const key = keyOf(record)
    const state = stateOf(record)
    next.set(key, state)
    if (seen && seen.has(key) && seen.get(key) !== state) changed.push(key)
  }
  return {changed, next}
}

export function fadeStateIndicator(indicator, reduced) {
  indicator?.animate?.([{opacity: 0.4}, {opacity: 1}], {duration: reduced ? 100 : 150, easing: 'ease-out'})
}

/** Fade the indicator of each changed record. Runs only after the new markup exists. */
export function fadeStateIndicators(root, keys, reduced) {
  for (const key of keys) {
    const row = [...root.querySelectorAll('[data-list-row-key]')].find(el => el.dataset.listRowKey === String(key))
    fadeStateIndicator(row?.querySelector('[data-state-indicator]'), reduced)
  }
}

export const reducedMotion = () => globalThis.document?.documentElement.dataset.motion === 'reduced'

/** A field message or record status that has just appeared fades in from nothing (#211). */
export function fadeInMessage(node, reduced) {
  node?.animate?.([{opacity: 0}, {opacity: 1}], {duration: reduced ? 100 : 150, easing: 'ease-out'})
}

/** Fades a message the first time it shows for `key`. The same message drawn again, as a
    redraw or an unchanged check does, stays still; clearing it lets it fade next time. */
export function createMessageFade(isReduced = reducedMotion) {
  const shown = new Map()
  return (key, node, message) => {
    if (!message) return void shown.delete(key)
    if (shown.get(key) === message) return
    shown.set(key, message)
    fadeInMessage(node, isReduced())
  }
}

/** For a dialog whose error text is a fixed element, shared by one or more fields (#211).
    `problem(control, errorNode, message)` marks the control invalid and shows the message,
    which fades in once; an empty message clears both. Wire the control to the error node
    with aria-describedby in the markup. */
export function createFieldProblem(isReduced = reducedMotion) {
  const fade = createMessageFade(isReduced)
  return (control, errorNode, message) => {
    errorNode.textContent = message
    if (message) control.setAttribute('aria-invalid', 'true')
    else control.removeAttribute('aria-invalid')
    fade(errorNode.id, errorNode, message)
  }
}
