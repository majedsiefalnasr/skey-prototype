// Opt-in two-key letter sequences (G then C). One key waits for the second for
// 1 second; Esc or any other key forgets it. Never starts in a field, with a
// modifier or while composing text.
import {SEQUENCES, isGuarded} from './shortcuts.js'

export const SEQUENCE_TIMEOUT_MS = 1000

export function createSequences({enabled = () => false, now = () => Date.now(), sequences = SEQUENCES} = {}) {
  let first = null
  let startedAt = 0
  const startsOne = code => sequences.some(s => s.codes[0] === code)
  const begin = code => {
    first = code
    startedAt = now()
    return {pending: true}
  }
  return {
    reset() {
      first = null
      startedAt = 0
    },
    /** Returns {id} when a sequence completes, {pending: true} after its first key, else null. */
    handle(event, {target, modalOpen = false}) {
      const wasPending = first !== null && now() - startedAt <= SEQUENCE_TIMEOUT_MS
      const previous = wasPending ? first : null
      first = null
      if (!enabled()) return null
      const modified = event.metaKey || event.ctrlKey || event.altKey || event.shiftKey
      if (modified || modalOpen || event.code === 'Escape' || isGuarded(event, {target})) return null
      const done = previous && sequences.find(s => s.codes[0] === previous && s.codes[1] === event.code)
      if (done) return {id: done.id}
      return startsOne(event.code) ? begin(event.code) : null
    },
  }
}
