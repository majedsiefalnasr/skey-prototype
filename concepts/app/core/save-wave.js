// Eligibility for the Expressive record-save wave (#237). Pure: a screen reports
// what its save did, and only a confirmed change may start the wave.
export function saveWaveEligible({saved = false, hasErrors = false, changed = false, pending = false} = {}) {
  return saved && !hasErrors && changed && !pending
}
