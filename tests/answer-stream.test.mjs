import test from 'node:test'
import assert from 'node:assert/strict'
import {streamAnswer} from '../concepts/app/components/assistant/answer-stream.js'

function fixture(text) {
  const queue = []
  const rendered = []
  const completed = []
  const schedule = (callback, delay) => { const job = {callback, delay}; queue.push(job); return job }
  const run = () => { const job = queue.shift(); job?.callback(); return Boolean(job) }
  const stream = streamAnswer({text, schedule, render: part => rendered.push(part), onComplete: event => completed.push(event)})
  return {stream, rendered, completed, queue, run, drain() { while (run()); }}
}

test('completion fires once, only after the last characters are rendered', () => {
  const f = fixture('abcdefgh')
  assert.deepEqual(f.rendered, ['abc'])
  assert.equal(f.completed.length, 0)
  f.run()
  assert.deepEqual(f.rendered, ['abc', 'abcdef'])
  assert.equal(f.completed.length, 0)
  f.run()
  assert.equal(f.rendered.at(-1), 'abcdefgh')
  assert.equal(f.completed.length, 1)
  assert.equal(f.queue.length, 0)
})

test('an answer that fits in one step completes immediately', () => {
  const f = fixture('ab')
  assert.equal(f.rendered.at(-1), 'ab')
  assert.deepEqual(f.completed[0], {type: 'answer-complete'})
  assert.equal(f.completed.length, 1)
})

test('an empty answer does not falsely complete', () => {
  const f = fixture('')
  assert.deepEqual(f.rendered, [])
  assert.equal(f.completed.length, 0)
  assert.equal(f.stream.isActive(), false)
})

test('cancelling stops rendering and never completes', () => {
  const f = fixture('abcdefghij')
  f.stream.cancel()
  f.drain()
  assert.deepEqual(f.rendered, ['abc'])
  assert.equal(f.completed.length, 0)
})

test('cancelling after completion does not complete again', () => {
  const f = fixture('abc')
  f.stream.cancel()
  f.drain()
  assert.equal(f.completed.length, 1)
})

test('each answer completes with its own distinct event', () => {
  const first = fixture('abc'), second = fixture('abc')
  assert.notEqual(first.completed[0], second.completed[0])
})

test('steps are paced without an extra initial delay', () => {
  const f = fixture('abcdefgh')
  assert.equal(f.queue[0].delay, 12)
})
