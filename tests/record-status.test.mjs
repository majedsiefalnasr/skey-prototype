import {test} from 'node:test'
import assert from 'node:assert/strict'
import {recordStatusMarkup, recordStatusStateKey} from '../concepts/app/components/record-status.js'
import {uiLocale} from '../concepts/app/core/locale.js'

const action = 'data-invoice-action'

test('a clean record shows no status', () => {
  assert.equal(recordStatusMarkup({errorCount: 0, editing: true, dirty: false, saved: false, action}), '')
  assert.equal(recordStatusMarkup({errorCount: 0, editing: false, dirty: false, saved: false, action}), '')
})

test('errors read as a count that leads to the first invalid field', () => {
  const one = recordStatusMarkup({errorCount: 1, editing: true, dirty: true, saved: false, action})
  assert.match(one, /<button[^>]*data-invoice-action="first-error"[^>]*>.*1 field needs attention<\/button>/)
  assert.match(one, /Unsaved changes/)
  assert.match(recordStatusMarkup({errorCount: 3, editing: true, dirty: false, saved: false, action}), /3 fields need attention/)
})

test('Saved shows only after a confirmed save, never while editing', () => {
  assert.match(recordStatusMarkup({errorCount: 0, editing: false, dirty: false, saved: true, action}), /badge ok.*Saved/)
  assert.doesNotMatch(recordStatusMarkup({errorCount: 0, editing: true, dirty: true, saved: true, action}), /Saved/)
  assert.doesNotMatch(recordStatusMarkup({errorCount: 0, editing: false, dirty: true, saved: false, action}), /Unsaved/)
})

test('record state key is independent of the displayed locale', () => {
  const state = {errorCount: 1, editing: true, dirty: true, saved: false}
  uiLocale.setLocale('ar')
  try {
    assert.equal(recordStatusStateKey(state), '1|true|true|false')
  } finally {
    uiLocale.setLocale('en')
  }
})

test('status text is translated', () => {
  uiLocale.setLocale('ar')
  try {
    assert.match(recordStatusMarkup({errorCount: 2, editing: true, dirty: true, saved: false, action}), /2 حقول تحتاج إلى مراجعة.*تغييرات غير محفوظة/)
  } finally {
    uiLocale.setLocale('en')
  }
})
