import {test} from 'node:test'
import assert from 'node:assert/strict'
import {changedStateKeys, createMessageFade} from '../concepts/app/core/state-fade.js'

const keyOf = r => r.id
const stateOf = r => r.status
const records = list => list.map(([id, status]) => ({id, status}))

test('first render reports no changes', () => {
  const {changed, next} = changedStateKeys(undefined, records([['A', 'draft'], ['B', 'paid']]), keyOf, stateOf)
  assert.deepEqual(changed, [])
  assert.equal(next.get('A'), 'draft')
})

test('unchanged redraw reports no changes', () => {
  const first = changedStateKeys(undefined, records([['A', 'draft']]), keyOf, stateOf)
  const again = changedStateKeys(first.next, records([['A', 'draft']]), keyOf, stateOf)
  assert.deepEqual(again.changed, [])
})

test('timer refresh with the same state reports no changes', () => {
  const first = changedStateKeys(undefined, records([['A', 'out']]), keyOf, stateOf)
  const tick = changedStateKeys(first.next, records([['A', 'out']]), keyOf, stateOf)
  assert.deepEqual(tick.changed, [])
})

test('a genuine change to one record reports only that record', () => {
  const first = changedStateKeys(undefined, records([['A', 'draft'], ['B', 'paid']]), keyOf, stateOf)
  const moved = changedStateKeys(first.next, records([['A', 'paid'], ['B', 'paid']]), keyOf, stateOf)
  assert.deepEqual(moved.changed, ['A'])
})

test('a record that disappears and returns with the same state does not fade', () => {
  const first = changedStateKeys(undefined, records([['A', 'paid']]), keyOf, stateOf)
  const gone = changedStateKeys(first.next, records([]), keyOf, stateOf)
  const back = changedStateKeys(gone.next, records([['A', 'paid']]), keyOf, stateOf)
  assert.deepEqual(back.changed, [])
})

test('a record that is new in a later render does not fade', () => {
  const first = changedStateKeys(undefined, records([['A', 'paid']]), keyOf, stateOf)
  const added = changedStateKeys(first.next, records([['A', 'paid'], ['B', 'draft']]), keyOf, stateOf)
  assert.deepEqual(added.changed, [])
})

test('a field message fades in the first time it shows; a redraw of the same message stays still', () => {
  const calls = []
  const node = name => ({animate: (frames, options) => calls.push({name, frames, duration: options.duration})})
  let reduced = false
  const fade = createMessageFade(() => reduced)
  fade('pin', node('a'), 'Wrong PIN.')
  fade('pin', node('b'), 'Wrong PIN.')
  assert.deepEqual(calls.map(call => call.name), ['a'])
  assert.deepEqual(calls[0].frames, [{opacity: 0}, {opacity: 1}])
  assert.equal(calls[0].duration, 150)
  fade('pin', node('c'), 'PIN must be 4–6 digits.')
  fade('pin', node('d'), '')
  reduced = true
  fade('pin', node('e'), 'PIN must be 4–6 digits.')
  assert.deepEqual(calls.map(call => [call.name, call.duration]), [['a', 150], ['c', 150], ['e', 100]])
})
