// How long the app waits, idle, before it locks itself. Kept per device;
// never off.
export const AUTO_LOCK_KEY = 'skey-auto-lock-minutes'
export const AUTO_LOCK_RANGE = {min: 1, max: 15, fallback: 5}

export function clampMinutes(value) {
  const minutes = Math.round(Number(value))
  if (value === null || value === '' || !Number.isFinite(minutes)) return AUTO_LOCK_RANGE.fallback
  return Math.min(AUTO_LOCK_RANGE.max, Math.max(AUTO_LOCK_RANGE.min, minutes))
}

export function readAutoLockMinutes(storage = () => window.localStorage) {
  try {
    return clampMinutes(storage().getItem(AUTO_LOCK_KEY))
  } catch {
    return AUTO_LOCK_RANGE.fallback
  }
}

export function saveAutoLockMinutes(value, storage = () => window.localStorage) {
  const minutes = clampMinutes(value)
  try {
    storage().setItem(AUTO_LOCK_KEY, String(minutes))
  } catch {}
  return minutes
}
