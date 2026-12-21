// The focused-cell model for data-list tables (#236). One place decides which
// values Ctrl/⌘+C copies, runs the shared Copy value clipboard/Toast action,
// checks table visibility for F1/ProTips, and moves the table's roving Tab stop.

/** Columns whose value "Copy value" and Ctrl/⌘+C take, per list context. */
export const DATA_LIST_COPYABLE_COLUMNS = {
  invoice: ['no', 'seq', 'total'],
  customer: ['customerNo'],
  geo: ['code'],
}

/** The POS lists copy any value: many of their records have no other action. */
export const DATA_LIST_COPY_ANY = new Set(['pos', 'posOrders', 'kitchen', 'deliveryOrders', 'posInvoices', 'posReturns', 'posCashReceipts', 'posCashPayments', 'posRefunds', 'posReservations', 'posClearance', 'posWaiter'])

const TYPING_TAGS = /^(INPUT|TEXTAREA|SELECT)$/

/** True when a data list context has at least one copyable column. */
export const isCopyableContext = context =>
  Boolean(context) && (DATA_LIST_COPY_ANY.has(context) || Boolean(DATA_LIST_COPYABLE_COLUMNS[context]?.length))

/** The text to copy: direction marks removed, trimmed; a dash is no value. */
export function copyableText(text) {
  const clean = String(text).replace(/[\u2066-\u2069\u200E\u200F]/g, '').trim()
  return clean === '—' ? '' : clean
}

/**
 * True when a cell's value may be copied. A picker's text is its whole option
 * list and an action column holds buttons, so neither is ever a value.
 */
export function isCopyableValue({context, column, text, actionCell = false, picker = false}) {
  if (actionCell || picker) return false
  if (!copyableText(text)) return false
  if (DATA_LIST_COPY_ANY.has(context)) return true
  return (DATA_LIST_COPYABLE_COLUMNS[context] || []).includes(column)
}

/** The copyable text from a target element inside a data list, or ''. */
export function copyableValueFromElement(context, target, {allowCardFields = false} = {}) {
  if (!context || !target?.closest) return ''
  const cell = target.closest('td[data-col]')
  const field =
    cell ||
    (allowCardFields && DATA_LIST_COPY_ANY.has(context)
      ? target.closest('dd, strong, strong + span, h2, h3, p')
      : null)
  if (!field) return ''
  const text = copyableText(field.textContent)
  return isCopyableValue({
    context,
    column: cell?.dataset.col,
    text,
    actionCell: field.classList.contains('data-row-actions-cell'),
    picker: Boolean(field.querySelector?.('.rec-field')),
  })
    ? text
    : ''
}

/**
 * True when a visible data-list table with copyable values is on screen.
 * Hidden tables (closed dialogs or inactive views) and lists whose columns
 * never copy return false.
 */
export function hasVisibleCopyableTable(root = document) {
  return [...root.querySelectorAll('[data-data-list]')].some(host => {
    if (!isCopyableContext(host.dataset.dataList)) return false
    const table = host.querySelector('table')
    if (!table) return false
    return table.checkVisibility ? table.checkVisibility() : table.offsetParent !== null
  })
}

/**
 * The copyable text for the currently focused data-list cell, or '' when a text
 * selection, native field/editor, or non-copyable element owns Ctrl/⌘+C.
 */
export function focusedCopyableValue({activeElement, selectionText = ''} = {}) {
  if (selectionText) return ''
  if (TYPING_TAGS.test(activeElement?.tagName ?? '') || activeElement?.isContentEditable) return ''
  const cell = activeElement?.closest?.('td[data-col]')
  const context = cell?.closest?.('[data-data-list]')?.dataset?.dataList
  if (!context) return ''
  return copyableValueFromElement(context, cell)
}

function legacyCopy(text, doc = document) {
  if (!doc?.createElement || !doc.body || typeof doc.execCommand !== 'function') return false
  const helper = doc.createElement('textarea')
  helper.value = text
  helper.style.position = 'fixed'
  helper.style.opacity = '0'
  doc.body.appendChild(helper)
  helper.select()
  let copied = false
  try {
    copied = Boolean(doc.execCommand('copy'))
  } catch {
    copied = false
  }
  helper.remove()
  return copied
}

/**
 * Shared "Copy value" action for right-click context menus and Ctrl/⌘+C (#236).
 * Reports success with the existing `Copied "<value>"` Toast and failure with
 * a `Could not copy` warning Toast.
 */
export function copyValueToClipboard(
  text,
  {toast, locale, clipboard = globalThis.navigator?.clipboard, fallbackCopy = legacyCopy} = {},
) {
  const t = key => (locale ? locale.t(key) : key)
  const announceOk = () => {
    toast?.({tone: 'ok', title: t('Copied "{v0}"').replace('{v0}', () => String(text))})
  }
  const announceFail = () => {
    toast?.({tone: 'warn', title: t('Could not copy'), body: t('The browser blocked clipboard access.')})
  }
  if (typeof clipboard?.writeText === 'function') {
    return Promise.resolve()
      .then(() => clipboard.writeText(text))
      .then(
        () => {
          announceOk()
          return true
        },
        () => {
          announceFail()
          return false
        },
      )
  }
  if (fallbackCopy?.(text)) {
    announceOk()
    return Promise.resolve(true)
  }
  announceFail()
  return Promise.resolve(false)
}

/**
 * Dispatches Ctrl/⌘+C for a focused data-list cell. Returns true when handled
 * (so the caller prevents the browser's default copy), or false to let native
 * copy run unannounced.
 */
export function dispatchCopyFocusedValue({
  activeElement = document.activeElement,
  selectionText = globalThis.window?.getSelection?.()?.toString() ?? '',
  toast,
  locale,
  clipboard = globalThis.navigator?.clipboard,
  fallbackCopy = legacyCopy,
} = {}) {
  const text = focusedCopyableValue({activeElement, selectionText})
  if (!text) return false
  copyValueToClipboard(text, {toast, locale, clipboard, fallbackCopy})
  return true
}

/**
 * Where the focused cell goes for a key, or null when the key does not move it
 * (or it is already at the edge). ←/→ are mirrored in right-to-left layouts.
 * @param {{row: number, col: number}} at
 * @param {string} key
 * @param {{rows: number, cols: number, rtl: boolean}} grid
 */
export function moveCellStop(at, key, {rows, cols, rtl}) {
  const forward = rtl ? 'ArrowLeft' : 'ArrowRight'
  const backward = rtl ? 'ArrowRight' : 'ArrowLeft'
  const target = {
    ArrowDown: {row: at.row + 1, col: at.col},
    ArrowUp: {row: at.row - 1, col: at.col},
    [forward]: {row: at.row, col: at.col + 1},
    [backward]: {row: at.row, col: at.col - 1},
    Home: {row: at.row, col: 0},
    End: {row: at.row, col: cols - 1},
  }[key]
  if (!target) return null
  if (target.row < 0 || target.row >= rows || target.col < 0 || target.col >= cols) return null
  if (target.row === at.row && target.col === at.col) return null
  return target
}

/** The cells the arrow keys move between: data cells only, not the select or action cell. */
export const CELL_SELECTOR = 'td[data-col]:not(.data-row-actions-cell)'

const CELL_NAV_KEYS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End'])

/** A table's data cells as a grid: one array of cells per record row. */
export function cellGrid(table) {
  return [...table.querySelectorAll('tbody tr.data-list-record-row')].map(tr => [...tr.querySelectorAll(CELL_SELECTOR)])
}

/** Where a cell sits in its grid, or null when it is not a data cell of that table. */
export function cellPosition(grid, cell) {
  const row = grid.findIndex(cells => cells.includes(cell))
  return row < 0 ? null : {row, col: grid[row].indexOf(cell)}
}

function applyCellStop(grid, cell, position, listState) {
  for (const row of grid) for (const candidate of row) candidate.tabIndex = candidate === cell ? 0 : -1
  listState.cellStop = position
  return position
}

/** Moves the table's single Tab stop (tabIndex=0) to `cell` and remembers its grid position. */
export function setCellStop(table, cell, listState) {
  if (!table || !cell) return null
  const grid = cellGrid(table)
  const position = cellPosition(grid, cell)
  if (!position) return null
  return applyCellStop(grid, cell, position, listState)
}

/** Steps focus one cell for a navigation key in a single grid scan, updating the roving Tab stop. */
export function stepCellFocus(cell, key, {rtl, listState}) {
  if (!cell || !CELL_NAV_KEYS.has(key)) return null
  const table = cell.closest?.('table')
  if (!table) return null
  const grid = cellGrid(table)
  const at = cellPosition(grid, cell)
  if (!at) return null
  const next = moveCellStop(at, key, {rows: grid.length, cols: grid[at.row].length, rtl})
  if (!next) return null
  const target = grid[next.row][next.col]
  applyCellStop(grid, target, next, listState)
  return target
}

/**
 * One Tab stop per table: the remembered cell (or the first cell when it is
 * gone after a redraw). Every other data cell is kept out of the Tab order.
 */
export function placeCellStops(canvas, listState) {
  for (const table of canvas.querySelectorAll('table')) {
    const grid = cellGrid(table)
    if (!grid.length) continue
    const remembered = listState.cellStop
    const stop = remembered && grid[remembered.row]?.[remembered.col] ? remembered : {row: 0, col: 0}
    listState.cellStop = stop
    grid.forEach((cells, row) => cells.forEach((cell, col) => (cell.tabIndex = row === stop.row && col === stop.col ? 0 : -1)))
  }
}
