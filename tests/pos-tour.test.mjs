import test from 'node:test'
import assert from 'node:assert/strict'

import {tourStepsFor} from '../concepts/app/components/spotlight/tour.js'

const ids = context => tourStepsFor('pos', context).map(step => step.id)
const step = (context, id) => tourStepsFor('pos', context).find(entry => entry.id === id)

test('a return on the order screen explains review and settlement, not holding', () => {
  const context = {screen: 'order', hasShift: true, returning: true, refund: true}
  assert.deepEqual(ids(context), ['items', 'return', 'pay'])
  assert.match(step(context, 'return').body, /refund or amount due/)
  assert.doesNotMatch(step(context, 'pay').body, /Nothing is charged/)
  assert.match(step({...context, exchange: true}, 'return').body, /exchange items/)
})

test('a return with only returned lines is not an empty order', () => {
  const context = {screen: 'order', hasShift: true, returning: true, empty: false}
  assert.doesNotMatch(step(context, 'items').body, /Pay opens once the order has items/)
})

test('point chooser teaches search, resume and close for an open shift', () => {
  const context = {screen: 'points', hasShift: true}
  assert.deepEqual(ids(context), ['search', 'resume', 'close'])
  assert.match(step(context, 'close').body, /Nothing closes until you confirm/)
})

test('point chooser without a shift teaches starting one when a point is available', () => {
  assert.deepEqual(ids({screen: 'points', hasShift: false, startPointId: 'clothing-store'}), ['search', 'start'])
})

test('a confirmed count points at finishing the close, not at Close shift', () => {
  const context = {screen: 'points', hasShift: true, closing: true}
  assert.deepEqual(ids(context), ['search', 'resume'])
  assert.equal(step(context, 'resume').headline, 'Finish closing')
})

test('order guards the dine-in order that has no table', () => {
  assert.deepEqual(ids({screen: 'order'}), ['items', 'order', 'pay'])
  const guarded = {screen: 'order', needsTable: true}
  assert.deepEqual(ids(guarded), ['items', 'table', 'pay'])
  assert.match(step(guarded, 'table').body, /before payment/)
})

test('every POS screen has at most three steps that cannot press their target', () => {
  for (const screen of ['points', 'tables', 'order', 'orders', 'payment', 'done']) {
    for (const retail of [false, true]) {
      const steps = tourStepsFor('pos', {screen, retail, hasShift: true})
      assert.ok(steps.length >= 1 && steps.length <= 3, `${screen}: ${steps.length}`)
      assert.ok(steps.every(entry => entry.disableActiveInteraction), screen)
      assert.equal(steps.at(-1).primary, 'Done')
    }
  }
})

test('the confirmation step on payment is shown, never pressed', () => {
  const confirm = step({screen: 'payment'}, 'confirm')
  assert.match(confirm.target, /:not\(:disabled\)/)
  assert.equal(confirm.disableActiveInteraction, true)
})

test('an unknown POS screen has no tour', () => {
  assert.deepEqual(tourStepsFor('pos', {screen: 'nowhere'}), [])
})

test('an empty order says payment opens once it has items', () => {
  const context = {screen: 'order', empty: true}
  assert.match(step(context, 'items').body, /Pay opens once the order has items/)
})

test('a refund confirms the refund, not a payment', () => {
  assert.equal(step({screen: 'payment', refund: true}, 'confirm').headline, 'Confirm the refund')
  assert.equal(step({screen: 'payment'}, 'confirm').headline, 'Confirm the payment')
})

test('an even exchange does not claim money is refunded', () => {
  assert.equal(step({screen: 'payment', exchange: true}, 'confirm').headline, 'Confirm the exchange')
  assert.match(step({screen: 'done', exchange: true}, 'next-order').body, /exchange is complete/)
})

test('a refund confirmation only targets an enabled control', () => {
  assert.match(step({screen: 'payment', refund: true}, 'confirm').target, /:not\(:disabled\)/)
})

test('a cancelled order does not claim the payment is complete', () => {
  assert.doesNotMatch(step({screen: 'done', canceled: true}, 'next-order').body, /payment is complete/)
  assert.match(step({screen: 'done'}, 'next-order').body, /payment is complete/)
})

test('tables fall back to any table when none is free', () => {
  assert.deepEqual(step({screen: 'tables'}, 'free-table').targets, ['.pos-view .pos-table.free', '.pos-view .pos-table'])
})

test('no-shift start works in card and list view', () => {
  assert.deepEqual(step({screen: 'points', hasShift: false, startPointId: 'clothing-store'}, 'start').targets, [
    '#pos-list-canvas [data-list-row-key="clothing-store"] .lbtn.pri',
    '#pos-list-canvas [data-list-row-key="clothing-store"] [data-list-open-record]',
  ])
})

test('a completed refund does not say payment is complete', () => {
  assert.match(step({screen: 'done', refund: true}, 'next-order').body, /refund is complete/)
  assert.doesNotMatch(step({screen: 'done', refund: true}, 'next-order').body, /payment is complete/)
})

test('no-shift tours omit start when no point can open a shift', () => {
  assert.deepEqual(ids({screen: 'points', hasShift: false}), ['search'])
})

test('moving an order teaches a free destination and how to cancel', () => {
  assert.deepEqual(ids({screen: 'tables', moving: true}), ['move-table', 'cancel-move'])
})

test('a dialog on the POS screen offers no steps over the controls behind it', () => {
  assert.deepEqual(ids({screen: 'dialog'}), [])
})
