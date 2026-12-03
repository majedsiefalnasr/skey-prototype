import test from 'node:test'
import assert from 'node:assert/strict'
import {clampMinutes, readAutoLockMinutes, saveAutoLockMinutes} from '../concepts/app/core/auto-lock.js'

test('auto-lock: idle minutes stay between 1 and 15, and are never off', () => {
  assert.equal(clampMinutes(0), 1)
  assert.equal(clampMinutes(40), 15)
  assert.equal(clampMinutes('7'), 7)
  for (const value of [null, '', 'soon', undefined]) assert.equal(clampMinutes(value), 5)
})

test('auto-lock: the choice is kept, and broken storage gives the default', () => {
  const values = new Map()
  const storage = () => ({getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value)})
  assert.equal(readAutoLockMinutes(storage), 5)
  assert.equal(saveAutoLockMinutes(99, storage), 15)
  assert.equal(readAutoLockMinutes(storage), 15)
  const broken = () => { throw new Error('blocked') }
  assert.equal(readAutoLockMinutes(broken), 5)
  assert.doesNotThrow(() => saveAutoLockMinutes(3, broken))
})
