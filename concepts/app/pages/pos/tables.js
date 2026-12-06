// The tables screen of one POS point: a floor plan (the default on wider
// screens) or a grid of the same tables, with the floors and a legend of
// how many tables are free, occupied, reserved and waiting to be cleaned. Each table is drawn with
// its chairs and its name on a chip in the status colour (the .pos-table
// rules in shell.css); the status is in text as well as colour, and touch
// mode makes the rows taller. Positions are grid cells, so the plan keeps its
// shape at every width.
import {escapeHtml as esc, icon, segmented} from '../../components/collab/fields.js'

const FOCUS_RING =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)]'
const TOUCH = 'touch:min-h-11'
const DISABLED = 'disabled:cursor-not-allowed disabled:opacity-55'
// The table an order is being moved from stays marked and readable.
const OWN = 'outline-2 outline-offset-2 outline-[var(--accent-line)] disabled:cursor-default disabled:opacity-100'
const STATUS_ICON = {reserved: 'i-clock', cleaning: 'i-spark'}

const statusIcon = status => (STATUS_ICON[status] ? icon(STATUS_ICON[status], 12) : '')

// Seats split along the two long sides; guests fill them alternately, so two
// guests sit facing each other. Filled is seated, outlined is booked.
function chairs(tile) {
  const seated = tile.status === 'free' ? 0 : tile.guests
  const kind = tile.status === 'occupied' ? ' seated' : ' booked'
  const side = (count, offset) =>
    `<span class="pos-chairs" aria-hidden="true">${Array.from({length: count}, (_, i) => `<span class="pos-chair${i * 2 + offset < seated ? kind : ''}"></span>`).join('')}</span>`
  return [side(Math.ceil(tile.seats / 2), 0), side(Math.floor(tile.seats / 2), 1)]
}

const chip = tile =>
  `<span class="pos-table-chip">${esc(tile.id)}${tile.unsent ? `<span class="pos-table-dot" title="${esc(tile.labels.unsent)}">${tile.unsent}</span>` : ''}</span>`
const capacity = tile =>
  `<span class="inline-flex items-center gap-0.5 whitespace-nowrap font-medium tabular-nums text-ink">${icon('i-user', 12)}${esc(tile.capacity)}</span>`
// Minutes open: plain, then bold with a clock from 30, then a warning sign from 60. Never red.
const timer = tile =>
  tile.number == null
    ? ''
    : `<span class="inline-flex items-center gap-1 whitespace-nowrap tabular-nums${tile.step ? ' font-semibold text-[var(--ds-text-warning)] [&_svg]:text-[var(--ds-icon-warning)]' : ''}">${tile.step === 2 ? icon('i-warn', 12) : tile.step === 1 ? icon('i-clock', 12) : ''}${esc(tile.labels.minutes)}</span>`
const line = (content, extra = '') => `<span class="flex min-w-0 items-center gap-1${extra}">${content}</span>`
const SECOND = ' pos-table-line2'
const EXTRA = ' pos-table-extra'
const truncated = (text, extra = '') => `<span class="min-w-0 truncate${extra}">${esc(text)}</span>`
const INFO_ICON = ' [&_svg]:text-[var(--ds-icon-information)]'
const WARN_TEXT = ' font-semibold text-[var(--ds-text-warning)] [&_svg]:text-[var(--ds-icon-warning)]'
const reservedWord = tile =>
  `<span class="inline-flex min-w-0 items-center gap-1${INFO_ICON}">${icon('i-clock', 12)}${truncated(`${tile.statusLabel} · ${tile.reservation.time}`, ' tabular-nums')}</span>`
// A booking that is still a while away.
const bookedBand = tile =>
  `<span class="inline-flex min-w-0 items-center gap-1 tabular-nums${INFO_ICON}">${icon('i-cal', 12)}${truncated(tile.detail)}</span>`
// A booking already past its time: amber, never red.
const lateMark = tile =>
  `<span class="inline-flex items-center gap-1 whitespace-nowrap tabular-nums${WARN_TEXT}">${icon('i-warn', 12)}${esc(tile.labels.late)}</span>`
const billMark = tile => `<span class="inline-flex min-w-0 items-center gap-1">${icon('i-print', 12)}${truncated(tile.labels.billPrinted)}</span>`
const cleaningWord = tile => `<span class="inline-flex min-w-0 items-center gap-1">${icon('i-spark', 12)}${truncated(tile.statusLabel)}</span>`
const waiterBadge = tile =>
  tile.waiter ? `<span class="pos-table-waiter" aria-hidden="true" title="${esc(tile.labels.waiter)}">${esc(tile.waiter.initials)}</span>` : ''

// Wide tables: two lines beside the chip. The status with its time, then the
// guests against the seats with the order or the booking's name.
function twoLines(tile) {
  if (tile.number != null)
    return [
      line(`${tile.billPrinted ? billMark(tile) : truncated(tile.statusLabel)}<span aria-hidden="true">·</span>${timer(tile)}`),
      line(`${capacity(tile)}${truncated(`#${tile.number} · ${tile.total}`, ` tabular-nums${EXTRA}`)}`, SECOND),
    ]
  if (tile.status === 'cleaning') return [line(`${cleaningWord(tile)}${capacity(tile)}`)]
  if (tile.status === 'reserved')
    return [line(reservedWord(tile)), line(`${capacity(tile)}${tile.lateBy ? lateMark(tile) : ''}${truncated(tile.reservation.name, EXTRA)}`, SECOND)]
  if (tile.later)
    return [line(`${truncated(tile.statusLabel)}${capacity(tile)}<span class="pos-table-cal${INFO_ICON}" aria-hidden="true">${icon('i-cal', 12)}</span>`), line(bookedBand(tile), `${SECOND} pos-table-band`)]
  return [line(`${truncated(tile.statusLabel)}${capacity(tile)}`)]
}
// Narrow tables: one short line under the chip.
function oneLine(tile) {
  if (tile.number != null) return [line(`${capacity(tile)}${tile.billPrinted ? icon('i-print', 12) : ''}${timer(tile)}`)]
  if (tile.status === 'cleaning') return [line(`${icon('i-spark', 12)}${capacity(tile)}`)]
  if (tile.status === 'reserved')
    return [line(`<span class="inline-flex items-center gap-1 tabular-nums${tile.lateBy ? WARN_TEXT : INFO_ICON}">${icon(tile.lateBy ? 'i-warn' : 'i-clock', 12)}${esc(tile.reservation.time)}</span>`)]
  if (tile.later) return [line(`${capacity(tile)}<span class="inline-flex${INFO_ICON}">${icon('i-cal', 12)}</span>`)]
  return [line(capacity(tile))]
}

function planTile(tile) {
  const tall = tile.h > tile.w
  const narrow = tile.w === 1
  const [before, after] = chairs(tile)
  const lines = (narrow ? oneLine(tile) : twoLines(tile)).join('')
  return `<button type="button" class="pos-table ${tile.status} ${tall ? 'v' : 'h'} relative h-full min-h-0 w-full min-w-0 rounded-lg [[dir=rtl]_&]:[direction:rtl] ${FOCUS_RING} ${TOUCH} ${DISABLED}${tile.own ? ` ${OWN}` : ''}" style="grid-column:${tile.col} / span ${tile.w};grid-row:${tile.row} / span ${tile.h}" id="pos-table-${tile.id}" data-action="table" data-id="${esc(tile.id)}" data-fk="table-${esc(tile.id)}" aria-label="${esc(tile.ariaLabel)}"${tile.disabled ? ' disabled' : ''}>
    ${before}<span class="pos-table-body${narrow ? '' : ' pos-table-row'} flex items-center justify-center gap-2 max-sm:px-0.5 px-2 py-1${narrow ? ' flex-col gap-1' : ''}">${chip(tile)}<span class="pos-table-text hidden sm:flex min-w-0 flex-col gap-0.5 text-caption text-muted${narrow ? ' items-center' : ''}">${lines}</span>${narrow ? '' : waiterBadge(tile)}</span>${after}
  </button>`
}

// Grid card: the chip and the status, the table picture beside the seats and
// minutes, then the order or the booking.
function gridTile(tile) {
  const [before, after] = chairs(tile)
  const extra = [
    tile.billPrinted ? line(billMark(tile), ' text-small text-muted') : '',
    tile.lateBy ? line(lateMark(tile), ' text-small') : '',
  ].join('')
  const bottom = tile.later ? `<span class="mt-auto text-small">${bookedBand(tile)}</span>` : tile.detail ? `<span class="mt-auto text-body tabular-nums text-ink">${esc(tile.detail)}</span>` : ''
  const waiter = tile.waiter ? `<span class="flex min-w-0 items-center gap-2 text-small text-muted">${waiterBadge(tile)}${truncated(tile.waiter.name)}</span>` : ''
  return `<li class="min-w-0"><button type="button" class="pos-table ${tile.status} flex h-full w-full rounded-lg text-start ${FOCUS_RING} ${TOUCH} ${DISABLED}${tile.own ? ` ${OWN}` : ''}" id="pos-table-${tile.id}" data-action="table" data-id="${esc(tile.id)}" data-fk="table-${esc(tile.id)}" aria-label="${esc(tile.ariaLabel)}"${tile.disabled ? ' disabled' : ''}>
    <span class="pos-table-body flex w-full flex-col gap-3 p-3">
      <span class="flex items-center justify-between gap-2">${chip(tile)}<span class="inline-flex min-w-0 items-center gap-1 text-small font-semibold text-muted${tile.status === 'reserved' ? INFO_ICON : ''}">${statusIcon(tile.status)}${truncated(tile.statusLabel)}</span></span>
      <span class="flex min-w-0 items-center gap-3 text-small text-muted"><span class="pos-table-mini${tile.h > tile.w ? ' v' : ''}" aria-hidden="true">${before}<span class="pos-table-mini-top"></span>${after}</span><span class="flex min-w-0 flex-col gap-0.5"><span>${esc(tile.seatsLabel)}</span>${timer(tile)}${extra}</span></span>
      ${bottom}
      ${waiter}
    </span>
  </button></li>`
}

const legendItem = (mark, text) => `<span class="inline-flex items-center gap-1.5 text-small text-muted">${mark}${esc(text)}</span>`

export function tablesMarkup({view, floorTabs, floor, legend, tiles, labels, action = '', notice = ''}) {
  const body =
    view === 'plan'
      ? `<div class="grid min-w-0 grid-cols-8 gap-4 overflow-hidden rounded-lg border border-line bg-surface p-4 [grid-auto-rows:5.5rem] touch:[grid-auto-rows:6rem] max-sm:gap-2 max-sm:p-2" dir="ltr" role="group" aria-label="${esc(labels.plan)}">${tiles.map(planTile).join('')}</div>`
      : `<ul class="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] gap-3 p-0" aria-label="${esc(labels.plan)}">${tiles.map(gridTile).join('')}</ul>`
  const legendMarkup = [
    ...legend.map(entry =>
      legendItem(
        entry.status === 'cleaning'
          ? '<span class="size-3 rounded-sm border-2 border-dashed border-[var(--ds-border-bold)]" aria-hidden="true"></span>'
          : `<span class="pos-table ${entry.status} size-3 rounded-sm bg-[var(--table-chip-bg)]" aria-hidden="true"></span>`,
        entry.text
      )
    ),
    legendItem('<span class="pos-chair seated inline-block h-2 w-6" aria-hidden="true"></span>', labels.seated),
    legendItem('<span class="pos-chair booked inline-block h-2 w-6" aria-hidden="true"></span>', labels.booked),
    legendItem(`<span class="inline-flex text-[var(--ds-icon-warning)]">${icon('i-clock', 12)}</span>`, labels.step1),
    legendItem(`<span class="inline-flex text-[var(--ds-icon-warning)]">${icon('i-warn', 12)}</span>`, labels.step2),
    legendItem('<span class="pos-table-dot in-legend" aria-hidden="true">1</span>', labels.unsent),
    legendItem(`<span class="inline-flex">${icon('i-print', 12)}</span>`, labels.billPrinted),
    legendItem(`<span class="inline-flex text-[var(--ds-icon-information)]">${icon('i-cal', 12)}</span>`, labels.bookedLater),
  ].join('')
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
      <p class="m-0 flex flex-wrap gap-x-3 gap-y-1">${legendMarkup}</p>
    </div>
    ${body}
  </section>`
}
