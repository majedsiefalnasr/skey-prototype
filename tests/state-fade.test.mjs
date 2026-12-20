import {test} from 'node:test'
import assert from 'node:assert/strict'
import {changedStateKeys, createFieldProblem, createMessageFade} from '../concepts/app/core/state-fade.js'

const keyOf = r => r.id
const stateOf = r => r.status
const records = list => list.map(([id, status]) => ({id, status}))

test('first render reports no changes', () => {
  const {changed, next} = changedStateKeys(undefined, records([['A', 'draft'], ['B', 'paid']]), keyOf, stateOf)
  assert.deepEqual(changed, [])
  assert.equal(next.get('A'), 'draft')
})

test('unchanged redraw reports no changes', () => {
  const first = changedStateKeys(undefined, records([['A', 'draft']]), keyOf, stateOf)
  const again = changedStateKeys(first.next, records([['A', 'draft']]), keyOf, stateOf)
  assert.deepEqual(again.changed, [])
})

test('timer refresh with the same state reports no changes', () => {
  const first = changedStateKeys(undefined, records([['A', 'out']]), keyOf, stateOf)
  const tick = changedStateKeys(first.next, records([['A', 'out']]), keyOf, stateOf)
  assert.deepEqual(tick.changed, [])
})

test('a genuine change to one record reports only that record', () => {
  const first = changedStateKeys(undefined, records([['A', 'draft'], ['B', 'paid']]), keyOf, stateOf)
  const moved = changedStateKeys(first.next, records([['A', 'paid'], ['B', 'paid']]), keyOf, stateOf)
  assert.deepEqual(moved.changed, ['A'])
})

test('a record that disappears and returns with the same state does not fade', () => {
  const first = changedStateKeys(undefined, records([['A', 'paid']]), keyOf, stateOf)
  const gone = changedStateKeys(first.next, records([]), keyOf, stateOf)
  const back = changedStateKeys(gone.next, records([['A', 'paid']]), keyOf, stateOf)
  assert.deepEqual(back.changed, [])
})

test('a record that is new in a later render does not fade', () => {
  const first = changedStateKeys(undefined, records([['A', 'paid']]), keyOf, stateOf)
  const added = changedStateKeys(first.next, records([['A', 'paid'], ['B', 'draft']]), keyOf, stateOf)
  assert.deepEqual(added.changed, [])
})

test('a field message fades in the first time it shows; a redraw of the same message stays still', () => {
  const calls = []
  const node = name => ({animate: (frames, options) => calls.push({name, frames, duration: options.duration})})
  let reduced = false
  const fade = createMessageFade(() => reduced)
  fade('pin', node('a'), 'Wrong PIN.')
  fade('pin', node('b'), 'Wrong PIN.')
  assert.deepEqual(calls.map(call => call.name), ['a'])
  assert.deepEqual(calls[0].frames, [{opacity: 0}, {opacity: 1}])
  assert.equal(calls[0].duration, 150)
  fade('pin', node('c'), 'PIN must be 4–6 digits.')
  fade('pin', node('d'), '')
  reduced = true
  fade('pin', node('e'), 'PIN must be 4–6 digits.')
  assert.deepEqual(calls.map(call => [call.name, call.duration]), [['a', 150], ['c', 150], ['e', 100]])
})

const fakeControl = () => {
  const attributes = new Map()
  return {
    attributes,
    getAttribute: name => attributes.get(name) ?? null,
    setAttribute: (name, value) => attributes.set(name, value),
    removeAttribute: name => attributes.delete(name),
  }
}

test('a field problem marks the control invalid, shows the text and fades once', () => {
  const fades = []
  const control = fakeControl()
  const error = {id: 'pin-error', textContent: '', animate: (frames, options) => fades.push(options.duration)}
  const problem = createFieldProblem(() => false)
  problem(control, error, 'PIN must be 4–6 digits.')
  assert.equal(control.attributes.get('aria-invalid'), 'true')
  assert.equal(error.textContent, 'PIN must be 4–6 digits.')
  problem(control, error, 'PIN must be 4–6 digits.')
  assert.deepEqual(fades, [150])
})

test('clearing a field problem removes the mark and lets the next problem fade', () => {
  const fades = []
  const control = fakeControl()
  const error = {id: 'pin-error', textContent: '', animate: () => fades.push('fade')}
  const problem = createFieldProblem(() => false)
  problem(control, error, 'Wrong PIN.')
  problem(control, error, '')
  assert.equal(control.attributes.has('aria-invalid'), false)
  assert.equal(error.textContent, '')
  problem(control, error, 'Wrong PIN.')
  assert.equal(fades.length, 2)
})

test('two controls sharing one message fade it once', () => {
  const fades = []
  const first = fakeControl()
  const second = fakeControl()
  const error = {id: 'shared-error', textContent: '', animate: () => fades.push('fade')}
  const problem = createFieldProblem(() => false)
  problem(first, error, 'Too short.')
  problem(second, error, 'Too short.')
  assert.equal(fades.length, 1)
  assert.equal(second.attributes.get('aria-invalid'), 'true')
})

test('a field problem shows and describes the message, and clears both', () => {
  const control = fakeControl()
  const error = {id: 'pin-error', textContent: '', hidden: true, animate: () => {}}
  const problem = createFieldProblem(() => false)
  problem(control, error, 'Wrong PIN.')
  assert.equal(error.hidden, false)
  assert.equal(control.attributes.get('aria-describedby'), 'pin-error')
  problem(control, error, '')
  assert.equal(error.hidden, true)
  assert.equal(control.attributes.has('aria-describedby'), false)
})

test('clearing a field problem leaves a different description alone', () => {
  const control = fakeControl()
  const error = {id: 'pin-error', textContent: '', hidden: true, animate: () => {}}
  const problem = createFieldProblem(() => false)
  problem(control, error, 'Wrong PIN.')
  assert.equal(control.attributes.get('aria-describedby'), 'pin-error')
  control.setAttribute('aria-describedby', 'helper-text')
  problem(control, error, '')
  assert.equal(control.attributes.get('aria-describedby'), 'helper-text')
})
