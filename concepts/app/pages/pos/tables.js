// The tables screen of one POS point: a floor plan (the default on wider
// screens) or a grid of the same tables, with the floors and a legend of
// how many tables are free, occupied and reserved. Tiles carry their
// status in text as well as colour, and touch mode makes them taller.
// Positions are grid cells, so the plan keeps its shape at every width.
import {escapeHtml as esc, icon, segmented} from '../../components/collab/fields.js'

const FOCUS_RING =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)]'
const TOUCH = 'touch:min-h-11'
const DISABLED = 'disabled:cursor-not-allowed disabled:opacity-55'
const TILE_TONE = {
  free: 'border-line bg-surface text-ink hover:border-[var(--accent-line)]',
  occupied: 'border-[var(--st-pend-ink)] bg-[var(--st-pend-bg)] text-ink',
  reserved: 'border-[var(--info)] bg-[var(--info-soft-bg)] text-ink',
}
const BADGE_TONE = {free: 'gray', occupied: 'warn', reserved: 'fix'}
const STATUS_ICON = {reserved: 'i-clock'}
const LEGEND_DOT = {
  free: 'bg-surface border-line',
  occupied: 'bg-[var(--st-pend-bg)] border-[var(--st-pend-ink)]',
  reserved: 'bg-[var(--info-soft-bg)] border-[var(--info)]',
}

const statusIcon = status => (STATUS_ICON[status] ? icon(STATUS_ICON[status], 12) : '')

function planTile(tile) {
  const detail = tile.detailLines.map(line => `<span class="hidden max-w-full truncate text-caption tabular-nums text-ink sm:block">${esc(line)}</span>`).join('')
  return `<button type="button" class="flex h-full min-h-0 w-full flex-col items-center justify-center gap-0.5 overflow-hidden rounded-lg border-2 p-1 text-center [[dir=rtl]_&]:[direction:rtl] ${FOCUS_RING} ${TOUCH} ${DISABLED} ${TILE_TONE[tile.status]}" style="grid-column:${tile.col} / span ${tile.w};grid-row:${tile.row} / span ${tile.h}" id="pos-table-${tile.id}" data-action="table" data-id="${esc(tile.id)}" data-fk="table-${esc(tile.id)}" aria-label="${esc(tile.ariaLabel)}"${tile.disabled ? ' disabled' : ''}>
    <span class="text-body font-semibold tabular-nums">${esc(tile.id)}</span>
    <span class="hidden max-w-full items-center gap-1 truncate text-caption text-muted sm:inline-flex">${statusIcon(tile.status)}${esc(tile.statusLabel)}</span>${detail}
  </button>`
}

function gridTile(tile) {
  return `<li class="min-w-0"><button type="button" class="flex min-h-24 w-full flex-col items-start justify-between gap-2 rounded-lg border p-3 text-start ${FOCUS_RING} ${TOUCH} ${DISABLED} ${TILE_TONE[tile.status]}" id="pos-table-${tile.id}" data-action="table" data-id="${esc(tile.id)}" data-fk="table-${esc(tile.id)}" aria-label="${esc(tile.ariaLabel)}"${tile.disabled ? ' disabled' : ''}>
    <span class="flex w-full items-center justify-between gap-2"><span class="text-heading font-semibold tabular-nums">${esc(tile.id)}</span><span class="badge inline-flex items-center gap-1 ${BADGE_TONE[tile.status]}">${statusIcon(tile.status)}${esc(tile.statusLabel)}</span></span>
    <span class="inline-flex items-center gap-1.5 text-small text-muted">${icon('i-user', 14)}${esc(tile.seatsLabel)}</span>
    ${tile.detail ? `<span class="text-body tabular-nums text-ink">${esc(tile.detail)}</span>` : ''}
  </button></li>`
}

export function tablesMarkup({view, floorTabs, floor, legend, tiles, labels, action = '', notice = ''}) {
  const body =
    view === 'plan'
      ? `<div class="grid min-w-0 grid-cols-8 gap-2 overflow-hidden rounded-lg border border-line bg-[var(--bg)] p-3 [grid-auto-rows:5.5rem] touch:[grid-auto-rows:6rem]" dir="ltr" role="group" aria-label="${esc(labels.plan)}">${tiles.map(planTile).join('')}</div>`
      : `<ul class="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(10rem,1fr))] gap-2 p-0" aria-label="${esc(labels.plan)}">${tiles.map(gridTile).join('')}</ul>`
  const legendMarkup = legend
    .map(
      entry =>
        `<span class="inline-flex items-center gap-1.5 text-small text-muted"><span class="size-3 rounded-full border ${LEGEND_DOT[entry.status]}" aria-hidden="true"></span>${esc(entry.text)}</span>`
    )
    .join('')
  return `<section class="flex min-h-0 flex-1 flex-col gap-3 rounded-lg border border-line bg-surface p-3" aria-labelledby="pos-tables-title">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <h2 class="m-0 text-heading font-semibold text-ink" id="pos-tables-title">${esc(labels.title)}</h2>
      <div class="flex flex-wrap items-center gap-2">
        ${action}
        <div class="[&>div]:flex [&_button]:flex-1 [&_button]:justify-center [&_button]:whitespace-nowrap touch:[&_button]:min-h-11">${segmented({label: 'Table view', views: [['plan', 'Floor plan'], ['grid', 'Grid']], current: view, dataAttr: 'data-pos-table-view'})}</div>
      </div>
    </div>
    ${notice}
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div class="[&>div]:flex [&_button]:flex-1 [&_button]:justify-center [&_button]:whitespace-nowrap touch:[&_button]:min-h-11">${segmented({label: 'Floor', views: floorTabs, current: floor, dataAttr: 'data-pos-floor'})}</div>
      <p class="m-0 flex flex-wrap gap-3">${legendMarkup}</p>
    </div>
    ${body}
  </section>`
}
