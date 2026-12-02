import test from 'node:test'
import assert from 'node:assert/strict'
import {ACCOUNTS_KEY, createPinStore} from '../concepts/app/core/pin-store.js'

function memory(initial = []) {
  const values = new Map([[ACCOUNTS_KEY, JSON.stringify(initial)]])
  const storage = {getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value)}
  return {storage: () => storage, list: () => JSON.parse(values.get(ACCOUNTS_KEY))}
}

test('pin store: saves 4 to 6 digits and verifies only the saved one', () => {
  const {storage, list} = memory()
  const store = createPinStore({email: 'Owner', storage})
  assert.equal(store.has(), false)
  for (const pin of ['123', '1234567', '12a4', '']) assert.equal(store.set(pin), false)
  assert.equal(store.set('4821'), true)
  assert.equal(store.has(), true)
  assert.equal(store.verify('4821'), true)
  assert.equal(store.verify('4822'), false)
  assert.ok(!JSON.stringify(list()).includes('4821'), 'the raw digits are not stored')
})

test('pin store: keeps the rest of the record and other users', () => {
  const {storage, list} = memory([
    {email: 'owner', branch: 'Giza', pinHash: 'old'},
    {email: 'other', pinHash: 'theirs'},
  ])
  const store = createPinStore({email: 'owner', storage})
  store.set('123456')
  assert.equal(list().find(record => record.email === 'owner').branch, 'Giza')
  store.forget()
  assert.deepEqual(list(), [{email: 'other', pinHash: 'theirs'}])
})

test('pin store: broken storage reads as no PIN', () => {
  const store = createPinStore({email: 'owner', storage: () => ({getItem: () => '{', setItem() { throw new Error('full') }})})
  assert.equal(store.has(), false)
  assert.doesNotThrow(() => store.forget())
})
