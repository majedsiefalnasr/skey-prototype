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

// A ghost button: no border, a quiet hover, tinted while pressed (the toolbar buttons of the lists).
const GHOST = `inline-flex min-h-8 items-center gap-1.5 rounded-md border border-transparent bg-transparent px-2 py-1 text-dense font-medium text-ink cursor-pointer hover:bg-[var(--line-2)] aria-pressed:bg-[var(--accent-soft)] aria-pressed:text-accent-selected-ink ${FOCUS_RING} touch:min-h-11 touch:min-w-11 touch:justify-center`
const FLOAT = 'rounded-lg border border-line bg-surface [box-shadow:var(--shadow-1)]'
const SWATCH = status =>
  status === 'cleaning'
    ? '<span class="size-3 flex-none rounded-sm border-2 border-dashed border-[var(--ds-border-bold)]" aria-hidden="true"></span>'
    : `<span class="pos-table ${status} size-3 flex-none rounded-sm bg-[var(--table-chip-bg)]" aria-hidden="true"></span>`

// The counts of free, occupied and reserved tables, as one rounded strip.
const countsMarkup = (counts, label) =>
  `<p class="m-0 inline-flex max-w-full flex-wrap items-center justify-center gap-x-4 gap-y-1 rounded-full border border-line bg-surface px-4 py-1.5 text-small text-muted [box-shadow:var(--shadow-1)]" role="group" aria-label="${esc(label)}">${counts
    .map(entry => `<span class="inline-flex items-center gap-1.5 whitespace-nowrap tabular-nums">${SWATCH(entry.status)}${esc(entry.text)}</span>`)
    .join('')}</p>`

// Floors as round pills with their table count. The group keeps the hooks the
// screen's click handler reads (data-pos-floor, data-value, aria-pressed).
const floorsMarkup = (floors, current, label) =>
  `<div class="flex max-w-full flex-wrap items-center justify-center gap-2" role="group" aria-label="${esc(label)}" data-pos-floor>${floors
    .map(
      ([id, text, count]) =>
        `<button type="button" data-value="${esc(id)}" aria-pressed="${id === current}" class="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-line bg-surface px-4 text-body font-medium text-ink [box-shadow:var(--shadow-1)] hover:bg-[var(--line-2)] aria-pressed:border-[var(--accent-line)] aria-pressed:bg-[var(--accent-soft)] aria-pressed:text-accent-selected-ink ${FOCUS_RING} touch:min-h-11 max-sm:px-3">${esc(text)}<span class="text-small font-normal tabular-nums text-muted [[aria-pressed=true]_&]:text-accent-selected-ink">${esc(count)}</span></button>`
    )
    .join('')}</div>`

const keyRow = (mark, name, note = '') =>
  `<li class="flex items-start gap-3"><span class="inline-flex h-5 w-8 flex-none items-center justify-center" aria-hidden="true">${mark}</span><span class="min-w-0 text-dense text-ink">${esc(name)}${note ? `<span class="block text-small text-muted">${esc(note)}</span>` : ''}</span></li>`
const keySection = (heading, rows) =>
  `<section><h3 class="m-0 mb-2 text-small font-semibold text-muted">${esc(heading)}</h3><ul class="m-0 grid list-none gap-2 p-0">${rows.join('')}</ul></section>`
const WARN_ICON = name => `<span class="inline-flex text-[var(--ds-icon-warning)]">${icon(name, 14)}</span>`

// The key: an icon button that opens a short guide to the colours and
// symbols, in three groups. Its tooltip says what it is for.
function keyMarkup({labels, status, placement}) {
  const k = labels.key
  const panel = placement === 'above' ? 'bottom-full mb-2 start-0' : 'top-full mt-2 end-0'
  return `<span class="relative inline-flex">
    <button type="button" class="ibtn ${FOCUS_RING}" data-keytoggle aria-expanded="false" aria-controls="pos-table-key" aria-label="${esc(k.tip)}" title="${esc(k.tip)}">${icon('i-info', 16)}</button>
    <div class="absolute z-30 grid max-h-[min(34rem,60vh,var(--key-room,100vh))] w-72 max-w-[calc(100vw-2rem)] gap-4 overflow-y-auto rounded-lg border border-line bg-surface p-3 [box-shadow:var(--shadow-1)] ${panel}" id="pos-table-key" data-key-panel role="group" aria-label="${esc(k.title)}" hidden>
      <p class="m-0 text-body font-semibold text-ink">${esc(k.title)}</p>
      ${keySection(k.status, status.map(entry => keyRow(SWATCH(entry.status), entry.name, entry.note)))}
      ${keySection(k.onTable, [
        keyRow('<span class="pos-chair seated inline-block h-2 w-6"></span>', labels.seated),
        keyRow('<span class="pos-chair booked inline-block h-2 w-6"></span>', labels.booked),
        keyRow('<span class="pos-table-dot in-legend">1</span>', labels.unsent),
        keyRow(icon('i-print', 14), labels.billPrinted),
      ])}
      ${keySection(k.time, [
        keyRow(WARN_ICON('i-clock'), labels.step1),
        keyRow(WARN_ICON('i-warn'), labels.step2),
        keyRow(`<span class="inline-flex text-[var(--ds-icon-information)]">${icon('i-cal', 14)}</span>`, labels.bookedLater),
      ])}
    </div>
  </span>`
}

// Zoom, fit, centre and full screen, like the hierarchy flow in Geography.
const toolsMarkup = labels => {
  const tools = labels.tools
  const word = text => `<span class="max-sm:hidden">${esc(text)}</span>`
  return `<span class="inline-flex items-center gap-1" dir="ltr">
    <button type="button" class="ibtn ${FOCUS_RING}" data-canvas="out" aria-label="${esc(tools.zoomOut)}" title="${esc(tools.zoomOut)}">−</button>
    <span class="min-w-11 text-center text-small tabular-nums text-muted max-sm:hidden" data-canvas-zoom>100%</span>
    <button type="button" class="ibtn ${FOCUS_RING}" data-canvas="in" aria-label="${esc(tools.zoomIn)}" title="${esc(tools.zoomIn)}">+</button>
    <span class="mx-0.5 h-5 w-px bg-line max-sm:hidden" aria-hidden="true"></span>
    <button type="button" class="${GHOST}" data-canvas="fit" aria-label="${esc(tools.fit)}" title="${esc(tools.fit)}">${icon('i-panel', 15)}${word(tools.fit)}</button>
    <button type="button" class="${GHOST}" data-canvas="center" aria-label="${esc(tools.center)}" title="${esc(tools.center)}">${icon('i-frame-center', 15)}${word(tools.center)}</button>
    <button type="button" class="${GHOST}" data-canvas="fs" aria-pressed="false" aria-label="${esc(tools.fullscreen)}" title="${esc(tools.fullscreen)}">${icon('i-expand', 15)}${word(tools.fullscreen)}</button>
  </span>`
}

export function tablesMarkup({view, floors, floor, counts, tiles, labels, action = '', notice = '', keyStatus}) {
  const planGrid = `<div class="grid w-full min-w-0 grid-cols-8 gap-4 p-4 [grid-auto-rows:5.5rem] touch:[grid-auto-rows:6rem] max-sm:gap-2 max-sm:p-2" dir="ltr" role="group" aria-label="${esc(labels.plan)}">${tiles.map(planTile).join('')}</div>`
  const body =
    view === 'plan'
      ? `<div class="pos-canvas" data-canvas-wrap>
          <div class="pos-canvas-frame">
            <div class="pos-canvas-viewport" data-canvas-viewport tabindex="0" role="group" aria-label="${esc(labels.canvas)}">
              <div class="pos-canvas-inner" data-canvas-inner data-canvas-sig="${esc(floor)}">${planGrid}</div>
            </div>
            <div class="pointer-events-none absolute inset-x-2 top-2 z-[4] flex flex-col items-center gap-2 [&>*]:pointer-events-auto" data-canvas-overlay>
              ${countsMarkup(counts, labels.status)}
              ${floorsMarkup(floors, floor, labels.floor)}
            </div>
            <div class="absolute bottom-2 start-2 z-[4] p-0.5 max-sm:bottom-16 ${FLOAT}" data-canvas-overlay>${keyMarkup({labels, status: keyStatus, placement: 'above'})}</div>
            <div class="absolute bottom-2 end-2 max-sm:end-14 max-w-[calc(100%-1rem)] z-[4] p-0.5 ${FLOAT}" data-canvas-overlay>${toolsMarkup(labels)}</div>
          </div>
        </div>`
      : `<div class="flex flex-wrap items-center justify-between gap-3">
          ${floorsMarkup(floors, floor, labels.floor)}
          <div class="inline-flex flex-wrap items-center gap-2">${countsMarkup(counts, labels.status)}${keyMarkup({labels, status: keyStatus, placement: 'below'})}</div>
        </div>
        <ul class="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] gap-3 p-0" aria-label="${esc(labels.plan)}">${tiles.map(gridTile).join('')}</ul>`
  // No heading: the Tables tab above already names the screen.
  return `<section class="flex min-h-0 flex-1 flex-col gap-3" aria-label="${esc(labels.title)}">
    <div class="flex flex-wrap items-center justify-end gap-2">
      ${action}
      <div class="[&>div]:flex [&_button]:flex-1 [&_button]:justify-center [&_button]:whitespace-nowrap touch:[&_button]:min-h-11">${segmented({label: 'Table view', views: [['plan', 'Floor plan'], ['grid', 'Grid']], current: view, dataAttr: 'data-pos-table-view'})}</div>
    </div>
    ${notice}
    ${body}
  </section>`
}
