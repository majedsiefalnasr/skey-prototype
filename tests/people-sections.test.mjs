import test from 'node:test'
import assert from 'node:assert/strict'
import {readContacts} from '../concepts/app/pages/people/sections.js'

const contactRow = (kind, value) => ({
  querySelector: selector => ({
    '[data-contact-kind]': {value: kind},
    '[data-contact-value]': {value},
  }[selector]),
})

test('people: the first non-empty contact stays primary', () => {
  const body = {
    querySelectorAll: () => [
      contactRow('phone', ''),
      contactRow('email', ''),
      contactRow('mobile', '5551234'),
    ],
  }

  assert.deepEqual(readContacts(body), [{kind: 'mobile', value: '5551234', primary: true}])
})
