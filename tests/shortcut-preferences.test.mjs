import test from 'node:test'
import assert from 'node:assert/strict'
import {readSequencesEnabled, saveSequencesEnabled} from '../concepts/app/core/shortcut-preferences.js'

const memory = () => {
  const values = new Map()
  return () => ({getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value)})
}

test('shortcut preferences: letter sequences are off until the user turns them on', () => {
  assert.equal(readSequencesEnabled(memory()), false)
})

test('shortcut preferences: the choice is kept on this device', () => {
  const storage = memory()
  saveSequencesEnabled(true, storage)
  assert.equal(readSequencesEnabled(storage), true)
  saveSequencesEnabled(false, storage)
  assert.equal(readSequencesEnabled(storage), false)
})

test('shortcut preferences: blocked storage reads as off and never throws', () => {
  const broken = () => { throw new Error('blocked') }
  assert.equal(readSequencesEnabled(broken), false)
  assert.doesNotThrow(() => saveSequencesEnabled(true, broken))
})

test('shortcut preferences: anything but the saved "on" value reads as off', () => {
  const storage = () => ({getItem: () => 'yes please', setItem() {}})
  assert.equal(readSequencesEnabled(storage), false)
})
