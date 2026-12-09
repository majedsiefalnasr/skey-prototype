import test from 'node:test'
import assert from 'node:assert/strict'
import {RESERVED_WINDOW_MIN, bookingPhase, minutesUntil} from '../concepts/app/pages/pos/table-state.js'

const at = (hours, minutes) => new Date(2026, 11, 5, hours, minutes)

test('table state: minutes until a booking, across midnight', () => {
  assert.equal(minutesUntil('20:30', at(19, 50)), 40)
  assert.equal(minutesUntil('19:30', at(19, 50)), -20)
  assert.equal(minutesUntil('00:20', at(23, 50)), 30)
  assert.equal(minutesUntil('23:50', at(0, 20)), -30)
})

test('table state: a booking reserves its table from 45 minutes before', () => {
  assert.equal(RESERVED_WINDOW_MIN, 45)
  assert.equal(bookingPhase('21:00', at(19, 50)), 'later')
  assert.equal(bookingPhase('20:36', at(19, 50)), 'later')
  assert.equal(bookingPhase('20:35', at(19, 50)), 'soon')
  assert.equal(bookingPhase('19:50', at(19, 50)), 'soon')
  assert.equal(bookingPhase('19:49', at(19, 50)), 'late')
})
