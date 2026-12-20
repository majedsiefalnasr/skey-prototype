import {test} from 'node:test'
import assert from 'node:assert/strict'
import {freshInvalidIds, confirmedSavedIds, recordTitle} from '../concepts/app/core/field-state.js'

test('only a newly invalid field is fresh; an unchanged redraw replays nothing', () => {
  assert.deepEqual(freshInvalidIds(['a'], ['a', 'b']), ['b'])
  assert.deepEqual(freshInvalidIds(['a'], ['a']), [])
  assert.deepEqual(freshInvalidIds(['a'], []), [])
})

test('a failed save never confirms the changed fields as saved', () => {
  assert.deepEqual(confirmedSavedIds({saved: true, hasErrors: true, changedIds: ['x']}), [])
  assert.deepEqual(confirmedSavedIds({saved: false, hasErrors: false, changedIds: ['x']}), [])
  assert.deepEqual(confirmedSavedIds({saved: true, hasErrors: false, changedIds: ['x']}), ['x'])
})

test('record title omits the separator when the name is empty', () => {
  assert.equal(recordTitle('200002', ''), '200002')
  assert.equal(recordTitle('200002', 'Acme'), '200002 · Acme')
})
