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

/** Fade the indicator of each changed record. Runs only after the new markup exists. */
export function fadeStateIndicators(root, keys, reduced) {
  const duration = reduced ? 100 : 150
  for (const key of keys) {
    const row = [...root.querySelectorAll('[data-list-row-key]')].find(el => el.dataset.listRowKey === String(key))
    const indicator = row?.querySelector('[data-state-indicator]')
    if (indicator?.animate) indicator.animate([{opacity: 0.4}, {opacity: 1}], {duration, easing: 'ease-out'})
  }
}
