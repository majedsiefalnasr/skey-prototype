import test from 'node:test'
import assert from 'node:assert/strict'
import {dispatchBinding} from '../concepts/app/shell/keyboard.js'
import {BINDINGS} from '../concepts/app/core/shortcuts.js'

test('keyboard: dispatch cancels the browser default only when the binding is handled', () => {
  const save = BINDINGS.find(binding => binding.id === 'save')
  for (const handled of [false, true]) {
    let defaultPrevented = false
    const result = dispatchBinding(save, {
      preventDefault() { defaultPrevented = true },
    }, () => handled)
    assert.equal(result, handled)
    assert.equal(defaultPrevented, handled)
  }
})
