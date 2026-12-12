import {test} from 'node:test'
import assert from 'node:assert/strict'
import {changedStateKeys} from '../concepts/app/core/state-fade.js'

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
