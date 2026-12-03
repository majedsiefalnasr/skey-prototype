import test from 'node:test';
import assert from 'node:assert/strict';
import {unitPrice, orderTotals, discountAmount, lineTotal, remainingAmount, takePayment, lineShares, refundAmount, refundSplit, exchangeTotals, cleanAmount, lineVat} from '../concepts/app/pages/pos/order-math.js';
import {POS_ITEMS, POS_POINTS, POS_PRICES_INCLUDE_VAT, POS_RETAIL_ITEMS, POS_SEED_ORDERS, POS_VAT_RATE, posVariants} from '../concepts/app/prototype/fixtures/pos.js';

const kofta = POS_ITEMS.find(item => item.id === 'kofta');

test('a typed amount keeps digits and two decimals, in either numeral set', () => {
  assert.equal(cleanAmount('1,250.5'), '1250.5');
  assert.equal(cleanAmount('١٢٫٧٥'), '12.75');
  assert.equal(cleanAmount('-8.129 EGP'), '8.12');
  assert.equal(cleanAmount('abc'), '');
});

test('the VAT of every line adds up to the VAT of the order', () => {
  const lines = [{unit: 33.33, qty: 1}, {unit: 33.33, qty: 1}, {unit: 10.01, qty: 3}];
  for (const vatIncluded of [true, false]) {
    const totals = orderTotals(lines, {vatRate: POS_VAT_RATE, vatIncluded, discount: {type: 'percent', value: 7}});
    const each = lineVat(lines, totals, POS_VAT_RATE);
    assert.equal(each.length, lines.length);
    assert.equal(Math.round(each.reduce((sum, vat) => sum + vat, 0) * 100) / 100, totals.vat);
  }
});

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

test('line shares spread the order discount and add up to the total', () => {
  const lines = [{unit: 100, qty: 1}, {unit: 100, qty: 1}, {unit: 100, qty: 1}];
  const totals = orderTotals(lines, {vatRate: POS_VAT_RATE, vatIncluded: true, discount: {type: 'amount', value: 100}});
  const shares = lineShares(lines, totals);
  assert.deepEqual(shares, [66.67, 66.67, 66.66]);
  assert.equal(shares.reduce((sum, share) => sum + share, 0), 200);
});

test('the refunds of every unit of a line add up to what the line cost', () => {
  const refunds = [refundAmount(100, 3, 0, 1), refundAmount(100, 3, 1, 1), refundAmount(100, 3, 2, 1)];
  assert.deepEqual(refunds, [33.33, 33.34, 33.33]);
  assert.equal(refundAmount(100, 3, 0, 3), 100);
  assert.equal(refundAmount(100, 3, 1, 2), 66.67);
});

test('a refund goes back to card first, then cash, up to what each paid', () => {
  const payments = [{method: 'card', amount: 700}, {method: 'cash', amount: 500}];
  assert.deepEqual(refundSplit(420, payments), [{method: 'card', amount: 420}]);
  assert.deepEqual(refundSplit(1000, payments), [{method: 'card', amount: 700}, {method: 'cash', amount: 300}]);
  assert.deepEqual(refundSplit(300, payments, [{method: 'card', amount: 700}]), [{method: 'cash', amount: 300}]);
  assert.deepEqual(refundSplit(0, payments), []);
});

test('an exchange takes the refund off the new items, VAT included', () => {
  const jeans = orderTotals([{unit: 890, qty: 1}], {vatRate: POS_VAT_RATE, vatIncluded: true});
  const pays = exchangeTotals(jeans, 650, POS_VAT_RATE);
  assert.equal(pays.returned, 650);
  assert.equal(pays.total, 240);
  assert.equal(pays.vat, 29.48);
  const refunds = exchangeTotals(orderTotals([], {vatRate: POS_VAT_RATE, vatIncluded: true}), 650, POS_VAT_RATE);
  assert.equal(refunds.total, -650);
  assert.equal(refunds.vat, -79.82);
});

test('every paid sample order was paid in full', () => {
  for (const seed of POS_SEED_ORDERS.filter(entry => entry.payments)) {
    const business = POS_POINTS.find(point => point.id === seed.pointId).business;
    const items = business === 'retail' ? POS_RETAIL_ITEMS : POS_ITEMS;
    const lines = seed.lines.map(line => ({unit: unitPrice(items.find(item => item.id === line.itemId), line), qty: line.qty}));
    const totals = orderTotals(lines, {vatRate: POS_VAT_RATE, vatIncluded: POS_PRICES_INCLUDE_VAT[business], discount: seed.discount});
    assert.equal(seed.payments.reduce((sum, payment) => sum + payment.amount, 0), totals.total, `order ${seed.number}`);
  }
});
