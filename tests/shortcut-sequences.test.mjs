import test from 'node:test'
import assert from 'node:assert/strict'
import {createSequences} from '../concepts/app/core/shortcut-sequences.js'

const press = (code, extra = {}) => ({code, key: '', metaKey: false, ctrlKey: false, altKey: false, shiftKey: false, ...extra})
const body = {tagName: 'BODY', isContentEditable: false}
const make = (enabled = true) => {
  const clock = {t: 0}
  const sequences = createSequences({enabled: () => enabled, now: () => clock.t})
  return {clock, run: (code, extra) => sequences.handle(press(code, extra), {target: body})}
}

test('sequences: off by default, so G then C does nothing', () => {
  const sequences = createSequences({now: () => 0})
  assert.equal(sequences.handle(press('KeyG'), {target: body}), null)
  assert.equal(sequences.handle(press('KeyC'), {target: body}), null)
})

test('sequences: G then C goes to Customers when opted in', () => {
  const {run} = make()
  assert.deepEqual(run('KeyG'), {pending: true})
  assert.equal(run('KeyC')?.id, 'go-customers')
})

test('sequences: the first key waits 1 second, then the sequence is forgotten', () => {
  const {run, clock} = make()
  run('KeyG')
  clock.t = 999
  assert.equal(run('KeyC')?.id, 'go-customers')
  run('KeyG')
  clock.t += 1001
  assert.equal(run('KeyC'), null)
})

test('sequences: Esc or a non-matching key resets', () => {
  const a = make()
  a.run('KeyG')
  assert.equal(a.run('Escape'), null)
  assert.equal(a.run('KeyC'), null)
  const b = make()
  b.run('KeyG')
  assert.equal(b.run('KeyZ'), null)
  assert.equal(b.run('KeyC'), null)
})

test('sequences: never start inside a field, with a modifier, or while composing', () => {
  const {clock} = make()
  const sequences = createSequences({enabled: () => true, now: () => clock.t})
  const input = {tagName: 'INPUT', isContentEditable: false}
  assert.equal(sequences.handle(press('KeyG'), {target: input}), null)
  assert.equal(sequences.handle(press('KeyG', {ctrlKey: true}), {target: body}), null)
  assert.equal(sequences.handle(press('KeyG', {isComposing: true}), {target: body}), null)
  assert.equal(sequences.handle(press('KeyC'), {target: body}), null, 'no pending G was left behind')
})

test('sequences: never start while a modal is open', () => {
  const {clock} = make()
  const sequences = createSequences({enabled: () => true, now: () => clock.t})
  assert.equal(sequences.handle(press('KeyG'), {target: body, modalOpen: true}), null)
})
test('sequences: physical keys, so G then C works on an Arabic layout', () => {
  const {run} = make()
  run('KeyG', {key: 'ل'})
  assert.equal(run('KeyC', {key: 'ؤ'})?.id, 'go-customers')
})
