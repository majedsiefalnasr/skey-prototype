import {test} from 'node:test'
import assert from 'node:assert/strict'
import {parseSearchQualifiers, filterSearchResults, qualifierErrorMessage} from '../concepts/app/core/search-qualifiers.js'
import {createLocale} from '../concepts/app/core/locale.js'

test('search qualifiers keep ordinary text and combine screen and unread constraints', () => {
  assert.deepEqual(parseSearchQualifiers('invoice screen:notifications is:unread', 'global'), {
    text: 'invoice',
    screen: 'notifications',
    unread: true,
    error: null,
  })
})

test('mail search accepts its own screen scope and preserves structured unread filtering', () => {
  assert.deepEqual(parseSearchQualifiers('invoice screen:mail', 'mail', {unread: true}), {
    text: 'invoice',
    screen: 'mail',
    unread: true,
    error: null,
  })
})

test('local search reports a different screen scope as unsupported', () => {
  assert.equal(parseSearchQualifiers('screen:notifications', 'mail').error, 'unsupported-scope')
})

test('unknown, repeated, malformed and unsupported qualifiers return explicit errors', () => {
  assert.equal(parseSearchQualifiers('screen:unknown', 'global').error, 'unknown-screen')
  assert.equal(parseSearchQualifiers('screen:mail screen:mail', 'global').error, 'duplicate-screen')
  assert.equal(parseSearchQualifiers('is:read', 'global').error, 'unknown-qualifier')
  assert.equal(parseSearchQualifiers('screen:invoices is:unread', 'global').error, 'unsupported-combination')
  assert.equal(parseSearchQualifiers('is:unread is:unread', 'global').error, 'duplicate-unread')
  assert.equal(parseSearchQualifiers('screen:', 'global').error, 'malformed-qualifier')
  assert.equal(parseSearchQualifiers('is:', 'mail').error, 'malformed-qualifier')
  assert.equal(parseSearchQualifiers('screen:unknown', 'mail').error, 'unknown-screen')
})

test('each qualifier error has English and Arabic feedback', () => {
  const ar = createLocale()
  ar.setLocale('ar')
  for (const [query, surface] of [
    ['screen:', 'global'], ['is:read', 'global'], ['screen:unknown', 'global'],
    ['screen:mail screen:mail', 'global'], ['is:unread is:unread', 'global'],
    ['screen:mail', 'notifications'], ['screen:invoices is:unread', 'global'],
  ]) {
    const message = qualifierErrorMessage(parseSearchQualifiers(query, surface).error)
    assert.ok(message)
    assert.notEqual(ar.t(message), message)
  }
})

const rows = [
  {id: 1, screen: 'mail', text: 'Invoice فاتورة', unread: true},
  {id: 2, screen: 'mail', text: 'Invoice فاتورة', unread: false},
  {id: 3, screen: 'notifications', text: 'Invoice فاتورة', unread: true},
  {id: 4, screen: 'mail', text: 'Invoice فاتورة', unread: true, restricted: true},
  {id: 5, screen: 'invoices', text: 'Invoice فاتورة'},
]
const options = {screenOf: row => row.screen, textOf: row => row.text, accessible: row => !row.restricted}

test('matching combines scope, text, unread and access in both languages', () => {
  for (const text of ['INVOICE', 'فاتورة']) {
    const result = filterSearchResults(rows, `${text} screen:mail is:unread`, options)
    assert.deepEqual(result.rows.map(row => row.id), [1])
  }
  assert.deepEqual(filterSearchResults(rows, 'is:unread', options).rows.map(row => row.id), [1, 3])
  assert.deepEqual(filterSearchResults(rows, 'is:unread', {...options, surface: 'mail'}).rows.map(row => row.id), [1])
})

test('valid empty searches are distinct from invalid ones, and text-only spacing is preserved', () => {
  const empty = filterSearchResults(rows, 'missing screen:mail', options)
  assert.deepEqual(empty.rows, [])
  assert.equal(empty.error, null)
  const invalid = filterSearchResults(rows, 'screen:unknown', options)
  assert.deepEqual(invalid.rows, [])
  assert.equal(invalid.error, 'unknown-screen')
  assert.equal(parseSearchQualifiers('two  words', 'global').text, 'two  words')
})
