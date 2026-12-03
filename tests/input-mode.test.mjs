import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createInputMode, resolveInputMode} from '../concepts/app/core/input-mode.js'

test('automatic follows the primary pointer', () => {
  assert.equal(resolveInputMode({preference: 'auto', coarse: true, narrow: false}), 'touch')
  assert.equal(resolveInputMode({preference: 'auto', coarse: false, narrow: false}), 'pointer')
})

test('a choice overrides the device, except on a phone', () => {
  assert.equal(resolveInputMode({preference: 'pointer', coarse: true, narrow: false}), 'pointer')
  assert.equal(resolveInputMode({preference: 'touch', coarse: false, narrow: false}), 'touch')
  assert.equal(resolveInputMode({preference: 'pointer', coarse: true, narrow: true}), 'touch')
})

test('a narrow window with a mouse is not a phone', () => {
  assert.equal(resolveInputMode({preference: 'auto', coarse: false, narrow: true}), 'pointer')
})

function device({coarse = false, narrow = false, saved} = {}) {
  const store = new Map(saved ? [['skey-input-mode', saved]] : [])
  const root = {dataset: {}}
  const inputMode = createInputMode({
    root,
    media: query => ({matches: query === '(pointer: coarse)' ? coarse : narrow, addEventListener() {}}),
    storage: () => ({getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, value)}),
  })
  return {inputMode, root, store}
}

test('the choice is kept on the device and marked on the page', () => {
  const {inputMode, root, store} = device()
  assert.equal(root.dataset.input, 'pointer')
  inputMode.setPreference('touch')
  assert.equal(root.dataset.input, 'touch')
  assert.equal(inputMode.automatic, 'pointer')
  assert.equal(store.get('skey-input-mode'), 'touch')
  assert.equal(device({saved: 'touch'}).root.dataset.input, 'touch')
  assert.equal(device({saved: 'nonsense'}).inputMode.preference, 'auto')
})

test('listeners learn when the mode changes', () => {
  const {inputMode} = device()
  const seen = []
  inputMode.subscribe(event => seen.push(event))
  inputMode.setPreference('pointer')
  inputMode.simulate('touch')
  inputMode.setPreference('auto')
  assert.deepEqual(seen, [
    {mode: 'pointer', changed: false},
    {mode: 'pointer', changed: false},
    {mode: 'touch', changed: true},
  ])
})
