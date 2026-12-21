// Unit tests for the focused-cell model (#236): copy eligibility, shared
// clipboard dispatch, roving Tab stop updates, and arrow-key navigation.
// Browser paths are covered by tests/copy-focused-cell.spec.mjs.
import test from 'node:test'
import assert from 'node:assert/strict'
import {
  copyableText,
  copyableValueFromElement,
  copyValueToClipboard,
  dispatchCopyFocusedValue,
  isCopyableContext,
  isCopyableValue,
  moveCellStop,
  setCellStop,
  stepCellFocus,
} from '../concepts/app/components/data-list/cell-focus.js'

function fakeCell({context, column, text, actionCell = false, picker = false, tagName = 'TD', isContentEditable = false}) {
  const host = {dataset: {dataList: context}}
  const cell = {
    tagName: 'TD',
    dataset: {col: column},
    textContent: text,
    tabIndex: -1,
    classList: {contains: name => name === 'data-row-actions-cell' && actionCell},
    querySelector: sel => (sel === '.rec-field' && picker ? {} : null),
    closest: sel => {
      if (sel === 'td[data-col]') return cell
      if (sel === '[data-data-list]') return host
      return null
    },
  }
  if (tagName === 'TD' && !isContentEditable) return cell
  return {
    tagName,
    isContentEditable,
    closest: sel => (sel === 'td[data-col]' ? cell : cell.closest(sel)),
  }
}

test('copy: invoice sequence, number and total copy; status does not', () => {
  assert.equal(isCopyableValue({context: 'invoice', column: 'no', text: '142'}), true)
  assert.equal(isCopyableValue({context: 'invoice', column: 'seq', text: '001000352026142'}), true)
  assert.equal(isCopyableValue({context: 'invoice', column: 'total', text: '5,600.00'}), true)
  assert.equal(isCopyableValue({context: 'invoice', column: 'status', text: 'Posted'}), false)
})

test('copy: customer number only, and geography code', () => {
  assert.equal(isCopyableValue({context: 'customer', column: 'customerNo', text: '200001'}), true)
  assert.equal(isCopyableValue({context: 'customer', column: 'customerName', text: 'Ahmed'}), false)
  assert.equal(isCopyableValue({context: 'geo', column: 'code', text: 'EG'}), true)
})

test('copy: POS lists copy any value, but never an action cell or a picker', () => {
  assert.equal(isCopyableValue({context: 'pos', column: 'anything', text: 'Chair'}), true)
  assert.equal(isCopyableValue({context: 'pos', column: 'anything', text: 'Chair', actionCell: true}), false)
  assert.equal(isCopyableValue({context: 'pos', column: 'anything', text: 'a, b, c', picker: true}), false)
})

test('copy: an empty value or a dash never copies', () => {
  assert.equal(isCopyableValue({context: 'invoice', column: 'no', text: ''}), false)
  assert.equal(isCopyableValue({context: 'invoice', column: 'no', text: '—'}), false)
})

test('copy: direction marks around an amount are stripped before copying', () => {
  assert.equal(copyableText('\u2066EGP 5,600.00\u2069'), 'EGP 5,600.00')
  assert.equal(copyableText('\u200F  142 \u200E'), '142')
})

test('copy: context eligibility matches lists that actually have copyable columns', () => {
  assert.equal(isCopyableContext('invoice'), true)
  assert.equal(isCopyableContext('customer'), true)
  assert.equal(isCopyableContext('geo'), true)
  assert.equal(isCopyableContext('pos'), true)
  assert.equal(isCopyableContext('posOrders'), true)
  assert.equal(isCopyableContext('people'), false)
  assert.equal(isCopyableContext('notifications'), false)
  assert.equal(isCopyableContext('orgUsers'), false)
  assert.equal(isCopyableContext(''), false)
})

test('copy: shared element lookup strips bidi marks and rejects dashes on non-POS lists too', () => {
  const total = fakeCell({context: 'invoice', column: 'total', text: '\u2066EGP 5,600.00\u2069'})
  const dash = fakeCell({context: 'invoice', column: 'no', text: '—'})
  const link = fakeCell({context: 'invoice', column: 'no', text: '142', tagName: 'BUTTON'})
  assert.equal(copyableValueFromElement('invoice', total), 'EGP 5,600.00')
  assert.equal(copyableValueFromElement('invoice', dash), '')
  assert.equal(copyableValueFromElement('invoice', link), '142')
})

test('dispatch: copies focused cell or record link and announces success in English and Arabic', async () => {
  const written = []
  const toasts = []
  const clipboard = {writeText: value => (written.push(value), Promise.resolve())}
  const cell = fakeCell({context: 'invoice', column: 'no', text: '142'})
  assert.equal(
    dispatchCopyFocusedValue({activeElement: cell, selectionText: '', toast: t => toasts.push(t), clipboard}),
    true,
  )
  await new Promise(resolve => setImmediate(resolve))
  assert.deepEqual(written, ['142'])
  assert.deepEqual(toasts, [{tone: 'ok', title: 'Copied "142"'}])

  const link = fakeCell({context: 'customer', column: 'customerNo', text: '\u200F200001\u200E', tagName: 'BUTTON'})
  const arLocale = {t: key => (key === 'Copied "{v0}"' ? 'تم نسخ «{v0}»' : key)}
  assert.equal(
    dispatchCopyFocusedValue({activeElement: link, selectionText: '', toast: t => toasts.push(t), locale: arLocale, clipboard}),
    true,
  )
  await new Promise(resolve => setImmediate(resolve))
  assert.deepEqual(written, ['142', '200001'])
  assert.deepEqual(toasts[1], {tone: 'ok', title: 'تم نسخ «200001»'})
})

test('dispatch: yields to native copy on text selection, fields, editors, and non-copyable cells', () => {
  let called = false
  const clipboard = {writeText: () => ((called = true), Promise.resolve())}
  const toasts = []
  const copyable = fakeCell({context: 'invoice', column: 'no', text: '142'})
  const inputInCell = fakeCell({context: 'invoice', column: 'no', text: '142', tagName: 'INPUT'})
  const editorInCell = fakeCell({context: 'invoice', column: 'no', text: '142', tagName: 'DIV', isContentEditable: true})
  const nonCopyable = fakeCell({context: 'invoice', column: 'status', text: 'Posted'})

  assert.equal(dispatchCopyFocusedValue({activeElement: copyable, selectionText: '14', toast: t => toasts.push(t), clipboard}), false)
  assert.equal(dispatchCopyFocusedValue({activeElement: inputInCell, selectionText: '', toast: t => toasts.push(t), clipboard}), false)
  assert.equal(dispatchCopyFocusedValue({activeElement: editorInCell, selectionText: '', toast: t => toasts.push(t), clipboard}), false)
  assert.equal(dispatchCopyFocusedValue({activeElement: nonCopyable, selectionText: '', toast: t => toasts.push(t), clipboard}), false)
  assert.equal(called, false)
  assert.deepEqual(toasts, [])
})

test('dispatch: announces warning (localized when locale provided) when clipboard refuses or is unavailable without fallback', async () => {
  const toasts = []
  const denied = {writeText: () => Promise.reject(new Error('denied'))}
  assert.equal(await copyValueToClipboard('142', {toast: t => toasts.push(t), clipboard: denied}), false)
  assert.deepEqual(toasts, [{tone: 'warn', title: 'Could not copy', body: 'The browser blocked clipboard access.'}])

  toasts.length = 0
  const arLocale = {
    t: key =>
      ({
        'Could not copy': 'تعذّر النسخ',
        'The browser blocked clipboard access.': 'منع المتصفح الوصول إلى الحافظة.',
      })[key] ?? key,
  }
  assert.equal(await copyValueToClipboard('142', {toast: t => toasts.push(t), locale: arLocale, clipboard: denied}), false)
  assert.deepEqual(toasts, [{tone: 'warn', title: 'تعذّر النسخ', body: 'منع المتصفح الوصول إلى الحافظة.'}])

  toasts.length = 0
  assert.equal(await copyValueToClipboard('142', {toast: t => toasts.push(t), clipboard: undefined, fallbackCopy: () => false}), false)
  assert.deepEqual(toasts, [{tone: 'warn', title: 'Could not copy', body: 'The browser blocked clipboard access.'}])

  toasts.length = 0
  assert.equal(await copyValueToClipboard('142', {toast: t => toasts.push(t), clipboard: undefined, fallbackCopy: () => true}), true)
  assert.deepEqual(toasts, [{tone: 'ok', title: 'Copied "142"'}])
})

test('focus: setCellStop and stepCellFocus keep strictly one tabIndex=0 stop with a single grid scan', () => {
  let scans = 0
  const cells = [[{tabIndex: 0}, {tabIndex: -1}], [{tabIndex: -1}, {tabIndex: -1}]]
  const rows = cells.map(row => ({querySelectorAll: () => row}))
  const table = {
    querySelectorAll: () => {
      scans++
      return rows
    },
  }
  for (const row of cells) for (const cell of row) cell.closest = sel => (sel === 'table' ? table : null)
  const listState = {cellStop: {row: 0, col: 0}}

  assert.equal(stepCellFocus(cells[0][0], 'a', {rtl: false, listState}), null)
  assert.equal(scans, 0)

  const moved = stepCellFocus(cells[0][0], 'ArrowDown', {rtl: false, listState})
  assert.equal(moved, cells[1][0])
  assert.equal(scans, 1)
  assert.deepEqual(listState.cellStop, {row: 1, col: 0})
  assert.deepEqual(
    cells.map(row => row.map(c => c.tabIndex)),
    [[-1, -1], [0, -1]],
  )

  assert.deepEqual(setCellStop(table, cells[1][1], listState), {row: 1, col: 1})
  assert.deepEqual(listState.cellStop, {row: 1, col: 1})
  assert.deepEqual(
    cells.map(row => row.map(c => c.tabIndex)),
    [[-1, -1], [-1, 0]],
  )
})

test('focus: left and right move one cell, mirrored in Arabic', () => {
  const at = {row: 0, col: 1}
  const ltr = {rows: 3, cols: 4, rtl: false}
  const rtl = {rows: 3, cols: 4, rtl: true}
  assert.deepEqual(moveCellStop(at, 'ArrowRight', ltr), {row: 0, col: 2})
  assert.deepEqual(moveCellStop(at, 'ArrowLeft', ltr), {row: 0, col: 0})
  assert.deepEqual(moveCellStop(at, 'ArrowRight', rtl), {row: 0, col: 0})
  assert.deepEqual(moveCellStop(at, 'ArrowLeft', rtl), {row: 0, col: 2})
})

test('focus: up and down move a row, keeping the column', () => {
  const opts = {rows: 3, cols: 4, rtl: false}
  assert.deepEqual(moveCellStop({row: 1, col: 2}, 'ArrowDown', opts), {row: 2, col: 2})
  assert.deepEqual(moveCellStop({row: 1, col: 2}, 'ArrowUp', opts), {row: 0, col: 2})
})

test('focus: Home and End go to the first and last cell of the row', () => {
  const opts = {rows: 3, cols: 4, rtl: false}
  assert.deepEqual(moveCellStop({row: 1, col: 2}, 'Home', opts), {row: 1, col: 0})
  assert.deepEqual(moveCellStop({row: 1, col: 2}, 'End', opts), {row: 1, col: 3})
})

test('focus: the edges stop the move instead of wrapping', () => {
  const opts = {rows: 3, cols: 4, rtl: false}
  assert.equal(moveCellStop({row: 0, col: 0}, 'ArrowLeft', opts), null)
  assert.equal(moveCellStop({row: 2, col: 3}, 'ArrowDown', opts), null)
  assert.equal(moveCellStop({row: 0, col: 3}, 'ArrowRight', opts), null)
})

test('focus: keys that are not navigation do not move the cell', () => {
  assert.equal(moveCellStop({row: 0, col: 0}, 'a', {rows: 3, cols: 4, rtl: false}), null)
})
