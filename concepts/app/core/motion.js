// Whether the interface moves, on this device. `<html data-motion>` carries the
// answer, `full` or `reduced`, for CSS and script; script can also read `mode`.
// Expressive resolves to `full` and adds `data-motion-level="expressive"` until a
// runtime fallback (`watchAdvancedMotion`, see ADR 0003) removes it.
// The choice is kept on the device. It follows the device's reduced-motion
// setting unless the person chooses; a choice wins in both directions.
export const MOTION_KEY = 'skey-motion'
export const MOTION_PREFERENCES = ['auto', 'reduced', 'full', 'expressive']

const browserFrames = {
  get hidden() { return document.hidden },
  request: callback => window.requestAnimationFrame(callback),
  cancel: id => window.cancelAnimationFrame(id),
  onVisibility(callback) {
    document.addEventListener('visibilitychange', callback)
    return () => document.removeEventListener('visibilitychange', callback)
  },
}

export function createMotion({root = document.documentElement, media = query => window.matchMedia(query), storage = () => window.localStorage, frames = browserFrames} = {}) {
  const reduceQuery = media('(prefers-reduced-motion: reduce)')
  const listeners = new Set()
  let preference = 'auto'
  try {
    const saved = storage().getItem(MOTION_KEY)
    if (MOTION_PREFERENCES.includes(saved)) preference = saved
  } catch {}
  const automatic = () => (reduceQuery.matches ? 'reduced' : 'full')
  let applied = ''
  let fallback = false
  let stopWatching = () => {}
  function apply() {
    applied = preference === 'auto' ? automatic() : preference === 'expressive' ? 'full' : preference
    root.dataset.motion = applied
    if (preference === 'expressive' && !fallback) root.dataset.motionLevel = 'expressive'
    else delete root.dataset.motionLevel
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
    get fallback() {
      return fallback
    },
    /** Start only for an advanced effect; call the returned cleanup on end or interruption. */
    watchAdvancedMotion() {
      stopWatching()
      if (preference !== 'expressive' || fallback) return () => {}
      let previous, gaps = [], id, stopped = false
      const reset = () => { previous = undefined; gaps = [] }
      const unsubscribe = frames.onVisibility(reset)
      const stop = () => {
        if (stopped) return
        stopped = true
        frames.cancel(id)
        unsubscribe()
      }
      function tick(time) {
        if (stopped) return
        if (frames.hidden) reset()
        else {
          gaps = gaps.filter(gap => time - gap <= 1000)
          if (previous !== undefined && time - previous > 50) gaps.push(time)
          previous = time
          if (gaps.length >= 3) {
            stop()
            fallback = true
            apply()
            return
          }
        }
        id = frames.request(tick)
      }
      id = frames.request(tick)
      stopWatching = stop
      return stop
    },
    setPreference(value) {
      stopWatching()
      fallback = false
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
