import test from 'node:test'
import assert from 'node:assert/strict'
import {treeMove} from '../concepts/app/core/tree-keys.js'

// Visible rows: an expanded root, a collapsed branch, an expanded branch,
// its leaf, and a leaf beside the branches. `expanded` is absent on a leaf.
const ROWS = [
  {level: 1, expanded: true},
  {level: 2, expanded: false},
  {level: 2, expanded: true},
  {level: 3},
  {level: 2},
]
const move = (index, key, options) => treeMove(ROWS, index, key, options)

test('tree keys: up and down move between visible rows without wrapping', () => {
  assert.deepEqual(move(1, 'ArrowDown'), {type: 'focus', index: 2})
  assert.deepEqual(move(1, 'ArrowUp'), {type: 'focus', index: 0})
  assert.deepEqual(move(0, 'ArrowUp'), {type: 'focus', index: 0})
  assert.deepEqual(move(4, 'ArrowDown'), {type: 'focus', index: 4})
})

test('tree keys: Home and End go to the first and last visible row', () => {
  assert.deepEqual(move(3, 'Home'), {type: 'focus', index: 0})
  assert.deepEqual(move(1, 'End'), {type: 'focus', index: 4})
})

test('tree keys: the reading-direction arrow expands, then moves to the first child', () => {
  assert.deepEqual(move(1, 'ArrowRight'), {type: 'expand', index: 1})
  assert.deepEqual(move(2, 'ArrowRight'), {type: 'focus', index: 3})
  assert.deepEqual(move(3, 'ArrowRight'), {type: 'focus', index: 3})
})

test('tree keys: the opposite arrow collapses, then moves to the parent', () => {
  assert.deepEqual(move(2, 'ArrowLeft'), {type: 'collapse', index: 2})
  assert.deepEqual(move(3, 'ArrowLeft'), {type: 'focus', index: 2})
  assert.deepEqual(move(1, 'ArrowLeft'), {type: 'focus', index: 0})
  assert.deepEqual(move(4, 'ArrowLeft'), {type: 'focus', index: 0})
})

test('tree keys: right to left mirrors the horizontal arrows only', () => {
  const rtl = {rtl: true}
  assert.deepEqual(move(1, 'ArrowLeft', rtl), {type: 'expand', index: 1})
  assert.deepEqual(move(2, 'ArrowRight', rtl), {type: 'collapse', index: 2})
  assert.deepEqual(move(1, 'ArrowDown', rtl), {type: 'focus', index: 2})
})

test('tree keys: branches held open by a filter are not collapsed', () => {
  const locked = {collapsible: false}
  assert.deepEqual(move(2, 'ArrowLeft', locked), {type: 'focus', index: 0})
  assert.deepEqual(move(0, 'ArrowLeft', locked), {type: 'focus', index: 0})
})

test('tree keys: other keys and an empty tree are left alone', () => {
  assert.equal(move(1, 'Tab'), null)
  assert.equal(move(1, 'a'), null)
  assert.equal(treeMove([], 0, 'ArrowDown'), null)
})
