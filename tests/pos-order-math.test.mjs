import test from 'node:test';
import assert from 'node:assert/strict';
import {unitPrice, orderTotals, discountAmount, lineTotal, remainingAmount, takePayment} from '../concepts/app/pages/pos/order-math.js';
import {POS_ITEMS, POS_RETAIL_ITEMS, POS_VAT_RATE, posVariants} from '../concepts/app/prototype/fixtures/pos.js';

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

test('a line discount comes off that line before the order discount', () => {
  const line = {unit: 250, qty: 2, discount: {type: 'percent', value: 10}};
  assert.equal(lineTotal(line), 450);
  assert.equal(lineTotal({unit: 250, qty: 2, discount: {type: 'amount', value: 600}}), 0);
  assert.equal(lineTotal({unit: 250, qty: 2}), 500);
  const totals = orderTotals([line, {unit: 100, qty: 1}], {vatRate: POS_VAT_RATE, discount: {type: 'amount', value: 50}});
  assert.equal(totals.subtotal, 550);
  assert.equal(totals.discount, 50);
  assert.equal(totals.total, 570);
});

test('a shelf price that includes VAT keeps the total and shows the VAT inside it', () => {
  const totals = orderTotals([{unit: 650, qty: 1}, {unit: 250, qty: 2}], {vatRate: POS_VAT_RATE, vatIncluded: true});
  assert.equal(totals.subtotal, 1150);
  assert.equal(totals.total, 1150);
  assert.equal(totals.vat, 141.23);
});

test('every retail variant has its own barcode and a stock count', () => {
  const barcodes = POS_RETAIL_ITEMS.flatMap(item => posVariants(item).map(variant => variant.barcode));
  assert.equal(new Set(barcodes).size, barcodes.length);
  assert.ok(barcodes.every(code => /^\d{13}$/.test(code)));
  const oxford = posVariants(POS_RETAIL_ITEMS.find(item => item.id === 'oxford-shirt'));
  assert.deepEqual(oxford.find(variant => variant.barcode === '6221001001024'), {color: 'sky-blue', size: 'XL', stock: 1, barcode: '6221001001024'});
  assert.ok(oxford.every(variant => Number.isInteger(variant.stock)));
});
