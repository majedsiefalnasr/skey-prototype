import {test} from 'node:test'
import assert from 'node:assert/strict'

import {toastEffect} from '../concepts/app/components/toast/effects.js'

test('Expressive success uses the approved one-time 720ms check bounce', () => {
  assert.deepEqual(toastEffect('ok', 'expressive'), {name: 'toast-check-bounce', duration: '720ms'})
})

test('Expressive info, warning and error use one icon cue within the Full limit', () => {
  assert.deepEqual(toastEffect('info', 'expressive'), {name: 'toast-info-highlight', duration: '250ms'})
  assert.deepEqual(toastEffect('warn', 'expressive'), {name: 'toast-warning-pulse', duration: '400ms'})
  assert.deepEqual(toastEffect('bad', 'expressive'), {name: 'toast-error-cue', duration: '400ms'})
})

test('Toast effects stay off in Full and Reduced motion', () => {
  assert.equal(toastEffect('ok', 'full'), null)
  assert.equal(toastEffect('ok', 'reduced'), null)
  assert.equal(toastEffect('unknown', 'expressive'), null)
})
