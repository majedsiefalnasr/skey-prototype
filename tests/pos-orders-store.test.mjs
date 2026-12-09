import test from 'node:test';
import assert from 'node:assert/strict';
import {lineShares} from '../concepts/app/pages/pos/order-math.js';
import {assignDriver, cancelOrder, deliveryStage, getDeliveryOrders, getOrderByNumber, getOrders, leftKitchen, lineKey, markDelivered, markNotDelivered, sendAgain, sendOut, serveLine, setLineKitchenStatus} from '../concepts/app/pages/pos/orders-store.js';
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

test('a ready item can be served once, and serving does not change its kitchen status', () => {
  const order = getOrderByNumber(1041);
  const key = lineKey(order.lines[0]);
  assert.equal(serveLine(1041, key), false, 'an item that is not ready cannot be served');
  setLineKitchenStatus(1041, key, 'ready');
  assert.ok(order.lines[0].readyAt);
  assert.equal(serveLine(1041, key), true);
  assert.equal(order.lines[0].kitchenStatus, 'ready');
  assert.equal(serveLine(1041, key), false, 'already served');
});

test('an item cooked again, or a ready item sent with more units, is not served any more', () => {
  const order = getOrderByNumber(1041);
  const key = lineKey(order.lines[0]);
  setLineKitchenStatus(1041, key, 'pending');
  assert.equal(order.lines[0].served, undefined);
  assert.equal(order.lines[0].readyAt, undefined);
});

test('a delivery order is Preparing until every item is ready, then Ready', () => {
  assert.equal(deliveryStage(getOrderByNumber(1051)), 'preparing');
  assert.equal(deliveryStage(getOrderByNumber(1053)), 'ready');
  assert.ok(getDeliveryOrders().every(order => order.type === 'delivery'));
});

test('only a ready delivery order with a driver goes out', () => {
  assert.equal(sendOut(1051), false, 'still preparing');
  assert.equal(assignDriver(1051, 'hassan'), true);
  assert.equal(sendOut(1051), false, 'a driver does not make it ready');
  assert.equal(sendOut(1053), false, 'ready, but no driver yet');
  assignDriver(1053, 'youssef');
  assert.equal(sendOut(1053), true);
  assert.equal(deliveryStage(getOrderByNumber(1053)), 'out');
  assert.ok(leftKitchen(getOrderByNumber(1053)));
  assert.equal(assignDriver(1053, 'hassan'), false, 'the driver cannot change once it is out');
});

test('an order out is delivered, or not delivered and sent again', () => {
  assert.equal(markDelivered(1054), false, 'ready, not out');
  assert.equal(markDelivered(1055), true);
  assert.equal(deliveryStage(getOrderByNumber(1055)), 'delivered');
  assert.equal(markNotDelivered(1056, 'no-answer'), true);
  assert.equal(deliveryStage(getOrderByNumber(1056)), 'failed');
  assert.equal(sendAgain(1055), false, 'a delivered order cannot be sent again');
  assert.equal(sendAgain(1056), true);
  const again = getOrderByNumber(1056);
  assert.equal(deliveryStage(again), 'ready');
  assert.equal(again.delivery.driverId, '');
});
