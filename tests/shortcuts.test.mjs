import test from 'node:test'
import assert from 'node:assert/strict'
import {allowsRepeat, BINDINGS, SEQUENCES, bindingsForScreen, currentScreen, resolveBinding, keyLabels, isGuarded} from '../concepts/app/core/shortcuts.js'

const bindingById = id => BINDINGS.find(b => b.id === id)

const press = (code, extra = {}) => ({code, key: '', metaKey: false, ctrlKey: false, altKey: false, shiftKey: false, ...extra})

test('shortcuts: Save resolves by physical key, so an Arabic layout works', () => {
  // On an Arabic layout the S key types "س": only event.code stays "KeyS".
  const arabicS = press('KeyS', {key: 'س', ctrlKey: true})
  assert.equal(resolveBinding(arabicS, {platform: 'windows', screen: 'invoice'})?.id, 'save')
})

test('shortcuts: the command key is ⌘ on macOS and Ctrl elsewhere, never both', () => {
  const mac = {platform: 'mac', screen: 'invoice'}
  const win = {platform: 'windows', screen: 'invoice'}
  assert.equal(resolveBinding(press('KeyS', {metaKey: true}), mac)?.id, 'save')
  assert.equal(resolveBinding(press('KeyS', {ctrlKey: true}), mac), null)
  assert.equal(resolveBinding(press('KeyS', {ctrlKey: true}), win)?.id, 'save')
  assert.equal(resolveBinding(press('KeyS', {metaKey: true}), win), null)
})

test('shortcuts: key chips come from the same definition as the routing', () => {
  assert.deepEqual(keyLabels(bindingById('save'), 'mac'), ['⌘', 'S'])
  assert.deepEqual(keyLabels(bindingById('save'), 'windows'), ['Ctrl', 'S'])
  assert.deepEqual(keyLabels(bindingById('help'), 'windows'), ['F1'])
  assert.deepEqual(keyLabels(bindingById('copy-value'), 'mac'), ['⌘', 'C'])
})

test('shortcuts: the commands that exist today keep their keys', () => {
  const win = {platform: 'windows', screen: 'invoice'}
  const ids = [
    [press('KeyK', {ctrlKey: true}), 'search'],
    [press('KeyN', {ctrlKey: true}), 'new'],
    [press('KeyN', {altKey: true}), 'new'],
    [press('KeyP', {ctrlKey: true}), 'print'],
    [press('F1'), 'help'],
  ]
  for (const [event, id] of ids) assert.equal(resolveBinding(event, win)?.id, id)
  assert.equal(resolveBinding(press('F12'), {platform: 'windows', screen: 'pos-order'})?.id, 'pay')
  assert.equal(resolveBinding(press('F12'), win), null, 'F12 is a POS command only')
})

test('shortcuts: Schedule follow-up resolves by physical key on Activities only', () => {
  const chord = press('KeyF', {key: 'ف', altKey: true, shiftKey: true})
  const context = {platform: 'windows', screen: 'activities'}
  assert.equal(resolveBinding(chord, context)?.id, 'activity-follow-up')
  assert.equal(resolveBinding(press('KeyG', {altKey: true, shiftKey: true}), context), null)
  assert.equal(resolveBinding(chord, {...context, screen: 'shell'}), null)
  assert.equal(allowsRepeat(bindingById('activity-follow-up')), false)
})

test('guards: Schedule follow-up respects editable, modal, composition and scanner guards', () => {
  const binding = bindingById('activity-follow-up')
  const chord = press('KeyF', {altKey: true, shiftKey: true})
  assert.equal(isGuarded(chord, {target: target('DIV')}), false)
  assert.equal(isGuarded(chord, {target: target('INPUT'), binding}), true)
  assert.equal(isGuarded(chord, {target: target('DIV'), modalOpen: true, binding}), true)
  assert.equal(isGuarded({...chord, isComposing: true}, {target: target('DIV'), binding}), true)
  assert.equal(isGuarded(chord, {target: target('DIV'), scanning: true, binding}), true)
})

test('shortcuts: no two commands share a key on the same screen', () => {
  const seen = new Map()
  for (const b of BINDINGS) {
    const screens = b.screens === '*' ? ['*'] : b.screens
    for (const screen of screens) {
      const chord = [b.code, b.command, b.alt, b.shift].join('|')
      const clash = seen.get(`${screen}|${chord}`) ?? (seen.get(`*|${chord}`) && '*')
      assert.equal(clash, undefined, `${b.id} clashes on ${screen}`)
      seen.set(`${screen}|${chord}`, b.id)
    }
  }
})

const target = (tag, extra = {}) => ({tagName: tag, isContentEditable: false, ...extra})

test('guards: letters and sequences never run while the user is typing', () => {
  const key = press('KeyG', {key: 'g'})
  assert.equal(isGuarded(key, {target: target('INPUT')}), true)
  assert.equal(isGuarded(key, {target: target('TEXTAREA')}), true)
  assert.equal(isGuarded(key, {target: target('DIV', {isContentEditable: true})}), true)
  assert.equal(isGuarded(key, {target: target('BODY')}), false)
})

test('guards: commands stay out of editable fields, including Ctrl and function keys', () => {
  const save = press('KeyS', {key: 's', ctrlKey: true})
  assert.equal(isGuarded(save, {target: target('INPUT')}), true)
  assert.equal(isGuarded(press('F1'), {target: target('INPUT')}), true)
  assert.equal(isGuarded(press('F12'), {target: target('INPUT')}), true)
})

test('guards: Save works from ordinary record fields but respects composition and overlays', () => {
  const save = bindingById('save')
  const chord = press('KeyS', {key: 's', ctrlKey: true})
  const macChord = press('KeyS', {key: 's', metaKey: true})
  const recordField = (tag, matchingSelector) => target(tag, {closest: selector => selector.includes(matchingSelector) ? {} : null})
  assert.equal(isGuarded(chord, {target: recordField('INPUT', '#canvas-root'), binding: save}), false)
  assert.equal(isGuarded(macChord, {target: recordField('INPUT', '.customer-record-view'), binding: save}), false)
  assert.equal(isGuarded(chord, {target: recordField('TEXTAREA', '.geo-record-view .geo-form'), binding: save}), false)
  assert.equal(isGuarded(chord, {target: recordField('SELECT', '.people-record-view'), binding: save}), false)
  assert.equal(isGuarded(chord, {target: recordField('TEXTAREA', '#email-reading'), binding: save}), false)
  assert.equal(isGuarded(chord, {target: recordField('INPUT', '#geo-tree-search'), binding: save}), true)
  assert.equal(isGuarded(chord, {target: target('INPUT'), binding: save}), true)
  assert.equal(isGuarded(chord, {target: target('DIV', {isContentEditable: true}), binding: save}), true)
  assert.equal(isGuarded({...chord, isComposing: true}, {target: recordField('INPUT'), binding: save}), true)
  assert.equal(isGuarded(chord, {target: recordField('INPUT'), modalOpen: true, binding: save}), true)
  assert.equal(isGuarded(chord, {target: recordField('INPUT'), scanning: true, binding: save}), true)
})

test('guards: a POS function key still works from the item search field, a chord does not', () => {
  const f12 = bindingById('pay')
  assert.equal(isGuarded(press('F12'), {target: target('INPUT'), binding: f12}), false)
  assert.equal(isGuarded(press('F12', {ctrlKey: true}), {target: target('INPUT'), binding: f12}), true)
  assert.equal(isGuarded(press('F1'), {target: target('INPUT'), binding: bindingById('help')}), true)
})

test('guards: text composition and modal context block everything', () => {
  const save = press('KeyS', {key: 's', ctrlKey: true})
  assert.equal(isGuarded({...save, isComposing: true}, {target: target('BODY')}), true)
  assert.equal(isGuarded(save, {target: target('BODY'), modalOpen: true}), true)
  assert.equal(isGuarded(press('F1'), {target: target('BODY'), modalOpen: true}), false, 'F1 help stays reachable')
})

test('guards: a barcode scanner burst is not a shortcut', () => {
  const digit = press('Digit4', {key: '4'})
  assert.equal(isGuarded(digit, {target: target('BODY'), scanning: true}), true)
  assert.equal(isGuarded(press('F12'), {target: target('BODY'), scanning: true}), true)
})

test('shortcuts: search keeps accepting both ⌘K and Ctrl+K, as it always has', () => {
  for (const platform of ['mac', 'windows']) {
    const ctx = {platform, screen: 'invoice'}
    assert.equal(resolveBinding(press('KeyK', {metaKey: true}), ctx)?.id, 'search')
    assert.equal(resolveBinding(press('KeyK', {ctrlKey: true}), ctx)?.id, 'search')
  }
  assert.equal(resolveBinding(press('KeyK', {metaKey: true, ctrlKey: true}), {platform: 'mac', screen: 'x'}), null)
})

test('shortcuts: Save, New and Print belong to an invoice record, not to every screen', () => {
  const ctrlS = press('KeyS', {ctrlKey: true})
  assert.equal(resolveBinding(ctrlS, {platform: 'windows', screen: 'shell'}), null)
  assert.equal(resolveBinding(ctrlS, {platform: 'windows', screen: 'invoice'})?.id, 'save')
})

test('shortcuts: Save is available on editable records beyond invoices', () => {
  assert.ok(bindingsForScreen('record').some(binding => binding.id === 'save'))
  assert.equal(resolveBinding(press('KeyS', {key: 'س', ctrlKey: true}), {platform: 'windows', screen: 'record'})?.id, 'save')
})

test('shortcuts: Save ignores held-key repeats via its binding flag while other commands allow them', () => {
  assert.equal(bindingById('save').allowRepeat, false)
  assert.equal(allowsRepeat(bindingById('save')), false)
  assert.equal(allowsRepeat({id: 'custom', allowRepeat: false}), false)
  assert.equal(allowsRepeat(bindingById('help')), true)
  assert.equal(allowsRepeat(bindingById('search')), true)
})

test('shortcuts: currentScreen treats an open Launchpad as shell even above a record view', () => {
  const previous = globalThis.document
  const visibleRecord = {checkVisibility: () => true}
  const makeDoc = ({launchpad = false, activities = false, invoiceBar = false, records = []} = {}) => ({
    querySelector: selector => {
      if (selector === '.lp-view:not([hidden])') return launchpad ? {} : null
      if (selector === '.activities-view:not([hidden])') return activities ? {} : null
      if (selector.includes('data-page-action-bar="record"')) return invoiceBar ? {} : null
      return null
    },
    querySelectorAll: selector => (selector.includes('.customer-record-view') ? records : []),
  })
  try {
    globalThis.document = makeDoc({records: [visibleRecord]})
    assert.equal(currentScreen(), 'record')
    globalThis.document = makeDoc({activities: true, records: [visibleRecord]})
    assert.equal(currentScreen(), 'activities')
    globalThis.document = makeDoc({launchpad: true, records: [visibleRecord]})
    assert.equal(currentScreen(), 'shell')
    globalThis.document = makeDoc({launchpad: true, invoiceBar: true})
    assert.equal(currentScreen(), 'shell')
  } finally {
    globalThis.document = previous
  }
})

test('shortcuts: F1 lists only the commands of the current screen, from the one table', () => {
  const ids = screen => bindingsForScreen(screen).map(b => b.id)
  assert.deepEqual(ids('shell'), ['search', 'help'])
  assert.deepEqual(ids('list'), ['search', 'copy-value', 'help'], 'Copy is listed only where a copyable data-list table shows')
  assert.equal(ids('invoice').filter(id => id === 'new').length, 1, 'the Ctrl+N alias is not listed twice')
  assert.deepEqual(ids('pos-order'), ['search', 'help', 'pos-search', 'pay'])
  assert.deepEqual(ids('pos'), ['search', 'help'])
  assert.ok(ids('invoice').includes('save') && !ids('invoice').includes('pay'))
})

function fakeDoc({launchpad = false, posScreen = null, record = false, tables = []} = {}) {
  const tableHosts = tables.map(({context, visible = true}) => ({
    dataset: {dataList: context},
    querySelector: sel => (sel === 'table' ? {checkVisibility: () => visible} : null),
  }))
  const posView = posScreen
    ? {
        dataset: {screen: posScreen},
        querySelector: () => null,
        querySelectorAll: sel => (sel === '[data-data-list]' ? tableHosts : []),
      }
    : null
  return {
    querySelector: sel => {
      if (sel === '.lp-view:not([hidden])') return launchpad ? {} : null
      if (sel === '.pos-view:not([hidden])') return posView
      if (sel === '.page-action-bar:not([hidden]) > [data-page-action-bar="record"]:not([hidden])') return record ? {} : null
      return null
    },
    querySelectorAll: sel => (sel === '[data-data-list]' ? tableHosts : []),
  }
}

test('shortcuts: the active email composer has the Save binding', () => {
  const emailRoot = {
    querySelector: selector => selector === '.email-view:not([hidden])' ? {} : null,
    querySelectorAll: () => [],
  }
  assert.equal(currentScreen(emailRoot), 'email')
  assert.ok(bindingsForScreen('email').some(binding => binding.id === 'save'))
  assert.equal(resolveBinding(press('KeyS', {ctrlKey: true}), {platform: 'windows', screen: 'email'})?.id, 'save')
})

test('shortcuts: currentScreen reports list only when a copyable data-list table is actually visible', () => {
  assert.equal(currentScreen(fakeDoc({tables: [{context: 'invoice', visible: true}]})), 'list')
  assert.equal(currentScreen(fakeDoc({tables: [{context: 'customer', visible: true}]})), 'list')
  assert.equal(currentScreen(fakeDoc({tables: [{context: 'people', visible: true}]})), 'shell', 'non-copyable list')
  assert.equal(currentScreen(fakeDoc({tables: [{context: 'invoice', visible: false}]})), 'shell', 'hidden table')
  assert.equal(
    currentScreen(fakeDoc({launchpad: true, tables: [{context: 'invoice', visible: true}]})),
    'shell',
    'launchpad covering an underlying list stays shell',
  )
  assert.equal(currentScreen(fakeDoc({record: true, tables: [{context: 'invoice', visible: true}]})), 'invoice')
  assert.equal(currentScreen(fakeDoc({posScreen: 'order'})), 'pos-order')
  assert.equal(currentScreen(fakeDoc({posScreen: 'tables'})), 'pos')
  assert.equal(currentScreen(fakeDoc({posScreen: 'points', tables: []})), 'pos', 'POS cards view has no table')
  assert.equal(
    currentScreen(fakeDoc({posScreen: 'points', tables: [{context: 'pos', visible: true}]})),
    'list',
    'POS table view enables copy-value',
  )
})

test('shortcuts: every sequence goes to a navigation row that exists', async () => {
  const {readFile} = await import('node:fs/promises')
  const sidebar = await readFile(new URL('../concepts/app/shell/sidebar.js', import.meta.url), 'utf8')
  const main = await readFile(new URL('../concepts/app/main.js', import.meta.url), 'utf8')
  const map = /\{'go-customers'[^}]*\}/.exec(main)?.[0] ?? ''
  for (const {id} of SEQUENCES) {
    const label = new RegExp(`'${id}': '([^']+)'`).exec(map)?.[1]
    assert.ok(label, `${id} has a target`)
    assert.ok(sidebar.includes(`'${label}'`) || sidebar.includes(`${label}:`), `${label} is a nav label`)
  }
})
