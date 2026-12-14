import test from 'node:test';
import assert from 'node:assert/strict';
import {itemOf, optionLabels} from '../concepts/app/pages/pos/item-options.js';

// The fixture labels the POS screens show, as the app translates them.
const t = label => ({White: 'أبيض', Black: 'أسود', 'Denim blue': 'أزرق جينز', Regular: 'عادي', Large: 'كبير', Rice: 'أرز'})[label] ?? label;

test('a line reads its colour, size and add-ons as translated labels', () => {
  assert.deepEqual(optionLabels(t, itemOf('oxford-shirt'), {color: 'white', size: 'M', addons: []}), ['أبيض', 'M']);
  assert.deepEqual(optionLabels(t, itemOf('kofta'), {color: '', size: 'large', addons: ['rice']}), ['كبير', 'أرز']);
  assert.deepEqual(optionLabels(t, itemOf('slim-jeans'), {color: 'denim', size: '32'}), ['أزرق جينز', '32']);
});

test('an id with no matching option stays as it is', () => {
  assert.deepEqual(optionLabels(t, itemOf('leather-belt'), {color: 'purple', size: 'XXL', addons: ['mystery']}), ['purple', 'XXL', 'mystery']);
  assert.deepEqual(optionLabels(t, undefined, {color: 'white', size: 'M'}), ['white', 'M']);
});
