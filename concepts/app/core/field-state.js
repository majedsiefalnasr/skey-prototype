// Shared field-state rules for issue #211. Pure functions: they decide what
// changed and what may be confirmed, and the screens paint the result.

/** Ids that are invalid now and were not invalid before. Only these get a fresh cue. */
export function freshInvalidIds(previousIds, currentIds) {
  const before = new Set(previousIds)
  return currentIds.filter(id => !before.has(id))
}

/** Changed field ids that may read as saved. A failed or errored save confirms nothing. */
export function confirmedSavedIds({saved, hasErrors, changedIds}) {
  return saved && !hasErrors ? [...changedIds] : []
}

/** Record heading. The separator only appears when the name is present. */
export function recordTitle(customerNo, customerName) {
  return customerName ? `${customerNo} · ${customerName}` : String(customerNo)
}
