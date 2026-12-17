// Data-list pager renderers — moved verbatim (unmodified algorithm/markup)
// out of concepts/app/legacy-app.js as part of Task 5, from the baseline
// range .baseline/concepts/app-shell.html:22398-22470 (renderShellPager,
// renderShellRecordPager).
//
// Both functions built their HTML by reading legacy-app.js's private
// closure state directly: `dataListState[context]` for the list's live
// state, and legacy-only locale/render helpers (t, encodeHtml, dataListIcon,
// dataListRows, renderDataListAdaptiveFooterActions) for markup pieces this
// module has no business owning. Per the brief's explicit substitution
// ("pass the model's state explicitly where prior code indexed global
// dataListState"), each function now takes `listState` as its own
// parameter instead of indexing a global, and takes the small set of
// render helpers it needs via a `deps` parameter instead of closing over
// legacy-app.js's scope — the exact plumbing change the brief calls out,
// with the original page-math and markup otherwise byte-identical.
//
// legacy-app.js's own renderShellPager/renderShellRecordPager now call
// these with `dataListState[context]` and its own t/encodeHtml/
// dataListIcon/dataListRows/renderDataListAdaptiveFooterActions bound into
// `deps`, eliminating the duplicate copies.

import {uiLocale} from '../../core/locale.js'
import {DATA_LIST_CONFIG} from './columns.js'
import {DATA_LIST_PAGE_SIZE_OPTIONS, isDataListPhone} from './model.js'
import {DATA_MENU_SUMMARY_CLASS, DATA_MENU_POPOVER_CLASS} from './menu-classes.js'

const DATA_PAGE_BUTTON_CLASS =
  'inline-flex min-w-[30px] min-h-[30px] items-center justify-center gap-1 rounded-md border border-line bg-surface px-2 py-1 text-dense font-semibold text-ink cursor-pointer aria-[current=page]:border-[var(--accent)] aria-[current=page]:bg-[var(--accent-soft)] aria-[current=page]:text-accent [html[data-theme=light]_&]:aria-[current=page]:text-[var(--accent-hover)] hover:not-aria-[current=page]:bg-[var(--line-2)] disabled:text-muted disabled:cursor-not-allowed disabled:opacity-55 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--focus)]'
const DATA_PAGER_EDGE_BUTTON_CLASS =
  'inline-flex min-w-[30px] min-h-[30px] items-center justify-center gap-1 rounded-md border border-line bg-surface p-1 text-dense font-semibold text-ink cursor-pointer hover:enabled:bg-[var(--line-2)] disabled:text-muted disabled:cursor-not-allowed disabled:opacity-55 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--focus)]'
const DATA_RECORD_PAGER_BUTTON_CLASS =
  'relative inline-flex min-w-[30px] min-h-[30px] items-center justify-center rounded-md border border-line bg-surface disabled:cursor-not-allowed disabled:text-muted disabled:opacity-55 hover:enabled:bg-[var(--line-2)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--focus)]'

/**
 * @typedef {{
 *   t(key: string, fallback?: string): string,
 *   encodeHtml(value: unknown): string,
 *   dataListIcon(name: string, size?: number): string,
 * }} PagerDeps
 */

/**
 * @param {string} context
 * @param {number} filteredCount
 * @param {import('./model.js').ListModelState} listState
 * @param {PagerDeps} deps
 */
export function renderShellPager(context, filteredCount, listState, deps) {
  const {t, encodeHtml, dataListIcon} = deps
  const config = DATA_LIST_CONFIG[context]
  const pageSize = listState.pageSize
  const totalPages = Math.max(1, Math.ceil(filteredCount / pageSize))
  const page = Math.min(Math.max(1, listState.page), totalPages)
  const rangeStart = filteredCount ? (page - 1) * pageSize + 1 : 0
  const rangeEnd = Math.min(page * pageSize, filteredCount)
  const pageNumbers = []
  for (let n = 1; n <= totalPages; n++) {
    if (n === 1 || n === totalPages || Math.abs(n - page) <= 1) pageNumbers.push(n)
    else if (pageNumbers.at(-1) !== '…') pageNumbers.push('…')
  }
  const pageButtonClass = DATA_PAGE_BUTTON_CLASS
  const pageButtons = pageNumbers
    .map(n =>
      n === '…'
        ? `<span class="data-pagination-ellipsis px-1 text-faint" aria-hidden="true">…</span>`
        : `<button type="button" class="data-pagination-page ${pageButtonClass}${n === page ? ' is-current' : ''}" data-list-page="${n}"${n === page ? ' aria-current="page"' : ''} aria-label="${t('Page', 'Page')} ${n}">${n}</button>`
    )
    .join('')
  const sizeOptions = DATA_LIST_PAGE_SIZE_OPTIONS.map(
    size =>
      `<option value="${size}"${size === pageSize ? ' selected' : ''}>${size}</option>`
  ).join('')
  const edgeButtonClass = DATA_PAGER_EDGE_BUTTON_CLASS
  const phone = isDataListPhone()
  const sizeControl = `<label class="data-pagination-size inline-flex items-center gap-1.5 ${phone ? '' : 'ms-auto '}text-dense whitespace-nowrap text-muted">${t('Rows per page', 'Rows per page')}<span class="relative inline-flex"><select class="w-[64px] min-h-[30px] focus-visible:outline-none focus-visible:border-[var(--focus)] focus-visible:[box-shadow:inset_0_0_0_1px_var(--focus)] touch:min-h-11 cursor-pointer appearance-none rounded-md border border-line bg-surface ps-2 pe-6 py-0.5 font-[inherit] text-dense font-semibold text-ink [-webkit-appearance:none] hover:border-[var(--accent-line)]" data-list-page-size aria-label="${t('Rows per page', 'Rows per page')}">${sizeOptions}</select><svg class="pointer-events-none absolute end-2 top-1/2 -translate-y-1/2 text-muted" width="10" height="10" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 4.5 6 8l3.5-3.5z" fill="currentColor"/></svg></span></label>`
  const sizeSlot = phone
    ? `<details class="data-menu data-pagination-more end relative ms-auto"><summary class="${DATA_MENU_SUMMARY_CLASS}" aria-label="${t('More actions', 'More actions')}" title="${t('More actions', 'More actions')}">${dataListIcon('i-dots')}</summary><div class="${DATA_MENU_POPOVER_CLASS}">${sizeControl}</div></details>`
    : sizeControl
  return `<div class="data-list-pagination flex flex-1 flex-wrap items-center gap-x-4 gap-y-2" role="navigation" aria-label="${encodeHtml(uiLocale.tr('{noun} page navigation', {noun: uiLocale.t(config.label)}))}">
    <div class="data-pagination-controls flex flex-wrap items-center gap-1">
      <button type="button" class="data-pagination-edge ${edgeButtonClass}" data-list-page="1"${page <= 1 ? ' disabled' : ''} aria-label="${t('First page', 'First page')}">${dataListIcon('i-first', 13)}</button>
      <button type="button" class="data-pagination-prev ${edgeButtonClass}" data-list-page="${page - 1}"${page <= 1 ? ' disabled' : ''} aria-label="${t('Previous page', 'Previous page')}">${dataListIcon('i-prev', 12)}</button>
      ${pageButtons}
      <button type="button" class="data-pagination-next ${edgeButtonClass}" data-list-page="${page + 1}"${page >= totalPages ? ' disabled' : ''} aria-label="${t('Next page', 'Next page')}">${dataListIcon('i-next', 12)}</button>
      <button type="button" class="data-pagination-edge ${edgeButtonClass}" data-list-page="${totalPages}"${page >= totalPages ? ' disabled' : ''} aria-label="${t('Last page', 'Last page')}">${dataListIcon('i-last', 13)}</button>
      <label class="data-pagination-jump inline-flex items-center gap-1.5 ms-1.5 ps-2 border-s border-line text-dense whitespace-nowrap text-muted${totalPages <= 3 ? ' max-sm:hidden' : ''}"><span>${t('Go to page', 'Go to page')}</span><input class="data-pagination-jump-input w-[64px] focus-visible:outline-none focus-visible:border-[var(--focus)] focus-visible:[box-shadow:inset_0_0_0_1px_var(--focus)] min-h-[30px] touch:min-h-11 rounded-md border border-line bg-surface ps-2 font-[inherit] text-dense font-semibold text-ink text-start" type="number" min="1" max="${totalPages}" value="${page}" aria-label="${t('Go to page', 'Go to page')}"></label>
    </div>
    ${phone ? '<div class="flex w-full items-center justify-between gap-2">' : ''}<span class="data-pagination-summary whitespace-nowrap text-dense text-muted" aria-live="polite">${t('Showing', 'Showing')} ${rangeStart}–${rangeEnd} ${t('of', 'of')} ${filteredCount}</span>
    ${sizeSlot}${phone ? '</div>' : ''}
  </div>`
}

/* Adaptive view's footer navigator moves between records, one at a
   time, instead of between pages — same First/Prev/[N]/Next/Last
   shape as the in-record "Record N of N" pager elsewhere, but scoped
   to the actually-navigable rows (there's nothing meaningful to jump to
   past the real sample set). */
/**
 * @param {string} context
 * @param {number} filteredCount
 * @param {import('./model.js').ListModelState} listState
 * @param {PagerDeps & {
 *   dataListRows(context: string): unknown[],
 *   renderDataListAdaptiveFooterActions(context: string, row: unknown, config: unknown): string,
 * }} deps
 */
export function renderShellRecordPager(context, filteredCount, listState, deps) {
  const {t, encodeHtml, dataListIcon, dataListRows, renderDataListAdaptiveFooterActions} = deps
  const config = DATA_LIST_CONFIG[context]
  const total = Math.max(filteredCount, filteredCount ? 1 : 0)
  const position = Math.min(Math.max(1, listState.page), total || 1)
  const atFirst = !total || position <= 1
  const atLast = !total || position >= total
  const row = total ? dataListRows(context)[position - 1] : null
  const actions = row ? renderDataListAdaptiveFooterActions(context, row, config) : ''
  const searchTerm = listState.search.trim()
  const searchNote = searchTerm
    ? `<span class="data-adaptive-search-note">${t('matching', 'matching')} "${encodeHtml(searchTerm)}"</span>`
    : ''
  const pagerButtonClass = DATA_RECORD_PAGER_BUTTON_CLASS
  return `<div class="pager inline-flex items-center gap-1" role="group" aria-label="${t('Record navigation', 'Record navigation')}" title="${t('Tip: Alt + Left/Right arrow also moves between records', 'Tip: Alt + Left/Right arrow also moves between records')}">
    <button type="button" class="pg-f ${pagerButtonClass}" data-list-record="1"${atFirst ? ' disabled' : ''} aria-label="${t('First record', 'First record')}">${dataListIcon('i-first', 13)}</button>
    <button type="button" class="pg-p ${pagerButtonClass}" data-list-record="${position - 1}"${atFirst ? ' disabled' : ''} aria-label="${t('Previous record', 'Previous record')}">${dataListIcon('i-prev', 12)}</button>
    <input class="pg-i w-[52px] min-h-[30px] focus-visible:outline-none focus-visible:border-[var(--focus)] focus-visible:[box-shadow:inset_0_0_0_1px_var(--focus)] rounded-md border border-line bg-surface text-center font-[inherit] text-dense font-semibold text-ink" type="number" min="1" max="${total || 1}" value="${total ? position : 0}" aria-label="${t('Record number', 'Record number')}"${total ? '' : ' disabled'}>
    <span class="tot whitespace-nowrap px-2 text-dense text-muted">${t('of', 'of')} ${total}</span>
    ${searchNote}
    <button type="button" class="pg-n ${pagerButtonClass}" data-list-record="${position + 1}"${atLast ? ' disabled' : ''} aria-label="${t('Next record', 'Next record')}">${dataListIcon('i-next', 12)}</button>
    <button type="button" class="pg-l ${pagerButtonClass}" data-list-record="${total}"${atLast ? ' disabled' : ''} aria-label="${t('Last record', 'Last record')}">${dataListIcon('i-last', 13)}</button>
  </div>${actions}`
}
