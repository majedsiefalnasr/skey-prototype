import test from 'node:test'
import assert from 'node:assert/strict'
import {saveWaveEligible} from '../concepts/app/core/save-wave.js'

test('only a confirmed save that changed something may start the wave', () => {
  assert.equal(saveWaveEligible({saved: true, hasErrors: false, changed: true, pending: false}), true)
  assert.equal(saveWaveEligible({saved: false, hasErrors: false, changed: true, pending: false}), false, 'failed')
  assert.equal(saveWaveEligible({saved: true, hasErrors: true, changed: true, pending: false}), false, 'errors')
  assert.equal(saveWaveEligible({saved: true, hasErrors: false, changed: false, pending: false}), false, 'unchanged')
  assert.equal(saveWaveEligible({saved: true, hasErrors: false, changed: true, pending: true}), false, 'pending')
  assert.equal(saveWaveEligible({}), false, 'nothing known')
})
