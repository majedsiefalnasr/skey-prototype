// Whether letter sequences (G then C) are on. Kept per device; off by default.
export const SEQUENCES_KEY = 'skey-shortcut-sequences'

export function readSequencesEnabled(storage = () => window.localStorage) {
  try {
    return storage().getItem(SEQUENCES_KEY) === 'on'
  } catch {
    return false
  }
}

export function saveSequencesEnabled(enabled, storage = () => window.localStorage) {
  try {
    storage().setItem(SEQUENCES_KEY, enabled ? 'on' : 'off')
  } catch {}
  return Boolean(enabled)
}
