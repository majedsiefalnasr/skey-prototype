import test from 'node:test';
import assert from 'node:assert/strict';
import {closeShift, confirmCount, expectedCash, moveCash, openShift} from '../concepts/app/pages/pos/shift-store.js';
import {
  cleanCreditCode,
  deferRefund,
  getCreditReceipt,
  getDeferredRefunds,
  issueCreditReceipt,
  payDeferredRefund,
  restoreCreditReceipt,
  spendCreditReceipt,
} from '../concepts/app/pages/pos/refunds-store.js';
import {addCustomer, findByMobile, mobileDigits, syncCustomers, validMobile} from '../concepts/app/pages/pos/customer-store.js';
import {creditRestore} from '../concepts/app/pages/pos/order-math.js';

// Each test point has its own cashier: a cashier holds one open shift.
const open = pointId => openShift({pointId, cashier: `Cashier at ${pointId}`, counted: 1000, previous: 1000});

test('cash in and out moves what the drawer should hold, even below zero', () => {
  const shift = open('moves');
  assert.ok(moveCash('moves', {type: 'in', amount: 200, reason: 'change', by: 'A'}));
  assert.ok(moveCash('moves', {type: 'out', amount: 1500, reason: 'safe', by: 'A'}), 'a refusal would reveal the drawer');
  assert.equal(expectedCash(shift), -300);
  assert.equal(shift.movements.length, 2);
});

test('cash in and out needs an amount, a reason, and a note for "other"', () => {
  open('rules');
  assert.equal(moveCash('rules', {type: 'in', amount: 0, reason: 'change', by: 'A'}), null);
  assert.equal(moveCash('rules', {type: 'out', amount: 10, reason: '', by: 'A'}), null);
  assert.equal(moveCash('rules', {type: 'out', amount: 10, reason: 'other', note: '  ', by: 'A'}), null);
  assert.equal(moveCash('rules', {type: 'lend', amount: 10, reason: 'safe', by: 'A'}), null);
  assert.ok(moveCash('rules', {type: 'out', amount: 10, reason: 'other', note: 'Taxi', by: 'A'}));
  confirmCount('rules', {counted: 990});
  assert.equal(moveCash('rules', {type: 'in', amount: 10, reason: 'change', by: 'A'}), null, 'the count is locked');
});

test('a deferred refund is paid once, online, from an open shift', () => {
  const entry = {number: 9001, original: 9000, customer: 'Walk-in', pointId: 'pay', amount: 75, reason: 'no-cash', by: 'A'};
  assert.ok(deferRefund(entry));
  assert.equal(deferRefund(entry), null, 'one deferred refund per return');
  const cashier = 'Cashier at pay';
  assert.equal(payDeferredRefund(9001, {cashier}), null, 'no open shift');
  const shift = open('pay');
  assert.equal(payDeferredRefund(9001, {cashier, offline: true}), null);
  assert.ok(payDeferredRefund(9001, {cashier}));
  assert.equal(payDeferredRefund(9001, {cashier}), null, 'already paid');
  assert.equal(expectedCash(shift), 925);
  assert.deepEqual(shift.deferredPaid.map(paid => [paid.number, paid.amount]), [[9001, 75]]);
});

test('a shift being closed pays no deferred refund', () => {
  deferRefund({number: 9002, original: 9000, customer: 'Walk-in', pointId: 'closing', amount: 20, reason: 'no-cash', by: 'A'});
  open('closing');
  confirmCount('closing', {counted: 1000});
  assert.equal(payDeferredRefund(9002, {cashier: 'Cashier at closing'}), null);
  closeShift('closing');
  assert.equal(getDeferredRefunds().find(entry => entry.number === 9002).paid, null);
});

test('a credit receipt is spent in parts and takes money back up to what it was issued for', () => {
  const {code} = issueCreditReceipt({amount: 100, number: 9003});
  assert.equal(spendCreditReceipt(code, 100.01), false);
  assert.equal(spendCreditReceipt(code, 0), false);
  assert.equal(spendCreditReceipt(code, 60), true);
  assert.equal(getCreditReceipt(code).balance, 40);
  assert.equal(restoreCreditReceipt(code, 500), true);
  assert.equal(getCreditReceipt(code).balance, 100);
  assert.notEqual(issueCreditReceipt({amount: 5, number: 9004}).code, code);
});

test('a receipt code keeps Latin digits only, at its length', () => {
  assert.equal(cleanCreditCode(' ٢٩٠٠-0000 00019999'), '290000000001');
});

test('a refund goes back on the receipts that paid, up to what each still holds against the order', () => {
  const payments = [{method: 'credit', code: 'A', amount: 100}, {method: 'cash', amount: 50}, {method: 'credit', code: 'B', amount: 40}];
  assert.deepEqual(creditRestore(120, payments), [{method: 'credit', code: 'A', amount: 100}, {method: 'credit', code: 'B', amount: 20}]);
  assert.deepEqual(creditRestore(60, payments, [{method: 'credit', code: 'A', amount: 80}]), [{method: 'credit', code: 'A', amount: 20}, {method: 'credit', code: 'B', amount: 40}]);
  assert.deepEqual(creditRestore(10, [{method: 'cash', amount: 10}]), []);
});

test('a customer needs a name and a mobile number, and the same number is found in other spellings', () => {
  assert.equal(addCustomer({name: ' ', mobile: '01001234567'}), null);
  assert.equal(addCustomer({name: 'Test', mobile: '12ab5678'}), null);
  assert.equal(validMobile('1234567'), false);
  assert.equal(mobileDigits('+20 (100) 123-4567'), '201001234567');
  const added = addCustomer({name: ' Test ', mobile: '٠١٠٠ ١٢٣ ٤٥٦٧', offline: true});
  assert.deepEqual([added.name, added.mobile, added.pendingSync], ['Test', '01001234567', true]);
  assert.equal(findByMobile('+20 100 123 4567').id, added.id);
  assert.equal(syncCustomers(), 1);
  assert.equal(syncCustomers(), 0);
});
