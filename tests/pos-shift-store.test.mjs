import test from 'node:test';
import assert from 'node:assert/strict';
import {
  activeShift,
  approveClearance,
  closeShift,
  confirmCount,
  correctCount,
  expectedCash,
  lastCount,
  openShift,
  openShiftOf,
  pointReadiness,
  recordCash,
  nonCashMethods,
  standingCount,
  standingDifference,
  standingExpected,
  syncShifts,
} from '../concepts/app/pages/pos/shift-store.js';
import {getPendingOrders, receiveTransfers, transferOrders} from '../concepts/app/pages/pos/orders-store.js';
import {typeAmount} from '../concepts/app/pages/pos/order-math.js';
import {POS_POINTS} from '../concepts/app/prototype/fixtures/pos.js';

globalThis.document ??= {dispatchEvent: () => true};

const point = id => POS_POINTS.find(entry => entry.id === id);
// Each test point has its own cashier: a cashier holds one open shift.
const open = (pointId, counted, options = {}) => openShift({pointId, cashier: `Cashier at ${pointId}`, counted, previous: 1000, ...options});

test('an opening count that differs from the last closing one needs a note', () => {
  assert.equal(open('opening', 900), null);
  assert.equal(open('opening', 900, {note: '   '}), null);
  assert.deepEqual(open('opening', 900, {note: 'Float taken to the safe'}).opening, {counted: 900, previous: 1000, difference: -100, note: 'Float taken to the safe'});
  assert.equal(open('opening', 1000), null, 'one open shift per point');
});

test('a cashier holds one open shift, and a shift being closed still counts', () => {
  const cashier = 'One Shift';
  assert.ok(open('first-till', 1000, {cashier}));
  assert.equal(open('second-till', 1000, {cashier}), null);
  assert.equal(openShiftOf(cashier).pointId, 'first-till');
  confirmCount('first-till', {counted: 1000});
  assert.equal(open('second-till', 1000, {cashier}), null);
  closeShift('first-till');
  assert.equal(openShiftOf(cashier), undefined);
  assert.ok(open('second-till', 1000, {cashier}));
});

test('the expected cash is the opening count with the cash taken and given back', () => {
  open('math', 1000);
  recordCash('math', {received: 250.5, refunded: 40.25});
  const shift = confirmCount('math', {counted: 1200});
  assert.deepEqual([shift.closing.expected, shift.closing.difference], [1210.25, -10.25]);
});

test('a confirmed count is locked and a difference needs a reason', () => {
  open('blind', 1000);
  confirmCount('blind', {counted: 990});
  assert.equal(confirmCount('blind', {counted: 1000}), null);
  assert.equal(recordCash('blind', {received: 10}), false);
  assert.equal(closeShift('blind'), null);
  const closed = closeShift('blind', {note: 'Wrong change'});
  assert.equal(closed.closing.counted, 990);
  assert.equal(activeShift('blind'), undefined);
  assert.equal(lastCount('blind', 0), 990);
});

test('a new shift can open while earlier ones wait for clearance', () => {
  open('queue', 1000);
  confirmCount('queue', {counted: 1000});
  const first = closeShift('queue');
  const second = open('queue', 1000, {previous: lastCount('queue', 0)});
  assert.ok(second);
  assert.equal(first.clearance, null);
});

test('a corrected closing or opening count keeps the cashier’s own and moves the difference', () => {
  open('correct', 1000);
  recordCash('correct', {received: 100});
  confirmCount('correct', {counted: 1050});
  const shift = closeShift('correct', {note: 'Short'});
  assert.equal(correctCount(shift.id, {counted: 1100, reason: '', by: 'Hala Farouk'}), null);
  assert.equal(correctCount(shift.id, {counted: 1050, reason: 'Same', by: 'Hala Farouk'}), null);
  correctCount(shift.id, {counted: 1090, reason: 'Recounted', by: 'Hala Farouk'});
  correctCount(shift.id, {count: 'opening', counted: 990, reason: 'Float was short', by: 'Hala Farouk'});
  assert.deepEqual([standingCount(shift, 'opening'), standingCount(shift), standingExpected(shift), standingDifference(shift)], [990, 1090, 1090, 0]);
  assert.deepEqual([shift.opening.counted, shift.closing.counted, shift.closing.expected], [1000, 1050, 1100]);
  assert.equal(lastCount('correct', 0), 1090);
});

test('a cleared shift cannot be corrected or cleared again', () => {
  open('cleared', 1000);
  confirmCount('cleared', {counted: 1000});
  const shift = closeShift('cleared');
  assert.ok(approveClearance(shift.id, {by: 'Hala Farouk'}));
  assert.equal(approveClearance(shift.id, {by: 'Hala Farouk'}), null);
  assert.equal(correctCount(shift.id, {counted: 900, reason: 'Late', by: 'Hala Farouk'}), null);
});

test('a shift records what it took by card, e-wallet and credit receipt, net of refunds', () => {
  open('methods', 1000);
  recordCash('methods', {received: 100, methods: {card: 300, credit: 50}});
  recordCash('methods', {methods: {card: -80, wallet: 120}});
  assert.deepEqual(activeShift('methods').methods, {card: 220, wallet: 120, credit: 50});
  assert.equal(expectedCash(activeShift('methods')), 1100);
});

test('clearing asks what was received for each method taken, and a note on any difference', () => {
  open('non-cash', 1000);
  recordCash('non-cash', {methods: {card: 500, wallet: 200}});
  confirmCount('non-cash', {counted: 1000});
  const shift = closeShift('non-cash');
  assert.deepEqual(nonCashMethods(shift), ['card', 'wallet']);
  assert.equal(approveClearance(shift.id, {by: 'Hala Farouk'}), null, 'nothing received');
  assert.equal(approveClearance(shift.id, {by: 'Hala Farouk', received: {card: {received: 500}}}), null, 'wallet missing');
  assert.equal(approveClearance(shift.id, {by: 'Hala Farouk', received: {card: {received: 500}, wallet: {received: 180, note: '  '}}}), null, 'difference without a note');
  assert.equal(shift.clearance, null);
  const cleared = approveClearance(shift.id, {by: 'Hala Farouk', received: {card: {received: 500}, wallet: {received: 180, note: ' Provider fee '}}});
  assert.deepEqual(cleared.clearance.byMethod, {
    card: {expected: 500, received: 500, difference: 0, note: ''},
    wallet: {expected: 200, received: 180, difference: -20, note: 'Provider fee'},
  });
});

test('a shift that took nothing by those methods clears with no amounts', () => {
  open('cash-only', 1000);
  confirmCount('cash-only', {counted: 1000});
  const shift = closeShift('cash-only');
  assert.deepEqual(nonCashMethods(shift), []);
  assert.deepEqual(approveClearance(shift.id, {by: 'Hala Farouk'}).clearance.byMethod, {});
});

test('a shift closed offline is provisional until it syncs', () => {
  open('offline', 1000);
  confirmCount('offline', {counted: 1000, offline: true});
  const shift = closeShift('offline');
  assert.equal(approveClearance(shift.id, {by: 'Hala Farouk'}), null);
  assert.equal(correctCount(shift.id, {counted: 900, reason: 'Recount', by: 'Hala Farouk'}), null);
  assert.equal(syncShifts(), 1);
  assert.ok(approveClearance(shift.id, {by: 'Hala Farouk'}));
});

test('unpaid orders move to the next shift with who handed them over', () => {
  const numbers = getPendingOrders('main-hall').map(order => order.number);
  assert.deepEqual(numbers.sort(), [1041, 1042, 1043]);
  transferOrders(numbers, {by: 'Sara Adel', time: 1});
  const received = receiveTransfers('main-hall');
  assert.equal(received.length, 3);
  assert.deepEqual(received[0].transfers, [{by: 'Sara Adel', time: 1, received: true}]);
  assert.deepEqual(receiveTransfers('main-hall'), []);
});

test('a missing setup blocks opening or only its own payment method', () => {
  assert.equal(pointReadiness(point('delivery-desk')).canOpen, false);
  assert.equal(pointReadiness(point('drive-thru')).canOpen, false);
  const terrace = pointReadiness(point('terrace'));
  assert.equal(terrace.canOpen, true);
  assert.deepEqual(Object.keys(terrace.blockedMethods), ['wallet']);
});

test('typed amounts keep two decimals', () => {
  assert.equal(['1', '2', '.', '5', '0', '9'].reduce(typeAmount, ''), '12.50');
  assert.equal(typeAmount('0', '7'), '7');
  assert.equal(typeAmount('', '.'), '0.');
  assert.equal(typeAmount('12', 'back'), '1');
});
