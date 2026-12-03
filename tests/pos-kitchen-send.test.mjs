import test from 'node:test';
import assert from 'node:assert/strict';
import {getOrderByNumber, lineKey, recordVoid, sendToKitchen, setLineKitchenStatus, unsentUnits} from '../concepts/app/pages/pos/orders-store.js';

globalThis.document ??= {dispatchEvent: () => true};

test('sample dine-in orders are already with the kitchen, a held takeaway order is not', () => {
  assert.equal(unsentUnits(getOrderByNumber(1041)), 0);
  assert.equal(unsentUnits(getOrderByNumber(1042)), 0);
  assert.equal(unsentUnits(getOrderByNumber(1043)), 2);
});

test('sending takes only what is new, and cooks again a ready line that gained units', () => {
  const order = getOrderByNumber(1042);
  const [first] = order.lines;
  setLineKitchenStatus(1042, lineKey(first), 'ready');
  first.qty += 2;
  assert.equal(unsentUnits(order), 2);
  assert.equal(sendToKitchen(1042), 2);
  assert.equal(first.sent, 3);
  assert.equal(first.kitchenStatus, 'pending');
  assert.equal(sendToKitchen(1042), 0, 'a second send has nothing new');
});

test('a line that is being prepared keeps its status when more is sent', () => {
  const order = getOrderByNumber(1042);
  const second = order.lines[1];
  setLineKitchenStatus(1042, lineKey(second), 'preparing');
  second.qty += 1;
  assert.equal(sendToKitchen(1042), 1);
  assert.equal(second.kitchenStatus, 'preparing');
});

test('a cancelled sent item is kept with what, why and who', () => {
  assert.ok(recordVoid(1041, {itemId: 'kofta', qty: 1, reason: 'other', note: 'Out of rice', by: 'Sara Adel', time: 1}));
  assert.deepEqual(getOrderByNumber(1041).voids.map(({itemId, qty, reason, note, by}) => ({itemId, qty, reason, note, by})), [
    {itemId: 'kofta', qty: 1, reason: 'other', note: 'Out of rice', by: 'Sara Adel'},
  ]);
  assert.equal(recordVoid(9999, {}), false);
});
