// How a person works on this device, across the whole app: by touch or by
// mouse and keyboard. `<html data-input>` carries the answer, CSS reads it
// through the `touch:` variant and script through `mode`. The choice is kept
// on the device. It follows the primary pointer unless the person chooses,
// never single touch or mouse events, so targets do not move under the hand.
import {belowQuery} from './breakpoints.js'

export const INPUT_MODE_KEY = 'skey-input-mode'
export const INPUT_PREFERENCES = ['auto', 'touch', 'pointer']
export const SIMULATED_DEVICES = ['device', 'pointer', 'touch']

/** A phone is always touch; any other device can override what it reports.
 *  @param {{preference: string, coarse: boolean, narrow: boolean}} device
 *  @returns {'touch' | 'pointer'} */
export function resolveInputMode({preference, coarse, narrow}) {
  if (coarse && narrow) return 'touch'
  if (preference === 'touch' || preference === 'pointer') return preference
  return coarse ? 'touch' : 'pointer'
}

export function createInputMode({root = document.documentElement, media = query => window.matchMedia(query), storage = () => window.localStorage} = {}) {
  const coarseQuery = media('(pointer: coarse)')
  const narrowQuery = media(belowQuery('sm'))
  const listeners = new Set()
  let simulated = 'device'
  let preference = 'auto'
  try {
    const saved = storage().getItem(INPUT_MODE_KEY)
    if (INPUT_PREFERENCES.includes(saved)) preference = saved
  } catch {}
  const coarse = () => (simulated === 'device' ? coarseQuery.matches : simulated === 'touch')
  const resolve = choice => resolveInputMode({preference: choice, coarse: coarse(), narrow: narrowQuery.matches})
  let applied = ''
  function apply() {
    const next = resolve(preference)
    root.dataset.input = next
    const changed = applied && applied !== next
    applied = next
    for (const listener of listeners) listener({mode: next, changed: Boolean(changed)})
  }
  coarseQuery.addEventListener('change', apply)
  narrowQuery.addEventListener('change', apply)
  apply()
  return {
    get mode() {
      return applied
    },
    get touch() {
      return applied === 'touch'
    },
    get preference() {
      return preference
    },
    /** What Automatic gives on this device. */
    get automatic() {
      return resolve('auto')
    },
    /** A phone cannot leave touch. */
    get locked() {
      return coarse() && narrowQuery.matches
    },
    setPreference(value) {
      preference = INPUT_PREFERENCES.includes(value) ? value : 'auto'
      try {
        storage().setItem(INPUT_MODE_KEY, preference)
      } catch {}
      apply()
    },
    /** Prototype only: pretend to be on another device. */
    simulate(value) {
      simulated = SIMULATED_DEVICES.includes(value) ? value : 'device'
      apply()
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
}
