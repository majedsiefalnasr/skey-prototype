import test from 'node:test';
import assert from 'node:assert/strict';
import {lineShares} from '../concepts/app/pages/pos/order-math.js';
import {cancelOrder, getOrderByNumber, getOrders} from '../concepts/app/pages/pos/orders-store.js';
import {POS_CURRENT_CASHIER} from '../concepts/app/prototype/fixtures/pos.js';

globalThis.document ??= {dispatchEvent: () => true};

test('every paid sample sale totals what was paid, under its business VAT rule', () => {
  const paid = getOrders().filter(order => order.sale);
  assert.ok(paid.length);
  for (const order of paid) {
    const received = order.sale.payments.reduce((sum, payment) => sum + payment.amount, 0);
    assert.equal(order.sale.totals.total, received, `order ${order.number}`);
  }
});

test('a retail shelf price is refunded without VAT added again', () => {
  const order = getOrderByNumber(1031);
  assert.equal(order.sale.totals.vat, 141.23);
  assert.deepEqual(lineShares(order.lines, order.sale.totals), [650, 500]);
});

test('sample sales and cancellations name the current cashier', () => {
  assert.equal(getOrderByNumber(1031).sale.by, POS_CURRENT_CASHIER);
  assert.equal(getOrderByNumber(1040).canceled.by, POS_CURRENT_CASHIER);
});

test('a cancellation records who cancelled, why and the note', () => {
  cancelOrder(1042, 'other', 'Left early', 'Sara Adel');
  const {status, canceled} = getOrderByNumber(1042);
  assert.equal(status, 'canceled');
  assert.deepEqual({by: canceled.by, reason: canceled.reason, note: canceled.note}, {by: 'Sara Adel', reason: 'other', note: 'Left early'});
});
