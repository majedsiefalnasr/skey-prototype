// Whether the interface moves, on this device. `<html data-motion>` carries the
// answer, `full` or `reduced`, for CSS and script; script can also read `mode`.
// The choice is kept on the device. It follows the device's reduced-motion
// setting unless the person chooses; a choice wins in both directions.
export const MOTION_KEY = 'skey-motion'
export const MOTION_PREFERENCES = ['auto', 'reduced', 'full']

export function createMotion({root = document.documentElement, media = query => window.matchMedia(query), storage = () => window.localStorage} = {}) {
  const reduceQuery = media('(prefers-reduced-motion: reduce)')
  const listeners = new Set()
  let preference = 'auto'
  try {
    const saved = storage().getItem(MOTION_KEY)
    if (MOTION_PREFERENCES.includes(saved)) preference = saved
  } catch {}
  const automatic = () => (reduceQuery.matches ? 'reduced' : 'full')
  let applied = ''
  function apply() {
    applied = preference === 'auto' ? automatic() : preference
    root.dataset.motion = applied
    for (const listener of listeners) listener({mode: applied})
  }
  reduceQuery.addEventListener('change', apply)
  apply()
  return {
    get mode() {
      return applied
    },
    get preference() {
      return preference
    },
    /** What Automatic gives on this device. */
    get automatic() {
      return automatic()
    },
    setPreference(value) {
      preference = MOTION_PREFERENCES.includes(value) ? value : 'auto'
      try {
        storage().setItem(MOTION_KEY, preference)
      } catch {}
      apply()
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
}
