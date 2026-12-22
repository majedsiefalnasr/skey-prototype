// Data-list orchestrator (renderDataList/wireDataList) and toolbar/filter-
// editor renderers — moved out of concepts/app/legacy-app.js as part of
// Task 6, plus the `createDataList` factory the brief names as this
// component's public surface.
//
// Scope note (see task-6-report.md for the full history): renderDataList
// and wireDataList are the two orchestrators that assemble every other
// already-extracted piece (statistics.js, charts.js, views.js, menus.js)
// plus a handful of pieces that are genuinely still page-owned — the
// custom-filter/export dialogs, the Kanban board/drag-drop policy, and
// quick-view — because they reach page-level singleton DOM (#save-filter-
// scrim, #geo-filter-scrim, #data-export-scrim) or hardcode invoice-only
// fields with no config-declared generalization to lean on (see checkpoint
// 3's Kanban note). Those stay callbacks supplied through `deps`, exactly
// like views.js/menus.js's presentation `deps` bundle — this module never
// imports a customer/invoice controller directly.
//
// createDataList({context,root,footer,config,rows,locale,actions,storage})
// is the brief's required public factory. Per the report's lowest-risk
// continuation plan, it builds and OWNS what used to be the global,
// context-keyed dataListState[context]/dataListModels[context] pair as an
// internal `listState`/`model` pair private to this instance's closure —
// legacy-app.js's ~150 external call sites that still read
// `dataListState[context]` keep working because legacy-app.js populates
// that global FROM each instance's `getState()` at construction time (see
// legacy-app.js's own createDataList call sites), rather than this module
// re-introducing a global itself.

import {uiLocale} from '../../core/locale.js'
import {changedStateKeys, fadeStateIndicators} from '../../core/state-fade.js'
import {createItemMotionTracker, animateItemChanges} from '../../core/item-motion.js'
import {dockPager, undockPager} from './footer.js'
import {createListModel, DATA_LIST_VALID_VIEWS, isDataListPhone, DATA_LIST_PHONE_QUERY} from './model.js'
import {createListChart} from './charts.js'
import {DATA_MENU_SUMMARY_CLASS, DATA_MENU_POPOVER_CLASS} from './menu-classes.js'
import {CELL_SELECTOR, placeCellStops, setCellStop, stepCellFocus} from './cell-focus.js'
export {DATA_MENU_SUMMARY_CLASS, DATA_MENU_POPOVER_CLASS}

/* Shared literal utility strings for data-list toolbar/menu markup repeated
   across this file, menu-controller.js, menus.js, statistics.js, and
   date-fields.js -- kept as one source of truth so every call site emits an
   identical literal class list for the same element type (see
   tailwind/components.css's header comment on this file's conversion for the
   full selector inventory). */
export const DATA_TOOLBAR_BUTTON_CLASS =
  'inline-flex min-h-[32px] items-center gap-1.5 rounded-md border! border-transparent! bg-transparent! px-2 py-1 font-[inherit]! font-semibold! text-dense! text-ink! whitespace-nowrap cursor-pointer hover:bg-[var(--line-2)]! disabled:cursor-not-allowed disabled:text-muted! disabled:opacity-55 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--accent)]'
/* .data-menu[open] > summary/.data-page-manage[open] > summary's "open"
   background is a parent-[open]-attribute-to-child selector relationship
   (see tailwind/components.css) -- not expressible as a literal utility on
   the summary itself, since the [open] attribute lives on the ancestor
   <details>, not on this element. */
export const DATA_FILTER_CHIP_CLASS =
  'data-filter-chip inline-flex min-h-[28px] items-center gap-1.5 rounded-md bg-[var(--line-2)] px-2 py-1 text-xs font-semibold text-ink'
export const DATA_FILTER_OPTION_CLASS =
  'flex w-full min-h-[32px] items-center gap-2 rounded-md border-0 bg-transparent px-2 py-1.5 text-start font-[inherit] text-dense text-ink cursor-pointer hover:bg-[var(--line-2)] focus-visible:bg-[var(--line-2)] focus-visible:outline-none aria-selected:font-semibold aria-selected:text-accent [&_svg]:ms-auto'

/**
 * @param {object} config
 * @param {object} listState
 */
export function renderDataListFilterButtons(config, listState, deps) {
  const {t, dataListIcon, encodeHtml} = deps
  const builtIn = config.filters
    .map(
      filter =>
        `<button type="button" role="menuitemradio" data-list-filter="${encodeHtml(filter.key)}" aria-checked="${filter.key === listState.filter && !listState.activeCustomFilterId}">${dataListIcon(filter.icon)}<span>${encodeHtml(t(filter.label))}</span>${filter.key === listState.filter && !listState.activeCustomFilterId ? dataListIcon('i-check', 13) : ''}</button>`
    )
    .join('')
  if (!listState.customFilters.length) return builtIn
  const customButton = custom => {
      const active = custom.id === listState.activeCustomFilterId
      return `<button type="button" role="menuitemradio" data-list-custom-filter-apply="${encodeHtml(custom.id)}" aria-checked="${active}">${dataListIcon(custom.icon || 'i-eye')}<span class="truncate">${encodeHtml(custom.name)}</span>${active ? dataListIcon('i-check', 13) : ''}</button>`
    }
  const visibleCustomButtons = listState.customFilters.slice(0, 5).map(customButton).join('')
  const overflowFilters = listState.customFilters.slice(5)
  const overflowMenu = overflowFilters.length
    ? `<details class="data-menu data-manage-submenu data-list-custom-filter-overflow relative"><summary class="flex w-full min-h-[32px] items-center gap-2 rounded-md px-2 py-1.5 text-dense font-normal whitespace-normal text-ink cursor-pointer list-none [&::-webkit-details-marker]:hidden [&_svg:last-child]:ms-auto [&_svg:last-child]:text-muted rtl:[&_svg:last-child]:scale-x-[-1]">${dataListIcon('i-dots', 14)}<span>More filters…</span>${dataListIcon('i-next', 10)}</summary><div class="${DATA_MENU_POPOVER_CLASS} min-w-[180px] gap-0.5" role="menu">${overflowFilters.map(customButton).join('')}</div></details>`
    : ''
  return `${builtIn}<hr class="data-menu-separator col-span-full w-full my-0.5 h-px border-none bg-line">
    <div class="data-manage-group-label px-2 pt-1.5 pb-1 text-xs font-bold text-muted">${t('Custom filters', 'Custom filters')}</div>
    ${visibleCustomButtons}${overflowMenu}<hr class="data-menu-separator col-span-full w-full my-0.5 h-px border-none bg-line">
    <button type="button" role="menuitem" data-list-manage-filters>${dataListIcon('i-sliders', 14)}<span>${t('Manage filters…', 'Manage filters…')}</span></button>`
}

export function renderDataListColumnControls(config, listState, deps) {
  const {t, encodeHtml} = deps
  return listState.columnOrder
    .map(key => config.columns.find(column => column.key === key))
    .filter(Boolean)
    .map(
      column =>
        `<label><input type="checkbox" data-list-column="${encodeHtml(column.key)}"${listState.hiddenColumns.has(column.key) ? '' : ' checked'}><span>${encodeHtml(t(column.label))}</span></label>`
    )
    .join('')
}

export function renderDataListFieldChoices(config, listState, deps) {
  const {t, dataListIcon, encodeHtml} = deps
  const activeKeys = new Set(listState.fieldFilters.map(filter => filter.key))
  const available = config.filterFields.filter(field => !activeKeys.has(field.key))
  if (!available.length)
    return `<span class="data-menu-empty">${t('All available filters are applied.', 'All available filters are applied.')}</span>`
  return available
    .map(
      field =>
        `<button type="button" role="menuitem" data-list-add-filter="${encodeHtml(field.key)}">${dataListIcon(field.icon)}<span>${encodeHtml(t(field.label))}</span></button>`
    )
    .join('')
}

export function renderDataListFilterEditor(config, filter, deps) {
  const {
    t,
    dataListIcon,
    encodeHtml,
    DATA_FILTER_OPERATORS,
    dataFilterOptionLabel,
    dataFilterOptionValue,
    dateFilterLabel,
    renderDataListDatePresetOptions,
  } = deps
  const field = config.filterFields.find(item => item.key === filter.key)
  if (!field) return ''
  const operator =
    DATA_FILTER_OPERATORS.find(item => item.key === filter.operator) || DATA_FILTER_OPERATORS[0]
  const valueLabel = field.options
    ? t(
        String(
          dataFilterOptionLabel(
            field.options.find(option => dataFilterOptionValue(option) === filter.value) ||
              filter.value
          )
        )
      )
    : filter.value
  const removeButton = `<button type="button" class="grid size-[18px] place-items-center rounded p-0 border-0 bg-transparent text-inherit cursor-pointer" data-list-remove-field-filter="${encodeHtml(field.key)}" aria-label="${t('Remove', 'Remove')} ${encodeHtml(t(field.label))} ${t('filter', 'filter')}">${dataListIcon('i-x', 12)}</button>`
  const filterChipClass = DATA_FILTER_CHIP_CLASS
  if (field.type === 'select') {
    const options = field.options
      .map(option => {
        const optionValue = String(dataFilterOptionValue(option))
        const isSelected = optionValue === filter.value
        return `<button class="${DATA_FILTER_OPTION_CLASS}" type="button" role="option" aria-selected="${isSelected}" data-list-filter-select-option="${encodeHtml(field.key)}" data-value="${encodeHtml(optionValue)}">${encodeHtml(t(String(dataFilterOptionLabel(option))))}${isSelected ? dataListIcon('i-check', 13) : ''}</button>`
      })
      .join('')
    return `<span class="${filterChipClass}"><details class="data-menu data-filter-editor data-list-filter-editor relative min-w-0" data-filter-editor-key="${encodeHtml(field.key)}"><summary class="flex min-w-0 items-center gap-1.5 whitespace-nowrap min-h-0! rounded-none! border-0! bg-transparent! p-0! text-[inherit]! hover:bg-transparent! [&::-webkit-details-marker]:hidden">${dataListIcon(field.icon)}<strong>${encodeHtml(t(field.label))}:</strong><span class="data-filter-value overflow-hidden text-ellipsis text-accent">${encodeHtml(valueLabel || t('Choose value', 'Choose value'))}</span></summary><div class="${DATA_MENU_POPOVER_CLASS} data-filter-select-popover min-w-[min(220px,calc(100vw-16px))] p-1" role="listbox" aria-label="${encodeHtml(t(field.label))} ${t('filter value', 'filter value')}">${options}</div></details>${removeButton}</span>`
  }
  if (field.type === 'date') {
    const chipLabel = dateFilterLabel(filter)
    return `<span class="${filterChipClass}"><details class="data-menu data-filter-editor data-list-filter-editor relative min-w-0" data-filter-editor-key="${encodeHtml(field.key)}"><summary class="flex min-w-0 items-center gap-1.5 whitespace-nowrap min-h-0! rounded-none! border-0! bg-transparent! p-0! text-[inherit]! hover:bg-transparent! [&::-webkit-details-marker]:hidden">${dataListIcon(field.icon)}<strong>${encodeHtml(t(field.label))}:</strong><span class="data-filter-value overflow-hidden text-ellipsis text-accent">${encodeHtml(chipLabel)}</span></summary><div class="${DATA_MENU_POPOVER_CLASS} data-filter-date-popover min-w-[min(220px,calc(100vw-16px))] p-1">${renderDataListDatePresetOptions(field, filter)}</div></details>${removeButton}</span>`
  }
  const input = `<input type="text" class="w-full min-h-[36px] rounded-md border border-line bg-surface px-2 py-1.5 font-[inherit] text-ink" data-list-filter-value="${encodeHtml(field.key)}" value="${encodeHtml(filter.value)}" placeholder="${t('Enter', 'Enter')} ${encodeHtml(t(field.label).toLowerCase())}" aria-label="${encodeHtml(t(field.label))} ${t('filter value', 'filter value')}">`
  const operators = `<div class="data-filter-operators mb-1.5 flex flex-nowrap gap-1 overflow-x-auto">${DATA_FILTER_OPERATORS.map(
    item =>
      `<button type="button" class="flex-none w-auto min-h-[28px] whitespace-nowrap px-2 py-1 aria-pressed:bg-[var(--line-2)] aria-pressed:font-bold" data-list-filter-operator="${encodeHtml(item.key)}" data-list-filter-key="${encodeHtml(field.key)}" aria-pressed="${item.key === filter.operator}">${encodeHtml(t(item.label))}</button>`
  ).join('')}</div>`
  return `<span class="${filterChipClass}"><details class="data-menu data-filter-editor data-list-filter-editor relative min-w-0" data-filter-editor-key="${encodeHtml(field.key)}"><summary class="flex min-w-0 items-center gap-1.5 whitespace-nowrap min-h-0! rounded-none! border-0! bg-transparent! p-0! text-[inherit]! hover:bg-transparent! [&::-webkit-details-marker]:hidden">${dataListIcon(field.icon)}<strong>${encodeHtml(t(field.label))}:</strong><span class="data-filter-value overflow-hidden text-ellipsis text-accent">${encodeHtml(`${t(operator.label)} ${valueLabel || '…'}`)}</span></summary><div class="${DATA_MENU_POPOVER_CLASS} data-filter-editor-popover min-w-[min(260px,calc(100vw-16px))] p-2">${operators}${input}</div></details>${removeButton}</span>`
}

export function renderDataListSelectionActions(config, listState, deps, {phone = false} = {}) {
  const {t, dataListIcon, encodeHtml: encode = value => value} = deps
  const selectedCount = listState.selected.size
  if (!selectedCount) return ''
  if (config.selectionActions) {
    const actions = typeof config.selectionActions === 'function' ? config.selectionActions(listState) : config.selectionActions
    const selectedRows = (config.rows || listState.sourceRows || []).filter(row => listState.selected.has(String(row[config.key])))
    return actions
      .filter(action => typeof action.eligible !== 'function' || selectedRows.some(row => action.eligible(row, listState)))
      .map(action =>
        `<button class="data-toolbar-button ${DATA_TOOLBAR_BUTTON_CLASS}" type="button" data-list-action="${encode(action.command)}">${dataListIcon(action.icon)} ${encode(t(action.label))}</button>`
      )
      .join('')
  }
  const singleRecordActions =
    selectedCount === 1
      ? `<button class="data-toolbar-button ${DATA_TOOLBAR_BUTTON_CLASS}" type="button" data-list-action="display">${dataListIcon('i-eye')} ${t('Display', 'Display')}</button><button class="data-toolbar-button ${DATA_TOOLBAR_BUTTON_CLASS}" type="button" data-list-action="modify">${dataListIcon('i-edit')} ${t('Modify')}</button>`
      : ''
  const statusActions = config.supportsActivateDeactivate
    ? `<button class="data-toolbar-button ${DATA_TOOLBAR_BUTTON_CLASS}" type="button" data-list-action="activate">${dataListIcon('i-check')} ${t('Activate')}</button><button class="data-toolbar-button ${DATA_TOOLBAR_BUTTON_CLASS}" type="button" data-list-action="deactivate">${dataListIcon('i-archive')} ${t('Deactivate')}</button>`
    : ''
  const chartAction = `<button class="data-toolbar-button ${DATA_TOOLBAR_BUTTON_CLASS}" type="button" data-list-action="chart" aria-pressed="${listState.chartVisible}" hidden>${dataListIcon('i-chart')} ${t('Chart', 'Chart')}</button>`
  const deleteAction = `<button class="data-toolbar-button ${DATA_TOOLBAR_BUTTON_CLASS} danger text-[var(--danger)]" type="button" data-list-action="delete">${dataListIcon('i-trash')} ${t('Delete', 'Delete')}</button>`
  if (!phone) return `${singleRecordActions}${statusActions}${chartAction}${deleteAction}`
  // On a phone the one primary action (Modify, for a single record) stays in the bar and the
  // rest move into a "…" menu. Delete is never promoted out of the menu.
  const modifyAction =
    selectedCount === 1
      ? `<button class="data-toolbar-button ${DATA_TOOLBAR_BUTTON_CLASS}" type="button" data-list-action="modify">${dataListIcon('i-edit')} ${t('Modify')}</button>`
      : ''
  const displayAction =
    selectedCount === 1
      ? `<button class="data-toolbar-button ${DATA_TOOLBAR_BUTTON_CLASS}" type="button" data-list-action="display">${dataListIcon('i-eye')} ${t('Display', 'Display')}</button>`
      : ''
  return `${modifyAction}<details class="data-menu data-selection-more relative"><summary class="${DATA_MENU_SUMMARY_CLASS}" aria-label="${t('More actions', 'More actions')}" title="${t('More actions', 'More actions')}">${dataListIcon('i-dots')}</summary><div class="${DATA_MENU_POPOVER_CLASS}" role="menu">${displayAction}${statusActions}${chartAction}${deleteAction}</div></details>`
}

export function dataListFilterCount(listState) {
  return (
    (listState.filter !== 'all' ? 1 : 0) +
    listState.fieldFilters.length +
    (listState.advanced ? 1 : 0)
  )
}

export function dataListViewPresentation(view) {
  if (view === 'cards') return {icon: 'i-panel', label: 'Cards'}
  if (view === 'kanban') return {icon: 'i-flow', label: 'Kanban'}
  if (view === 'responsive') return {icon: 'i-panel', label: 'Compact'}
  if (view === 'adaptive') return {icon: 'i-panel', label: 'Adaptive'}
  return {icon: 'i-grid', label: 'List'}
}

/**
 * The view switcher (List/Compact/Adaptive/Cards/Kanban). Which options
 * it offers is decided by the context's entry in model.js's
 * DATA_LIST_VALID_VIEWS — a context declares a view by adding it there,
 * not by special-casing this menu, so the menu can never offer a view the
 * context cannot render (Journal Entry gains Compact that way while
 * staying list/responsive only).
 * @param {string} context
 * @param {object} config
 * @param {object} listState
 */
export function renderDataListViewMenu(context, config, listState, deps, {nested = false} = {}) {
  const {t, dataListIcon} = deps
  const validViews = DATA_LIST_VALID_VIEWS[context] || ['list']
  const current = dataListViewPresentation(listState.view)
  const option = (view, icon, label) =>
    validViews.includes(view)
      ? `<button type="button" role="menuitemradio" data-list-view="${view}" aria-checked="${listState.view === view}"${view === 'kanban' && !config.supportsKanban ? ' hidden' : ''}>${dataListIcon(icon)} ${t(label)}${listState.view === view ? dataListIcon('i-check', 13) : ''}</button>`
      : ''
  return `<details class="${nested ? 'data-menu relative' : 'data-menu end relative [.rfoot_&]:ms-auto! [.rfoot_&]:flex [.rfoot_&]:gap-2 [.jbar_&]:ms-auto! [.guard_.gf_&]:ms-auto! [.guard_.gf_&]:flex [.guard_.gf_&]:flex-wrap [.guard_.gf_&]:justify-end [.guard_.gf_&]:gap-2 [.d2_.crow_&]:ms-auto! [.d2_.crow_&]:flex [.d2_.crow_&]:items-center [.d2_.crow_&]:gap-2 [.d3_.fbar_&]:ms-auto! [.d3_.fbar_&]:flex [.d3_.fbar_&]:gap-2 [.d4_.top_&]:ms-auto! [.d4_.top_&]:flex [.d4_.top_&]:items-center [.d4_.top_&]:gap-2 [.customer-record-footer_&]:ms-auto! [.customer-record-footer_&]:flex [.customer-record-footer_&]:gap-1.5'}" data-list-view-switcher><summary class="${DATA_MENU_SUMMARY_CLASS}" data-testid="list-view-summary">${dataListIcon(current.icon)}<span class="data-toolbar-label-text max-legacy-620:sr-only">${t(current.label)}</span>${dataListIcon('i-caret', 11)}</summary><div class="${DATA_MENU_POPOVER_CLASS}" role="menu">${option('list', 'i-grid', 'List view')}${option('responsive', 'i-panel', 'Compact view')}${option('adaptive', 'i-panel', 'Adaptive view')}${option('cards', 'i-panel', 'Cards view')}${config.supportsKanban ? option('kanban', 'i-flow', 'Kanban view') : ''}</div></details>`
}

export function renderDataListToolbar(context, config, listState, deps) {
  const {t, dataListIcon, encodeHtml} = deps
  const tableView = ['list', 'responsive'].includes(listState.view)
  const isAdaptive = listState.view === 'adaptive'
  const activeFilter =
    config.filters.find(filter => filter.key === listState.filter) || config.filters[0]
  const activeCustomFilter = listState.customFilters.find(
    custom => custom.id === listState.activeCustomFilterId
  )
  const filterButtons = renderDataListFilterButtons(config, listState, deps)
  const columnControls = renderDataListColumnControls(config, listState, deps)
  const isUnsaved =
    Boolean(listState.fieldFilters.length || listState.advanced) && !activeCustomFilter
  const filterEditors = listState.fieldFilters
    .map(filter => renderDataListFilterEditor(config, filter, deps))
    .join('')
  const selectedCount = listState.selected.size
  const phone = isDataListPhone()
  // A list that sets `phoneToolbarMenu` keeps only the status menu, search and its primary action in
  // the bar on a phone; Filter, Columns, Group by and the view menu join the one "…" menu (#201).
  // Modal filtering keeps its Filters button, which is the only way to reach the status there.
  const phoneMenu = phone && Boolean(config.phoneToolbarMenu)
  const selectionActions = renderDataListSelectionActions(config, listState, deps, {phone})
  const filterCount = dataListFilterCount(listState)
  const clearFilterButton = filterCount
    ? `<button class="data-toolbar-button ${DATA_TOOLBAR_BUTTON_CLASS}" type="button" data-list-clear-filter aria-label="${t('Clear all filters', 'Clear all filters')}">${dataListIcon('i-x')} ${t('Clear filter', 'Clear filter')}</button>`
    : ''
  if (selectedCount)
    return `<div class="data-list-toolbar data-selection-toolbar flex min-h-[46px] flex-wrap items-center justify-between gap-2 px-2 py-1.5 border-[var(--accent-line)]" role="toolbar" aria-label="${t('Selected', 'Selected')} ${encodeHtml(config.label)} ${t('actions', 'actions')}">
      <div class="data-toolbar-cluster data-selection-actions flex min-w-0 [flex:1_1_auto] flex-wrap items-center gap-1.5">
        <span class="data-selection-count inline-flex min-h-[30px] items-center gap-1.5 rounded-md bg-[var(--accent-soft)] px-2 py-1 text-dense font-bold" aria-live="polite"><b class="grid min-w-5 h-5 place-items-center rounded-full bg-[var(--line-2)] text-xs">${selectedCount}</b> ${t('selected', 'selected')}</span>
        ${selectionActions}
      </div>
      <button class="data-toolbar-button ${DATA_TOOLBAR_BUTTON_CLASS} data-clear-selection ms-auto${phone ? ' min-w-11 min-h-11 justify-center' : ''}" type="button" data-list-clear-selection${phone ? ` aria-label="${t('Clear selection', 'Clear selection')}" title="${t('Clear selection', 'Clear selection')}"` : ''}>${dataListIcon('i-x')}${phone ? '' : ` ${t('Clear selection', 'Clear selection')}`}</button>
    </div>
    `
  // config.noRowActions tables keep the field-based "+ Filter" and skip
  // saved views, unless config.savedViews asks for them (the POS lists). A
  // quick-filter dropdown is added only when the config actually has more than
  // one filter (Notifications: All / Unread / Read).
  const quickFilterMenu =
    config.filters.length > 1 && !config.filterChips
      ? `<details class="data-menu relative"><summary class="${DATA_MENU_SUMMARY_CLASS}">${dataListIcon(activeFilter.icon)}<span>${encodeHtml(t(activeFilter.label))}</span>${dataListIcon('i-caret', 11)}</summary><div class="${DATA_MENU_POPOVER_CLASS}" role="menu">${filterButtons}</div></details>`
      : ''
  const unreadToggle =
    context === 'notifications'
      ? `<span class="data-toolbar-separator w-px h-6 mx-0.5 bg-line" aria-hidden="true"></span><label class="inline-flex items-center gap-1.5 min-h-8" for="notifications-page-unread-only"><span class="switch relative inline-flex h-[var(--ds-switch-height)] w-[var(--ds-switch-width)] flex-none"><input class="peer absolute inset-0 m-0 cursor-pointer opacity-0" id="notifications-page-unread-only" type="checkbox"${listState.unreadOnly ? ' checked' : ''} aria-label="${encodeHtml(t('Only show unread', 'Only show unread'))}" /><span class="pointer-events-none absolute inset-0 rounded-full bg-line transition-[background] duration-[150ms] before:absolute before:start-0.5 before:top-0.5 before:size-[var(--ds-switch-thumb-size)] before:rounded-full before:bg-inverse before:transition-[translate] before:duration-[150ms] [:where(html[data-motion=reduced])_&]:before:duration-0 before:content-[''] peer-checked:bg-accent peer-checked:before:translate-x-[var(--ds-switch-thumb-travel)] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--focus)] rtl:peer-checked:before:-translate-x-[var(--ds-switch-thumb-travel)]"></span></span><span class="text-xs text-muted">${encodeHtml(t('Only show unread', 'Only show unread'))}</span></label>`
      : ''
  // On a phone these four stay out of the bar and join the "…" menu (#198).
  const deleteFilterButton = activeCustomFilter
    ? `<button class="data-toolbar-button ${DATA_TOOLBAR_BUTTON_CLASS}" type="button" data-list-custom-filter-delete="${encodeHtml(activeCustomFilter.id)}">${dataListIcon('i-trash')} ${t('Delete filter', 'Delete filter')}</button>`
    : ''
  const saveFilterButton = isUnsaved
    ? `<button class="data-toolbar-button ${DATA_TOOLBAR_BUTTON_CLASS}" type="button" data-list-save-view>${dataListIcon('i-save')} ${t('Save filter', 'Save filter')}</button>`
    : ''
  const saveLayoutButton = listState.layoutDirty
    ? `<button class="data-toolbar-button ${DATA_TOOLBAR_BUTTON_CLASS} is-active text-accent-selected-ink bg-[var(--accent-soft)]" type="button" data-list-save-layout>${dataListIcon('i-save')} ${t('Save layout', 'Save layout')}</button>`
    : ''
  const phoneOverflow = phone ? `${saveFilterButton}${clearFilterButton}${deleteFilterButton}${saveLayoutButton}` : ''
  const addFilterMenu = `<details class="data-menu relative" data-list-filter-menu><summary class="${DATA_MENU_SUMMARY_CLASS}">${dataListIcon('i-plus')}<span>${t('Filter', 'Filter')}</span></summary><div class="${DATA_MENU_POPOVER_CLASS}" role="menu">${renderDataListFieldChoices(config, listState, deps)}</div></details>`
  const plainFilters = config.noRowActions && !config.savedViews
  const filterCluster = plainFilters
    ? `${quickFilterMenu}<details class="data-menu relative"><summary class="${DATA_MENU_SUMMARY_CLASS}">${dataListIcon('i-plus')}<span>${t('Filter', 'Filter')}</span></summary><div class="${DATA_MENU_POPOVER_CLASS}" role="menu">${renderDataListFieldChoices(config, listState, deps)}</div></details>
      ${filterEditors}
      ${phone ? '' : clearFilterButton}
      ${unreadToggle}`
    : listState.filterMode === 'modal'
      ? `<button class="data-toolbar-button ${DATA_TOOLBAR_BUTTON_CLASS}" type="button" data-list-open-filters aria-haspopup="dialog">${dataListIcon('i-filter')}<span>${filterCount ? `${t('Filters', 'Filters')} (${filterCount})` : t('Filters', 'Filters')}</span></button>
      ${phone ? '' : clearFilterButton}`
      : `<details class="data-menu relative"><summary class="${DATA_MENU_SUMMARY_CLASS}">${dataListIcon(activeCustomFilter ? activeCustomFilter.icon || 'i-eye' : isUnsaved ? 'i-doc' : activeFilter.icon)}<span>${activeCustomFilter ? encodeHtml(activeCustomFilter.name) : isUnsaved ? t('Unsaved view', 'Unsaved view') : encodeHtml(t(activeFilter.label))}</span>${dataListIcon('i-caret', 11)}</summary><div class="${DATA_MENU_POPOVER_CLASS}" role="menu">${filterButtons}</div></details>
      ${filterEditors}
      ${listState.advanced ? `<span class="${DATA_FILTER_CHIP_CLASS}">${t('Advanced filters', 'Advanced filters')}<button type="button" class="grid size-[18px] place-items-center rounded p-0 border-0 bg-transparent text-inherit cursor-pointer" data-list-clear-advanced aria-label="${t('Clear advanced filters', 'Clear advanced filters')}">${dataListIcon('i-x', 12)}</button></span>` : ''}
      ${phoneMenu ? '' : addFilterMenu}
      ${phone ? '' : clearFilterButton}
      ${phone ? '' : deleteFilterButton}
      ${phone ? '' : saveFilterButton}`
  const printButton = `<button class="data-toolbar-button ${DATA_TOOLBAR_BUTTON_CLASS}" type="button" data-list-action="print" hidden>${dataListIcon('i-print')}<span>${isAdaptive ? t('Print record', 'Print record') : t('Print list', 'Print list')}</span></button>`
  const chartButton = isAdaptive
    ? ''
    : `<button class="data-toolbar-button ${DATA_TOOLBAR_BUTTON_CLASS}" type="button" data-list-action="chart" aria-pressed="${listState.chartVisible}" hidden>${dataListIcon('i-chart')}<span>${t('Chart', 'Chart')}</span></button>`
  // Group by has nothing meaningful to group a flat reference list by, so it
  // goes with the saved views.
  const groupTrigger =
    tableView && !isAdaptive && !plainFilters
      ? deps.renderDataListGroupTrigger(config, listState)
      : ''
  const columnsMenu = (nested = false) => listState.view === 'list' && !isAdaptive ? `<details class="${nested ? 'data-menu relative' : 'data-menu end relative [.rfoot_&]:ms-auto! [.rfoot_&]:flex [.rfoot_&]:gap-2 [.jbar_&]:ms-auto! [.guard_.gf_&]:ms-auto! [.guard_.gf_&]:flex [.guard_.gf_&]:flex-wrap [.guard_.gf_&]:justify-end [.guard_.gf_&]:gap-2 [.d2_.crow_&]:ms-auto! [.d2_.crow_&]:flex [.d2_.crow_&]:items-center [.d2_.crow_&]:gap-2 [.d3_.fbar_&]:ms-auto! [.d3_.fbar_&]:flex [.d3_.fbar_&]:gap-2 [.d4_.top_&]:ms-auto! [.d4_.top_&]:flex [.d4_.top_&]:items-center [.d4_.top_&]:gap-2 [.customer-record-footer_&]:ms-auto! [.customer-record-footer_&]:flex [.customer-record-footer_&]:gap-1.5'}" data-list-columns-menu><summary class="${DATA_MENU_SUMMARY_CLASS}">${dataListIcon('i-sliders')}<span class="data-toolbar-label-text max-legacy-620:sr-only">${t('Columns', 'Columns')}</span>${dataListIcon('i-caret', 10)}</summary><div class="${DATA_MENU_POPOVER_CLASS}" role="group" aria-label="${t('Visible columns', 'Visible columns')}">${columnControls}</div></details>` : ''
  const viewMenu = (nested = false) => (DATA_LIST_VALID_VIEWS[context] || ['list']).length > 1
    ? renderDataListViewMenu(context, config, listState, deps, {nested})
    : ''
  const phoneBarItems = phoneMenu ? `${addFilterMenu}${groupTrigger}${columnsMenu(true)}${viewMenu(true)}` : ''
  const overflowMenu = `<details class="data-menu end data-toolbar-overflow relative hidden max-md:inline-flex [.rfoot_&]:ms-auto! [.rfoot_&]:flex [.rfoot_&]:gap-2 [.jbar_&]:ms-auto! [.guard_.gf_&]:ms-auto! [.guard_.gf_&]:flex [.guard_.gf_&]:flex-wrap [.guard_.gf_&]:justify-end [.guard_.gf_&]:gap-2 [.d2_.crow_&]:ms-auto! [.d2_.crow_&]:flex [.d2_.crow_&]:items-center [.d2_.crow_&]:gap-2 [.d3_.fbar_&]:ms-auto! [.d3_.fbar_&]:flex [.d3_.fbar_&]:gap-2 [.d4_.top_&]:ms-auto! [.d4_.top_&]:flex [.d4_.top_&]:items-center [.d4_.top_&]:gap-2 [.customer-record-footer_&]:ms-auto! [.customer-record-footer_&]:flex [.customer-record-footer_&]:gap-1.5"><summary class="${DATA_MENU_SUMMARY_CLASS}" aria-label="${t('More actions', 'More actions')}" title="${t('More actions', 'More actions')}">${dataListIcon('i-dots')}</summary><div class="${DATA_MENU_POPOVER_CLASS}" role="menu">${phoneBarItems}${phoneOverflow}${printButton}${chartButton}${phoneMenu ? '' : groupTrigger}</div></details>`
  return `<div class="data-list-toolbar data-browse-toolbar flex min-h-[46px] flex-wrap items-center gap-2 py-1.5 max-md:items-stretch" role="toolbar" aria-label="${encodeHtml(uiLocale.tr('{noun} table controls', {noun: uiLocale.t(config.label)}))}">
    <div class="data-toolbar-cluster data-list-view-controls flex min-w-0 [flex:1_1_auto] flex-wrap items-center gap-1.5">
      ${filterCluster}
      ${phone ? '' : saveLayoutButton}
    </div>
    <div class="data-toolbar-cluster end flex min-w-0 grow flex-wrap items-center justify-end gap-1.5 ms-auto [.rfoot_&]:ms-auto! [.rfoot_&]:flex [.rfoot_&]:gap-2 [.jbar_&]:ms-auto! [.guard_.gf_&]:ms-auto! [.guard_.gf_&]:flex [.guard_.gf_&]:flex-wrap [.guard_.gf_&]:justify-end [.guard_.gf_&]:gap-2 [.d2_.crow_&]:ms-auto! [.d2_.crow_&]:flex [.d2_.crow_&]:items-center [.d2_.crow_&]:gap-2 [.d3_.fbar_&]:ms-auto! [.d3_.fbar_&]:flex [.d3_.fbar_&]:gap-2 [.d4_.top_&]:ms-auto! [.d4_.top_&]:flex [.d4_.top_&]:items-center [.d4_.top_&]:gap-2 [.customer-record-footer_&]:ms-auto! [.customer-record-footer_&]:flex [.customer-record-footer_&]:gap-1.5">
      <label class="data-search relative flex max-w-[260px] flex-1 items-center [&>svg:first-child]:absolute [&>svg:first-child]:start-[var(--ds-space-100)] [&>svg:first-child]:text-muted [&>svg:first-child]:pointer-events-none">${dataListIcon('i-search')}<input type="search" class="w-[clamp(160px,18vw,260px)] grow min-h-[32px] touch:min-h-11 rounded-md border border-line bg-surface py-1 ps-8 pe-8 font-[inherit] text-dense text-ink focus:border-[var(--focus)] focus:outline-none focus:[box-shadow:inset_0_0_0_1px_var(--focus)]" data-list-search value="${encodeHtml(listState.search)}" placeholder="${t('Search', 'Search')} ${encodeHtml(t(config.label))}" aria-label="${t('Search', 'Search')} ${encodeHtml(t(config.label))}"><button class="data-search-clear absolute end-1 grid size-6 place-items-center rounded p-0 border-0 bg-transparent text-muted cursor-pointer" type="button" data-list-search-clear aria-label="${t('Clear search', 'Clear search')}"${listState.search ? '' : ' hidden'}>${dataListIcon('i-x', 12)}</button></label>
      <span class="data-toolbar-separator data-toolbar-optional w-px h-6 mx-0.5 bg-line max-md:hidden" aria-hidden="true"></span>
      <span class="data-toolbar-cluster data-toolbar-inline flex min-w-0 flex-wrap items-center gap-1.5 max-md:hidden">${printButton}${chartButton}${phoneMenu ? '' : groupTrigger}</span>
      ${overflowMenu}
      ${phoneMenu ? '' : columnsMenu()}
      ${phoneMenu ? '' : viewMenu()}
      ${config.toolbarAction ? `<button type="button" class="lbtn pri touch:min-h-11" data-action="${encodeHtml(config.toolbarAction.action)}" data-fk="${encodeHtml(config.toolbarAction.focusKey)}">${dataListIcon(config.toolbarAction.icon, 14)}<span>${encodeHtml(t(config.toolbarAction.label))}</span></button>` : ''}
    </div>
  </div>`
}

export function restoreDataListSearchFocus(canvas) {
  const search = canvas.querySelector('[data-list-search]')
  search?.focus({preventScroll: true})
  search?.setSelectionRange(search.value.length, search.value.length)
}

// Where the keyboard is in the toolbar, so crossing the phone width (#201) can put it on the
// matching control: a control that moves into or out of the "…" menu is found by its mark.
const TOOLBAR_FOCUS_MARKS = [
  {name: 'filter', selector: '[data-list-filter-menu]'},
  {name: 'group', selector: '[data-list-group-menu]'},
  {name: 'columns', selector: '[data-list-columns-menu]'},
  {name: 'view', selector: '[data-list-view-switcher]'},
]

function toolbarFocusPlace(canvas, active = document.activeElement) {
  const toolbar = canvas.querySelector('.data-list-toolbar')
  if (!active || !toolbar?.contains(active)) return ''
  if (active.matches('[data-list-search]')) return 'search'
  if (active.dataset.fk) return `fk:${active.dataset.fk}`
  const mark = TOOLBAR_FOCUS_MARKS.find(item => active.closest(item.selector))
  if (mark) return mark.name
  if (active.closest('.data-toolbar-overflow')) return 'overflow'
  return active.closest('.data-list-view-controls') ? 'status' : ''
}

function restoreToolbarFocusPlace(canvas, place) {
  if (place === 'search') return restoreDataListSearchFocus(canvas)
  const toolbar = canvas.querySelector('.data-list-toolbar')
  const visible = selector => [...(toolbar?.querySelectorAll(selector) || [])].find(element => element.checkVisibility())
  if (place.startsWith('fk:')) return visible(`[data-fk="${CSS.escape(place.slice(3))}"]`)?.focus({preventScroll: true})
  if (place === 'status') return visible('.data-list-view-controls summary')?.focus({preventScroll: true})
  const mark = TOOLBAR_FOCUS_MARKS.find(item => item.name === place)
  // On a phone every moved control sits behind "…"; wider, it is back in the bar, else the view menu.
  const target =
    (mark && visible(`${mark.selector} > summary`)) ||
    visible('.data-toolbar-overflow > summary') ||
    visible('[data-list-view-switcher] > summary')
  target?.focus({preventScroll: true})
}

export function restoreDataListFilterFocus(canvas, filterKey, deps) {
  const editor = canvas.querySelector(`[data-filter-editor-key="${CSS.escape(filterKey)}"]`)
  if (!editor) return
  // Redrawn, not opened: the popover does not arrive again.
  const reopen = () => {
    editor.open = true
    editor.querySelector('.data-menu-popover')?.getAnimations?.().forEach(animation => animation.finish())
  }
  const input = editor.querySelector('[data-list-filter-value]')
  if (!input) {
    reopen()
    const dateControl = editor.querySelector(
      '[data-list-date-amount], [data-list-date-unit], [data-list-date-specific], [data-list-date-range-from], [data-list-date-range-to]'
    )
    const selected = editor.querySelector('[role="option"][aria-selected="true"]')
    const option = dateControl || selected || editor.querySelector('[role="option"]')
    option?.focus({preventScroll: true})
    requestAnimationFrame(() => deps.positionDataMenu(editor))
    return
  }
  reopen()
  input.focus({preventScroll: true})
  input.setSelectionRange(input.value.length, input.value.length)
  requestAnimationFrame(() => deps.positionDataMenu(editor))
}

function syncActiveCustomFilter(listState) {
  if (!listState.activeCustomFilterId) return
  const active = listState.customFilters.find(
    custom => custom.id === listState.activeCustomFilterId
  )
  if (!active || !customFilterMatchesFieldFilters(active, listState.fieldFilters))
    listState.activeCustomFilterId = ''
}

/* A custom filter stays "active" (shown by name, offering Delete instead of
   Save) only while the live field filters still match exactly what was
   saved — any edit silently detaches it back to an ordinary unsaved view,
   the same way a saved layout goes dirty the moment a column changes. */
function customFilterMatchesFieldFilters(custom, fieldFilters) {
  if (custom.fieldFilters.length !== fieldFilters.length) return false
  return custom.fieldFilters.every(saved => {
    const live = fieldFilters.find(item => item.key === saved.key)
    return live && live.operator === saved.operator && live.value === saved.value
  })
}

/**
 * The data-list orchestrator. Reads/writes `listState` (this instance's
 * private model state) and `config` (its static DATA_LIST_CONFIG entry),
 * and calls into `deps` for every piece owned elsewhere (statistics,
 * charts, views, menus, the footer pager, and the still page-owned
 * presentation/business callbacks). `footer` is received as a parameter
 * (not queried for internally) per the brief's explicit requirement.
 */
export function renderDataList(
  context,
  listState,
  config,
  footer,
  deps,
  {focusSearch = false, focusFilterKey = '', skipStatsAnimation = false} = {}
) {
  const canvas = listState.canvas
  if (!canvas) return
  syncActiveCustomFilter(listState)
  document.querySelectorAll('body > .data-menu-popover[data-parked]').forEach(popover => {
    if (canvas.contains(popover.__homeParent) || !document.contains(popover.__homeParent))
      popover.remove()
  })
  const filteredRows = deps.dataListRows(context)
  const tableView = ['list', 'responsive'].includes(listState.view)
  const isAdaptive = listState.view === 'adaptive'
  const totalPages = Math.max(1, Math.ceil(filteredRows.length / listState.pageSize))
  if (isAdaptive) {
    if (listState.page > filteredRows.length) listState.page = filteredRows.length
    if (listState.page < 1) listState.page = 1
  } else {
    if (listState.page > totalPages) listState.page = totalPages
    if (listState.page < 1) listState.page = 1
  }
  const pageStart = (listState.page - 1) * listState.pageSize
  const rows = isAdaptive
    ? filteredRows.slice(listState.page - 1, listState.page)
    : tableView
      ? filteredRows.slice(pageStart, pageStart + listState.pageSize)
      : filteredRows
  const standardVisibleColumns = listState.columnOrder
    .map(key => config.columns.find(column => column.key === key))
    .filter(column => column && !listState.hiddenColumns.has(column.key))
  const responsiveColumns = deps.responsiveDataListColumns(
    context,
    listState.responsiveWidth || Math.round(canvas.getBoundingClientRect().width),
    listState
  )
  const visibleColumns =
    listState.view === 'responsive' ? responsiveColumns.visible : standardVisibleColumns
  const overflowColumns = listState.view === 'responsive' ? responsiveColumns.overflow : []
  listState.responsiveSignature = responsiveColumns.visible.map(column => column.key).join('|')
  const visibleKeys = (config.selectable ? filteredRows : rows).map(row => String(row[config.key]))
  const selectedVisible = visibleKeys.filter(key => listState.selected.has(key)).length
  const allSelected = Boolean(visibleKeys.length) && selectedVisible === visibleKeys.length
  const toolbar = renderDataListToolbar(context, config, listState, deps)
  const groupingBar = tableView ? deps.renderDataListGroupingBar(config, listState) : ''
  const responsiveColgroup =
    listState.view === 'responsive'
      ? `<colgroup>${config.noRowActions ? '' : '<col style="width:42px">'}${visibleColumns
          .map(
            column =>
              `<col style="width:${deps.responsiveWidthFor(column.key) || 130}px">`
          )
          .join('')}${config.noRowActions && !config.rowMenu ? '' : '<col style="width:76px">'}</colgroup>`
      : ''
  // `scrollOverflow` (Journal Entry) opts out of the percentage colgroup +
  // fixed layout that keeps noRowActions tables inside their container:
  // those tables then lay out at their natural (auto) width like every
  // row-actions list does, and let their scroll container — the journal
  // dialog's `.dbody` — scroll horizontally instead of squeezing columns.
  const actionlessColgroup = config.noRowActions && !config.scrollOverflow
    ? (() => {
        const widths = [...(config.selectable ? [42] : []), ...visibleColumns.map(column => column.width || deps.responsiveWidthFor(column.key) || 130)]
        const total = widths.reduce((sum, width) => sum + width, 0) - (config.selectable ? 42 : 0)
        return `<colgroup>${widths
          .map((width, index) => `<col style="width:${config.selectable ? index === 0 ? '42px' : `calc((100% - 42px) * ${(width / total).toFixed(6)})` : `${((width / total) * 100).toFixed(3)}%`}">`)
          .join('')}</colgroup>`
      })()
    : ''
  const tableRenderContext = {context, visibleColumns, overflowColumns, config, listState}
  const records =
    listState.view === 'kanban'
      ? deps.renderKanban(context, rows, config, listState)
      : listState.view === 'cards'
        ? deps.renderDataListCards(context, rows, config, listState)
        : isAdaptive
          ? deps.renderDataListAdaptiveRecord(context, rows[0], config, filteredRows.length)
          : (() => {
              // config.noRowActions tables (Screen Parameters' plain
              // reference grid) have nothing to select or act on per row,
              // so the select-all checkbox and "..." header cells are
              // skipped along with their per-row counterparts
              // (views.js's renderDataListRecordRows).
              const selectAllHeader = config.noRowActions && !config.selectable
                ? ''
                : `<th class="data-row-select-cell"><label class="contents touch:grid touch:size-11 touch:cursor-pointer touch:place-items-center"><input class="m-0! size-[15px]! min-h-0! min-w-0! p-0! accent-accent" type="checkbox" data-list-select-all aria-label="${deps.encodeHtml(uiLocale.tr(config.selectable ? 'Select all matching {noun}' : 'Select all visible {noun}', {noun: uiLocale.t(config.label)}))}"${allSelected ? ' checked' : ''}></label></th>`
              const actionsHeader = config.noRowActions && !config.rowMenu
                ? ''
                : `<th class="data-row-actions-cell" aria-label="${deps.encodeHtml(uiLocale.t('Record actions'))}"></th>`
              // Sticky header: `position: sticky` on every `<th>` binds to
              // whichever ancestor actually scrolls vertically (a list
              // page's `.canvas`, or a dialog's `.dbody` — Screen
              // Parameters/Journal Entry), no extra wiring needed per
              // surface. `z-[3]` keeps every header cell above ordinary
              // rows and frozen body cells (`z-index: 2` in components.css),
              // while frozen header intersections remain on top at `4`.
              // components.css paints every header with translucent
              // `--line-2` over opaque `--surface`, so row content cannot
              // show through while the header is stuck.
              //
              // Scroll containment: the table scrolls INSIDE this wrapper on
              // both axes — never pushing the page/canvas sideways, and
              // never scrolling the page vertically past the table. The
              // wrapper is therefore its own scroll container, which is
              // exactly what the sticky `<thead>` (and frozen columns)
              // bind to: header/columns stick to this box, not the page.
              //
              // `max-height` caps the box at the viewport minus the
              // surrounding chrome (topbar, statistics, toolbar, footer),
              // with a floor so short viewports fall back to page scroll
              // instead of a crushed grid. Short tables are untouched
              // (`max-height` never grows) — only tall ones scroll
              // internally. `rounded-[inherit]` keeps the scrollbox inside
              // the shell card's rounded corners.
              //
              // (An earlier revision tried `overflow-x: auto` with
              // `overflow-y: clip` to preserve page-bound stickiness, but
              // Chromium computes that pairing's y-axis to `hidden`,
              // silently rebinding the sticky header to this never-scrolled
              // box — verified live. Full containment is the correct
              // pattern here.)
              const scrollWrapperClass =
                listState.view === 'responsive'
                  ? 'data-table-scroll overflow-x-auto data-table-responsive max-w-full overflow-clip'
                  : 'data-table-scroll overflow-auto rounded-[inherit] max-w-full max-h-[max(280px,calc(100dvh-360px))]'
              return `<div class="${scrollWrapperClass}"><table class="inv-grid ${config.tableClass || ''} borders-${deps.encodeHtml(listState.borderMode)} w-full${config.noRowActions && !config.scrollOverflow ? ' [table-layout:fixed]' : ''} [border-collapse:collapse] [font-size:13px] [&_th]:text-start [&_th]:[padding:var(--ds-space-100)_var(--ds-space-150)] [&_th]:text-muted [&_th]:font-medium [&_th]:[border-bottom:1px_solid_var(--line)] [&_th]:whitespace-nowrap [&_th]:sticky [&_th]:top-0 [&_th]:z-[3] [&_td]:[padding:var(--ds-space-100)_var(--ds-space-150)] [&_td]:[border-bottom:1px_solid_var(--line-2)] [&_td]:text-ink [&_td]:whitespace-nowrap [&_td]:[text-overflow:ellipsis] [&_td]:overflow-hidden [&_td]:[max-width:200px] [&_td[data-wrap]]:whitespace-normal [&_td[data-wrap]]:[min-width:200px] [&_td[data-wrap]]:break-words [&_tbody_tr:hover]:[background:var(--hover-overlay)] [&_tbody_tr:hover]:[cursor:pointer] [&_td_input]:w-full [&_td_input]:[padding:var(--ds-space-050)_var(--ds-space-075)] [&_td_input]:bg-surface [&_td_input]:text-ink [&_td_input]:[border:1px_solid_var(--line)] [&_td_input]:[border-radius:var(--ds-radius-medium)] [&_td_input]:[font:inherit]">${responsiveColgroup || actionlessColgroup}<thead><tr>${selectAllHeader}${deps.renderDataListHeader(visibleColumns, listState)}${actionsHeader}</tr></thead><tbody>${deps.renderDataListBody(rows, tableRenderContext)}</tbody></table></div>`
            })()
  const statistics = listState.statisticsVisible
    ? deps.renderDataListStatistics(context, filteredRows, config)
    : ''
  const chart = isAdaptive ? '' : deps.renderDataListChart(context, filteredRows, config, listState)
  /* Grouping lives in its own card, separate from the table card, so the two
     ideas ("how rows are organized" vs "the rows themselves") read as
     distinct pieces of UI rather than one glued block. */
  const groupingCard = groupingBar ? `<div class="data-group-card">${groupingBar}</div>` : ''
  const stateField = {invoice: 'status', posOrders: 'status', deliveryOrders: 'status', notifications: 'unread'}[context]
  const fade = stateField && listState.canvas
    ? changedStateKeys(listState.seenStates, rows, row => String(row[config.key]), row => row[stateField])
    : null
  const itemTracker = listState.itemMotion || (listState.itemMotion = createItemMotionTracker())
  const motionSignature = [
    listState.view,
    listState.page,
    listState.pageSize,
    listState.search,
    listState.filter,
    listState.activeCustomFilterId,
    listState.sortKey,
    listState.sortDirection,
    (listState.groupBy || []).join(','),
    (listState.fieldFilters || []).map(f => `${f.key}=${f.value}`).join('&'),
  ].join('|')
  const itemDelta = listState.canvas
    ? itemTracker.update(rows, {
        keyOf: row => String(row[config.key]),
        groupOf: listState.view === 'kanban' ? row => row.status : null,
        signature: motionSignature,
      })
    : {added: [], moved: []}
  canvas.innerHTML = `${statistics}${chart}${config.hideToolbar && !listState.selected.size ? '' : `<div class="data-list-controls grid gap-2 mb-2">${toolbar}</div>`}${groupingCard}<div class="data-list-shell relative overflow-visible rounded-lg border border-line bg-surface [box-shadow:var(--shadow-1)]" data-data-list="${context}">${records}</div>`
  if (fade) {
    listState.seenStates = fade.next
    fadeStateIndicators(canvas, fade.changed, document.documentElement.dataset.motion === 'reduced')
  }
  if (itemDelta.added.length || itemDelta.moved.length) {
    animateItemChanges(canvas, itemDelta, {
      selector: listState.view === 'kanban' ? '.data-kanban-card[data-list-row-key]' : '[data-list-row-key]',
      keyAttr: 'data-list-row-key',
    })
  }
  /* Paging/record-nav swaps the whole canvas back in via innerHTML, so every
     stat card is a fresh element — animating on those renders would replay
     the count-up on each click, reading as the numbers "resetting" rather
     than the table simply moving on. */
  if (!skipStatsAnimation) deps.initNumberTickers(canvas)
  if (isAdaptive) deps.destroyDataListChartInstance(context)
  else deps.initDataListChart(context, canvas, filteredRows, config, listState)
  deps.renderDataPageManageMenus(context)
  deps.syncFooterPager(footer, context, filteredRows.length, listState)
  const selectAll = canvas.querySelector('[data-list-select-all]')
  if (selectAll) selectAll.indeterminate = selectedVisible > 0 && !allSelected
  wireDataList(canvas, context, listState, config, deps)
  placeCellStops(canvas, listState)
  observeResponsiveDataList(canvas, context, listState, deps)
  if (listState.view === 'list') deps.applyFrozenDataListColumns(canvas, visibleColumns, listState)
  if (focusSearch) restoreDataListSearchFocus(canvas)
  if (focusFilterKey) restoreDataListFilterFocus(canvas, focusFilterKey, deps)
}

function observeResponsiveDataList(canvas, context, listState, deps) {
  if (listState.resizeObserver || typeof ResizeObserver === 'undefined') return
  listState.resizeObserver = new ResizeObserver(entries => {
    const width = Math.round(entries[0]?.contentRect.width || 0)
    if (!width) return
    listState.responsiveWidth = width
    if (listState.view !== 'responsive') return
    const signature = deps
      .responsiveDataListColumns(context, width, listState)
      .visible.map(column => column.key)
      .join('|')
    if (signature === listState.responsiveSignature) return
    deps.rerender()
  })
  // Tied to the same instance-owned AbortController wireDataList creates
  // (Task 6) so the observer and the canvas's delegated listeners share one
  // disposal path — dispose() only needs to abort() once to tear down both.
  listState.abortController?.signal.addEventListener('abort', () => {
    listState.resizeObserver?.disconnect()
    listState.resizeObserver = null
  })
  listState.resizeObserver.observe(canvas)
}

/**
 * Delegated canvas listener registration. Replaces the previous
 * `canvas.dataset.dataListWired` boolean guard with `listState.abortController`
 * (Task 6) — a future instance dispose() removes this whole listener set in
 * one controller.abort() call, which a boolean guard has no path to do.
 */
export function wireDataList(canvas, context, listState, config, deps) {
  if (listState.abortController) return
  listState.abortController = new AbortController()
  const {signal} = listState.abortController
  // Crossing the phone width redraws the selection bar and the pager (#198).
  // The browser drops focus from a control the new width hides (the "…" button) before the
  // media query reports the change, so the last focused control is kept to find its place.
  let lastFocused = null
  if (config.phoneToolbarMenu) canvas.addEventListener('focusin', event => (lastFocused = event.target), {signal})
  globalThis.matchMedia?.(DATA_LIST_PHONE_QUERY).addEventListener(
    'change',
    () => {
      const hidden = lastFocused?.isConnected && !lastFocused.checkVisibility() && document.activeElement === document.body
      const place = config.phoneToolbarMenu ? toolbarFocusPlace(canvas, hidden ? lastFocused : document.activeElement) : ''
      deps.rerender()
      if (place) restoreToolbarFocusPlace(canvas, place)
    },
    {signal}
  )
  canvas.addEventListener(
    'click',
    event => {
      const fromMenu = config.phoneToolbarMenu && isDataListPhone() && event.target.closest('.data-toolbar-overflow')
      const handled =
        deps.applyDataListFilterClick(event, context) ||
        deps.applyDataListToolbarClick(event, context) ||
        deps.applyDataListSortClick(event, context) ||
        deps.applyDataListCommandClick(event, context)
      // A choice in the "…" menu redraws the bar; the keyboard goes back to the menu button.
      if (handled && fromMenu && (!document.activeElement || document.activeElement === document.body))
        canvas.querySelector('.data-toolbar-overflow > summary')?.focus({preventScroll: true})
    },
    {signal}
  )
  // Focused table cells (#236): one Tab stop per table; arrows move cell to cell; Enter opens the record.
  canvas.addEventListener(
    'focusin',
    event => {
      if (!event.target.matches?.(CELL_SELECTOR) || (event.target.tabIndex === 0 && listState.cellStop)) return
      setCellStop(event.target.closest('table'), event.target, listState)
    },
    {signal}
  )
  canvas.addEventListener(
    'keydown',
    event => {
      if (event.isComposing || !event.target.matches?.(CELL_SELECTOR) || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return
      const cell = event.target
      if (event.key === 'Enter') {
        const key = cell.closest('.data-list-record-row[data-list-row-key]')?.dataset.listRowKey
        if (!key) return
        event.preventDefault()
        deps.openDataListRecord(context, key, 'view')
        return
      }
      const target = stepCellFocus(cell, event.key, {rtl: document.documentElement.dir === 'rtl', listState})
      if (!target) return
      event.preventDefault()
      target.focus({preventScroll: true})
      target.scrollIntoView({block: 'nearest', inline: 'nearest'})
    },
    {signal}
  )
  canvas.addEventListener(
    'dblclick',
    event => {
      const row = event.target.closest('.data-list-record-row[data-list-row-key]')
      if (!row) return
      if (
        event.target.closest('button, a, input, select, textarea, summary, label, [role="menuitem"]')
      )
        return
      event.preventDefault()
      const key = row.dataset.listRowKey
      if (event.ctrlKey || event.metaKey) deps.openQuickView(context, key)
      else deps.openDataListRecord(context, key, 'view')
    },
    {signal}
  )
  canvas.addEventListener('change', event => deps.onDataListChange(event, context), {signal})
  canvas.addEventListener(
    'input',
    event => {
      const filterValue = event.target.closest('input[data-list-filter-value]')
      if (filterValue) {
        const filter = listState.fieldFilters.find(
          item => item.key === filterValue.dataset.listFilterValue
        )
        if (filter) filter.value = filterValue.value
        deps.rerender({focusFilterKey: filterValue.dataset.listFilterValue})
        return
      }
      const search = event.target.closest('[data-list-search]')
      if (!search) return
      listState.search = search.value
      listState.searchError = null
      listState.selected.clear()
      listState.page = 1
      deps.rerender({focusSearch: true})
    },
    {signal}
  )
  // A context whose moves depend on the record answers for itself.
  const moveAllowed = (card, toStatus) =>
    deps.actions.canMove
      ? deps.actions.canMove(card.dataset.listRowKey, toStatus)
      : deps.kanbanTransitionAllowed(card.dataset.kanbanStatus, toStatus)
  canvas.addEventListener(
    'dragstart',
    event => {
      const header = event.target.closest('[data-list-column-drag]')
      if (header) {
        event.dataTransfer.effectAllowed = 'move'
        event.dataTransfer.setData('text/plain', header.dataset.listColumnDrag)
        return
      }
      const card = event.target.closest('.data-kanban-card')
      if (!card) return
      event.dataTransfer.effectAllowed = 'move'
      event.dataTransfer.setData('text/plain', card.dataset.listRowKey)
      card.classList.add('is-dragging')
      const fromStatus = card.dataset.kanbanStatus
      canvas.querySelectorAll('[data-kanban-drop]').forEach(drop => {
        const toStatus = drop.dataset.kanbanDrop
        if (toStatus === fromStatus) return
        drop.dataset.kanbanMove = moveAllowed(card, toStatus) ? 'target' : 'refused'
      })
    },
    {signal}
  )
  canvas.addEventListener(
    'dragover',
    event => {
      const groupDrop = event.target.closest('[data-list-group-drop]')
      if (groupDrop) {
        event.preventDefault()
        event.dataTransfer.dropEffect = 'move'
        groupDrop.dataset.dragOver = 'true'
        return
      }
      const header = event.target.closest('[data-list-column-drag]')
      if (header) {
        event.preventDefault()
        event.dataTransfer.dropEffect = 'move'
        canvas
          .querySelectorAll('[data-list-column-drag][data-drag-over="true"]')
          .forEach(item => item.removeAttribute('data-drag-over'))
        header.dataset.dragOver = 'true'
        return
      }
      const drop = event.target.closest('[data-kanban-drop]')
      if (!drop) return
      const draggingCard = canvas.querySelector('.data-kanban-card.is-dragging')
      if (!draggingCard) return
      event.preventDefault()
      const fromStatus = draggingCard.dataset.kanbanStatus
      const toStatus = drop.dataset.kanbanDrop
      const allowed = fromStatus === toStatus || moveAllowed(draggingCard, toStatus)
      event.dataTransfer.dropEffect = 'move'
      canvas
        .querySelectorAll('.data-kanban-drop.is-drag-over, .data-kanban-drop.is-drag-blocked')
        .forEach(item => item.classList.remove('is-drag-over', 'is-drag-blocked'))
      drop.classList.add(allowed ? 'is-drag-over' : 'is-drag-blocked')
    },
    {signal}
  )
  canvas.addEventListener(
    'dragleave',
    event => {
      const groupDrop = event.target.closest('[data-list-group-drop]')
      if (groupDrop && !groupDrop.contains(event.relatedTarget)) {
        groupDrop.removeAttribute('data-drag-over')
        return
      }
      const drop = event.target.closest('[data-kanban-drop]')
      if (!drop || drop.contains(event.relatedTarget)) return
      drop.classList.remove('is-drag-over', 'is-drag-blocked')
    },
    {signal}
  )
  canvas.addEventListener(
    'drop',
    event => {
      const groupDrop = event.target.closest('[data-list-group-drop]')
      if (groupDrop) {
        event.preventDefault()
        groupDrop.removeAttribute('data-drag-over')
        const sourceKey = event.dataTransfer.getData('text/plain')
        const validColumn = config.columns.some(
          column => column.key === sourceKey && column.groupable !== false
        )
        if (validColumn && !listState.groupBy.includes(sourceKey)) {
          listState.groupBy.push(sourceKey)
          listState.collapsedGroups.clear()
          deps.computeDataListLayoutDirty(listState)
          deps.rerender()
        }
        return
      }
      const header = event.target.closest('[data-list-column-drag]')
      if (header) {
        event.preventDefault()
        const sourceKey = event.dataTransfer.getData('text/plain')
        deps.reorderDataListColumn(context, sourceKey, header.dataset.listColumnDrag)
        return
      }
      const drop = event.target.closest('[data-kanban-drop]')
      if (!drop) return
      event.preventDefault()
      drop.classList.remove('is-drag-over', 'is-drag-blocked')
      const key = event.dataTransfer.getData('text/plain')
      deps.actions.run('move-kanban', [key], {toStatus: drop.dataset.kanbanDrop})
    },
    {signal}
  )
  canvas.addEventListener(
    'dragend',
    () => {
      canvas
        .querySelectorAll('[data-list-group-drop][data-drag-over="true"]')
        .forEach(item => item.removeAttribute('data-drag-over'))
      canvas
        .querySelectorAll('[data-list-column-drag][data-drag-over="true"]')
        .forEach(item => item.removeAttribute('data-drag-over'))
      canvas
        .querySelectorAll('.data-kanban-drop.is-drag-over, .data-kanban-drop.is-drag-blocked')
        .forEach(item => item.classList.remove('is-drag-over', 'is-drag-blocked'))
      canvas
        .querySelectorAll('.data-kanban-card.is-dragging')
        .forEach(item => item.classList.remove('is-dragging'))
      canvas
        .querySelectorAll('[data-kanban-move]')
        .forEach(item => item.removeAttribute('data-kanban-move'))
    },
    {signal}
  )
}

/**
 * Assembles one independent data-list instance: its own model (state),
 * chart handle, AbortController-scoped canvas listeners, and ResizeObserver
 * — none shared with any other `createDataList(...)` call. Per the report's
 * lowest-risk continuation plan, `getState()` exposes the instance's
 * `listState` object by reference so legacy-app.js's still-untouched ~150
 * external call sites can keep populating/reading the transitional
 * `dataListState[context]` global unchanged, while `render`/`activate`/
 * `deactivate`/`dispose`/`getLayout`/`applyLayout`/`requestLeave` are the
 * new instance-owned public surface.
 *
 * @param {object} params
 * @param {string} params.context
 * @param {object} params.config - this context's DATA_LIST_CONFIG entry
 * @param {unknown[]} params.rows
 * @param {{code:string}} params.locale
 * @param {object} params.actions - business callbacks: openRecord(key,mode),
 *   newRecord(), run(command,keys,extra), cardModel(row), statistics(rows,config,total)
 * @param {object} params.storage - localStorageDataListStorage()-shaped
 * @param {object} params.deps - remaining page-owned render/dialog callbacks
 *   this instance needs (see legacy-app.js's call sites for the full shape)
 */
export function createDataList({context, config, rows, locale, actions, storage, deps}) {
  const model = createListModel({config, rows, storage, context})
  const listState = Object.assign(model.state, {
    chartVisible: false,
    chartExpanded: true,
    chartField: config.columns[0].key,
    chartYField: '',
    chartType: 'bar',
    canvas: null,
    responsiveWidth: 0,
    responsiveSignature: '',
    resizeObserver: null,
    abortController: null,
  })

  let chartHandle = null
  let footerEl = null
  let disposed = false

  function chart() {
    if (!chartHandle) chartHandle = createListChart({root: listState.canvas, locale})
    return chartHandle
  }

  const instanceDeps = {
    ...deps,
    actions,
    initDataListChart: (ctx, canvas, filteredRows, cfg, state) =>
      chart().render(filteredRows, cfg, state),
    destroyDataListChartInstance: () => chartHandle?.destroy(),
    rerender: (options = {}) => render(options),
    openDataListRecord: (ctx, key, mode) => actions.openRecord(key, mode),
    syncFooterPager: (footer, ctx, filteredCount, state) =>
      deps.syncFooterPager(footer ?? footerEl, ctx, filteredCount, state),
  }

  function render(options = {}) {
    if (!listState.canvas) return
    renderDataList(context, listState, config, footerEl, instanceDeps, options)
  }

  function activate({root, footer} = {}) {
    // wireDataList only wires a canvas once per abortController (its own
    // dataset-style guard, Task 6) — if this instance was already active on
    // a DIFFERENT canvas (or the same canvas element is being re-adopted
    // after being detached/reattached), that stale controller must be torn
    // down first so the new/current canvas actually gets wired, rather than
    // silently staying unwired while the old canvas's now-orphaned listeners
    // linger until GC. A same-canvas re-activate (root omitted, or passed as
    // the already-active element) is a no-op here, matching render()'s own
    // idempotency.
    if (root && root !== listState.canvas) deactivate()
    if (root) listState.canvas = root
    if (footer) footerEl = footer
    dockPager(footerEl)
    render()
  }

  function deactivate() {
    undockPager(footerEl)
    listState.seenStates = undefined
    listState.itemMotion?.reset()
    listState.abortController?.abort()
    listState.abortController = null
  }

  function dispose() {
    if (disposed) return
    disposed = true
    deactivate()
    chartHandle?.destroy()
    chartHandle = null
    listState.canvas = null
  }

  function getLayout() {
    return {
      columnOrder: [...listState.columnOrder],
      hiddenColumns: new Set(listState.hiddenColumns),
      groupBy: [...listState.groupBy],
      view: listState.view,
      statisticsVisible: listState.statisticsVisible,
      statisticsConcept: listState.statisticsConcept,
    }
  }

  function applyLayout(layout) {
    if (!layout) return
    Object.assign(listState, layout)
  }

  function requestLeave(after) {
    return deps.guardDataListLeave(after)
  }

  // Swaps the row source for dynamic-rows contexts (see model.js's
  // setRows) and keeps this instance's own listState.sourceRows mirror in
  // sync, since listState is the model's state object merged with
  // chart/DOM-only fields (Object.assign above), not a separate copy.
  function setRows(nextRows) {
    model.setRows(nextRows)
  }

  return {
    context,
    model,
    getState: () => listState,
    render,
    activate,
    deactivate,
    dispose,
    getLayout,
    applyLayout,
    requestLeave,
    setRows,
    // Page-owned toolbars can use the same command handling as the table.
    handleToolbarCommand: event => instanceDeps.applyDataListCommandClick(event, context),
  }
}
