import test from 'node:test';
import assert from 'node:assert/strict';
import {unitPrice, orderTotals, discountAmount, remainingAmount, takePayment} from '../concepts/app/pages/pos/order-math.js';
import {POS_ITEMS, POS_VAT_RATE} from '../concepts/app/prototype/fixtures/pos.js';

const kofta = POS_ITEMS.find(item => item.id === 'kofta');

test('unit price adds the size difference and every add-on', () => {
  assert.equal(unitPrice(kofta), 185);
  assert.equal(unitPrice(kofta, {size: 'large', addons: ['rice', 'tahini']}), 185 + 25 + 30 + 15);
});

test('VAT is added on top of the subtotal after the order discount', () => {
  const lines = [{unit: 100, qty: 2}, {unit: 50, qty: 1}];
  assert.deepEqual(orderTotals(lines, {vatRate: POS_VAT_RATE}), {subtotal: 250, discount: 0, vat: 35, total: 285, count: 3});
  const percent = orderTotals(lines, {vatRate: POS_VAT_RATE, discount: {type: 'percent', value: 10}});
  assert.equal(percent.discount, 25);
  assert.equal(percent.vat, 31.5);
  assert.equal(percent.total, 256.5);
});

test('a discount never exceeds the subtotal', () => {
  assert.equal(discountAmount(80, {type: 'amount', value: 120}), 80);
  assert.equal(discountAmount(80, {type: 'percent', value: 150}), 80);
  assert.equal(discountAmount(80, {type: 'amount', value: -5}), 0);
});

test('cash may exceed the remaining amount and returns change; card and e-wallet may not', () => {
  assert.deepEqual(takePayment(85.5, 'cash', 100), {ok: true, applied: 85.5, tendered: 100, change: 14.5});
  assert.deepEqual(takePayment(85.5, 'card', 100), {ok: false, reason: 'over'});
  assert.deepEqual(takePayment(85.5, 'wallet', 40), {ok: true, applied: 40, tendered: 40, change: 0});
  assert.deepEqual(takePayment(85.5, 'cash', 0), {ok: false, reason: 'empty'});
});

test('partial payments leave the rest to pay', () => {
  assert.equal(remainingAmount(285, [{method: 'card', amount: 200}]), 85);
  assert.equal(remainingAmount(285, [{method: 'card', amount: 200}, {method: 'cash', amount: 85}]), 0);
});
