import test from 'node:test'
import assert from 'node:assert/strict'

import {tourStepsFor} from '../concepts/app/components/spotlight/tour.js'

const ids = context => tourStepsFor('pos', context).map(step => step.id)
const step = (context, id) => tourStepsFor('pos', context).find(entry => entry.id === id)

test('point chooser teaches search, resume and close for an open shift', () => {
  const context = {screen: 'points', hasShift: true}
  assert.deepEqual(ids(context), ['search', 'resume', 'close'])
  assert.match(step(context, 'close').body, /Nothing closes until you confirm/)
})

test('point chooser without a shift teaches starting one', () => {
  assert.deepEqual(ids({screen: 'points', hasShift: false}), ['search', 'start'])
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
  assert.equal(confirm.target, '#pos-pay-take')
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
  assert.equal(step({screen: 'payment', refunding: true}, 'confirm').headline, 'Confirm the refund')
  assert.equal(step({screen: 'payment'}, 'confirm').headline, 'Confirm the payment')
})

test('a cancelled order does not claim the payment is complete', () => {
  assert.doesNotMatch(step({screen: 'done', canceled: true}, 'next-order').body, /payment is complete/)
  assert.match(step({screen: 'done'}, 'next-order').body, /payment is complete/)
})

test('tables fall back to any table when none is free', () => {
  assert.deepEqual(step({screen: 'tables'}, 'free-table').targets, ['.pos-view .pos-table.free', '.pos-view .pos-table'])
})

test('a dialog on the POS screen offers no steps over the controls behind it', () => {
  assert.deepEqual(ids({screen: 'dialog'}), [])
})
