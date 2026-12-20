import test from 'node:test'
import assert from 'node:assert/strict'
import {createCompletionWave} from '../concepts/app/core/completion-wave.js'

function fixture() {
  const listeners = new Set()
  const motion = {
    preference: 'expressive', fallback: false,
    watchAdvancedMotion() { watches++; return () => watches-- },
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn) },
  }
  let watches = 0, removed, active = 0, starts = 0, finish
  const target = {isConnected: true}
  const wave = createCompletionWave({motion, observeRemoval: (_, fn) => { removed = fn; return () => { removed = null } }})
  const play = event => wave.play(event, target, () => {
    starts++; active++
    const finished = new Promise(resolve => { finish = resolve })
    return {finished, cleanup: () => active--}
  })
  return {motion, wave, target, play, get starts() { return starts }, get active() { return active }, get watches() { return watches }, change() { for (const fn of listeners) fn() }, remove() { target.isConnected = false; removed() }, finish() { finish() }}
}

test('a distinct confirmed event replaces the active wave; a replay does not', async () => {
  const f = fixture(), first = {}, second = {}
  f.play(first)
  assert.equal(f.active, 1)
  f.play(first)
  assert.equal(f.starts, 1)
  f.play(second)
  assert.equal(f.starts, 2)
  assert.equal(f.active, 1)
  assert.equal(f.watches, 1)
  f.finish()
  await Promise.resolve()
  assert.equal(f.active, 0)
  assert.equal(f.watches, 0)
  f.play(first)
  assert.equal(f.starts, 2)
})

test('non-expressive events are consumed without an effect; downgrade and removal clean up', () => {
  const f = fixture(), event = {}
  for (const preference of ['full', 'reduced', 'auto']) {
    f.motion.preference = preference
    f.play({})
  }
  f.motion.preference = 'expressive'
  f.motion.fallback = true
  f.play(event)
  f.motion.fallback = false
  f.play(event)
  assert.equal(f.starts, 0)
  f.play({})
  f.motion.fallback = true
  f.change()
  assert.equal(f.active, 0)
  assert.equal(f.watches, 0)
  f.motion.fallback = false
  f.play({})
  f.remove()
  assert.equal(f.active, 0)
  assert.equal(f.watches, 0)
})
