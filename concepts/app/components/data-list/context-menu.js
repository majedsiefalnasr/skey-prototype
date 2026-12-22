import {uiLocale} from '../../core/locale.js'
import {encodeHtml} from '../../core/locale.js'
import {DATA_LIST_CONFIG} from './columns.js'
import {DATA_LIST_COPY_ANY, copyableValueFromElement, copyValueToClipboard} from './cell-focus.js'
import {renderDataListColumnHeaderMenu as renderSharedDataListColumnHeaderMenu, applyDataListColumnHeaderAction as applySharedDataListColumnHeaderAction} from './menus.js'

/** Owns context menu state and its DOM bindings. */
export function createContextMenu({t, toast, renderDataListSelectionActions, computeDataListLayoutDirty, applyDataListRowAction, applyDataListToolbarCommand, getDataListState, dataListIcon, rowMenuItems, refreshDataListForContext} = {}) {
  const dataListContextMenu = document.getElementById('data-list-context-menu')

  // The text "Copy value" takes from the clicked cell or card field, or ''.
  const copyableValue = (context, target) => copyableValueFromElement(context, target, {allowCardFields: true})

  function closeDataListContextMenu() {
    dataListContextMenu.hidden = true
    delete dataListContextMenu.dataset.context
    delete dataListContextMenu.dataset.rowKey
    delete dataListContextMenu.dataset.columnKey
  }

  function positionDataListContextMenu(x, y) {
    const rect = dataListContextMenu.getBoundingClientRect()
    const maxX = window.innerWidth - rect.width - 8
    const maxY = window.innerHeight - rect.height - 8
    dataListContextMenu.style.left = `${Math.max(8, Math.min(x, maxX))}px`
    dataListContextMenu.style.top = `${Math.max(8, Math.min(y, maxY))}px`
  }

  function openDataListContextMenu(x, y, innerHtml, context, rowKey = '', columnKey = '') {
    dataListContextMenu.innerHTML = innerHtml
    dataListContextMenu.dataset.context = context
    if (rowKey) dataListContextMenu.dataset.rowKey = rowKey
    else delete dataListContextMenu.dataset.rowKey
    if (columnKey) dataListContextMenu.dataset.columnKey = columnKey
    else delete dataListContextMenu.dataset.columnKey
    dataListContextMenu.hidden = false
    positionDataListContextMenu(x, y)
    dataListContextMenu
      .querySelector('[role="menuitem"], button')
      ?.focus({preventScroll: true})
  }

  const copyTextToClipboard = text => copyValueToClipboard(text, {toast, locale: uiLocale})

  const sharedMenuDeps = {t, encodeHtml, dataListIcon}

  function renderDataListColumnHeaderMenu(context, column) {
    const listState = getDataListState()[context]
    return renderSharedDataListColumnHeaderMenu(DATA_LIST_CONFIG[context], column, listState, sharedMenuDeps)
  }

  function applyDataListColumnHeaderAction(context, columnKey, action) {
    const listState = getDataListState()[context]
    const config = DATA_LIST_CONFIG[context]
    const result = applySharedDataListColumnHeaderAction(listState, config, columnKey, action)
    if (!result) return
    if (result.dirty) computeDataListLayoutDirty(listState)
    refreshDataListForContext(context)
  }

  document.addEventListener('contextmenu', event => {
    const header = event.target.closest('th[data-col]')
    if (header) {
      const canvas = event.target.closest('[data-data-list]')
      if (!canvas) return
      const context = canvas.dataset.dataList
      const config = DATA_LIST_CONFIG[context]
      const column = config.columns.find(item => item.key === header.dataset.col)
      if (!column) return
      event.preventDefault()
      openDataListContextMenu(
        event.clientX,
        event.clientY,
        renderDataListColumnHeaderMenu(context, column),
        context,
        '',
        column.key
      )
      return
    }
    const rowEl = event.target.closest('[data-list-row-key]')
    const canvas = event.target.closest('[data-data-list]')
    if (!canvas || !rowEl) return
    const context = canvas.dataset.dataList
    const listState = getDataListState()[context]
    const config = DATA_LIST_CONFIG[context]
    const key = rowEl.dataset.listRowKey

    const value = copyableValue(context, event.target)
    const copyEntry = value
      ? `<button type="button" role="menuitem" data-context-copy="${encodeHtml(value)}">${dataListIcon('i-doc', 13)} ${t('Copy value', 'Copy value')}</button>`
      : ''
    const withCopy = actions => [copyEntry, actions].filter(Boolean).join('<div class="data-menu-separator"></div>')

    if (listState.selected.size > 1 && listState.selected.has(key)) {
      event.preventDefault()
      const actions = renderDataListSelectionActions(config, listState)
      openDataListContextMenu(event.clientX, event.clientY, withCopy(actions), context)
      return
    }

    let rowActionsHtml = ''
    // A POS list without a row menu has no record actions, only the value to copy.
    if (config.rowMenu || config.contextMenu || !DATA_LIST_COPY_ANY.has(context)) {
      // A list with its own row menu is fed by its page, so its rows are in the list state.
      const rows = config.rowMenu || config.contextMenu ? listState.sourceRows : config.rows
      const row = rows.find(record => String(record[config.key]) === key)
      if (!row) return
      const view = config.contextMenu ? 'context' : rowEl.closest('.data-kanban-card') ? 'kanban' : listState.view
      rowActionsHtml = rowMenuItems(context, row, view)
    }
    const items = withCopy(rowActionsHtml)
    // With nothing to offer, the browser's own menu stays.
    if (!items) return
    event.preventDefault()
    openDataListContextMenu(event.clientX, event.clientY, items, context, key)
  })

  dataListContextMenu.addEventListener('click', event => {
    const copy = event.target.closest('[data-context-copy]')
    if (copy) {
      copyTextToClipboard(copy.dataset.contextCopy)
      closeDataListContextMenu()
      return
    }
    const rowAction = event.target.closest('[data-list-row-action]')
    if (rowAction) {
      const context = dataListContextMenu.dataset.context
      // Closing empties the menu, so the button takes its row's key with it.
      rowAction.dataset.listRowKey = dataListContextMenu.dataset.rowKey ?? ''
      closeDataListContextMenu()
      if (context) applyDataListRowAction(context, rowAction)
      return
    }
    const toolbarAction = event.target.closest('[data-list-action]')
    if (toolbarAction) {
      const context = dataListContextMenu.dataset.context
      const listState = context && getDataListState()[context]
      const selectedKey = listState ? [...listState.selected][0] : ''
      closeDataListContextMenu()
      if (context) {
        const command = toolbarAction.dataset.listAction
        const handled = applyDataListToolbarCommand(context, command, selectedKey)
        if (!handled)
          document.dispatchEvent(new CustomEvent('data-list:selection-action', {detail: {context, command}}))
      }
      return
    }
    const columnAction = event.target.closest('[data-context-column-action]')
    if (columnAction && !columnAction.disabled) {
      const context = dataListContextMenu.dataset.context
      const columnKey = dataListContextMenu.dataset.columnKey
      const action = columnAction.dataset.contextColumnAction
      closeDataListContextMenu()
      if (context && columnKey) applyDataListColumnHeaderAction(context, columnKey, action)
    }
  })

  document.addEventListener('click', event => {
    if (!dataListContextMenu.hidden && !dataListContextMenu.contains(event.target))
      closeDataListContextMenu()
  })

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !dataListContextMenu.hidden) closeDataListContextMenu()
  })

  window.addEventListener('scroll', closeDataListContextMenu, true)

  window.addEventListener('resize', closeDataListContextMenu)

  return {}
}
