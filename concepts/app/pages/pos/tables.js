// The tables screen of one POS point: a floor plan (the default) or a grid of
// the same tables, with the floors and a legend of how many tables are free,
// occupied, reserved and waiting to be cleaned. Each table is drawn with its
// chairs and its name on a chip in the status colour (the .pos-table rules in
// shell.css); the status is in text as well as colour. Positions are grid
// cells and a table is drawn the same at every width: a plan that does not
// fit is panned or zoomed.
import {SELECT_CONTROL_CLASS, escapeHtml as esc, icon, segmented, selectInput} from '../../components/collab/fields.js'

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
const line = (content, extra = '') => `<span class="flex max-w-full min-w-0 items-center gap-1${extra}">${content}</span>`
// A tall one-column table is narrower than the others, and has the height to wrap.
const WRAP = ' flex-wrap justify-center'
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
  `<span class="inline-flex items-center gap-1 text-center tabular-nums${WARN_TEXT}">${icon('i-warn', 12)}${esc(tile.labels.late)}</span>`
const billMark = tile => `<span class="inline-flex min-w-0 items-center gap-1">${icon('i-print', 12)}${truncated(tile.labels.billPrinted)}</span>`
const cleaningWord = tile => `<span class="inline-flex min-w-0 items-center gap-1">${icon('i-spark', 12)}${truncated(tile.statusLabel)}</span>`
// The waiter on the plan: the last line of the table, with a person icon. A
// one-column table is too narrow for a name, so it keeps the initials; the full
// name is in the tooltip either way.
const waiterLine = (tile, narrow) =>
  tile.waiter
    ? `<span class="flex max-w-full min-w-0 items-center gap-1 text-small text-muted" title="${esc(tile.labels.waiter)}">${icon('i-user', 12)}${truncated(narrow ? tile.waiter.initials : tile.waiter.short)}</span>`
    : ''
const waiterBadge = tile =>
  tile.waiter ? `<span class="pos-table-waiter" aria-hidden="true" title="${esc(tile.labels.waiter)}">${esc(tile.waiter.initials)}</span>` : ''

// The lines under the name: the status with its time, the guests against the
// seats with the order or the booking, then how late. A one-column table uses
// shorter lines: the printer icon alone marks a printed bill, and how late
// takes the place of the status word.
function tileLines(tile, narrow) {
  if (tile.number != null) {
    const status = !tile.billPrinted ? truncated(tile.statusLabel) : narrow ? `${icon('i-print', 12)}${truncated(tile.statusLabel)}` : billMark(tile)
    return narrow
      ? [line(status), line(`${capacity(tile)}${timer(tile)}`, WRAP), line(truncated(tile.total, ' tabular-nums'))]
      : [line(`${status}<span aria-hidden="true">·</span>${timer(tile)}`), line(`${capacity(tile)}${truncated(`#${tile.number} · ${tile.total}`, ' tabular-nums')}`)]
  }
  if (tile.status === 'cleaning') return [line(cleaningWord(tile)), line(capacity(tile))]
  if (tile.status === 'reserved')
    return narrow
      ? [
          line(tile.lateBy ? lateMark(tile) : truncated(tile.statusLabel), WRAP),
          line(`<span class="inline-flex items-center gap-1 tabular-nums${INFO_ICON}">${icon('i-clock', 12)}${esc(tile.reservation.time)}</span>`),
          line(truncated(tile.reservation.name)),
        ]
      : [line(reservedWord(tile)), line(`${capacity(tile)}${truncated(tile.reservation.name)}`), tile.lateBy ? line(lateMark(tile)) : '']
  const free = line(`${truncated(tile.statusLabel)}${capacity(tile)}`)
  if (!tile.later) return [free]
  return [
    free,
    line(narrow ? `<span class="inline-flex items-center gap-1 tabular-nums${INFO_ICON}">${icon('i-cal', 12)}${esc(tile.reservation.time)}</span>` : bookedBand(tile)),
  ]
}

// The tooltip of a table says what its accessible name says.
function planTile(tile) {
  const tall = tile.h > tile.w
  const [before, after] = chairs(tile)
  return `<button type="button" class="pos-table ${tile.status} ${tall ? 'v' : 'h'} relative h-full min-h-0 w-full min-w-0 rounded-lg [[dir=rtl]_&]:[direction:rtl] ${FOCUS_RING} ${TOUCH} ${DISABLED}${tile.own ? ` ${OWN}` : ''}" style="grid-column:${tile.col} / span ${tile.w};grid-row:${tile.row} / span ${tile.h}" id="pos-table-${tile.id}" data-action="table" data-id="${esc(tile.id)}" data-fk="table-${esc(tile.id)}" aria-label="${esc(tile.ariaLabel)}" title="${esc(tile.ariaLabel)}"${tile.disabled ? ' disabled' : ''}>
    ${before}<span class="pos-table-body flex flex-col items-center justify-center gap-1 p-1">${chip(tile)}<span class="flex w-full min-w-0 flex-col items-center text-body text-muted">${tileLines(tile, tile.w === 1).join('')}${waiterLine(tile, tile.w === 1)}</span></span>${after}
  </button>`
}

// Grid card: the chip and the status, the table picture beside the seats and
// minutes, then the order or the booking.
function gridTile(tile) {
  const [before, after] = chairs(tile)
  const extra = [
    tile.billPrinted ? line(billMark(tile)) : '',
    tile.lateBy ? line(lateMark(tile)) : '',
  ].join('')
  const bottom = tile.later ? `<span class="mt-auto text-small">${bookedBand(tile)}</span>` : tile.detail ? `<span class="mt-auto text-body tabular-nums text-ink">${esc(tile.detail)}</span>` : ''
  const waiter = tile.waiter ? `<span class="flex min-w-0 items-center gap-2 text-small text-muted">${waiterBadge(tile)}${truncated(tile.waiter.name)}</span>` : ''
  return `<li class="min-w-0"><button type="button" class="pos-table ${tile.status} flex h-full w-full rounded-lg text-start ${FOCUS_RING} ${TOUCH} ${DISABLED}${tile.own ? ` ${OWN}` : ''}" id="pos-table-${tile.id}" data-action="table" data-id="${esc(tile.id)}" data-fk="table-${esc(tile.id)}" aria-label="${esc(tile.ariaLabel)}" title="${esc(tile.ariaLabel)}"${tile.disabled ? ' disabled' : ''}>
    <span class="pos-table-body flex w-full flex-col gap-3 p-3">
      <span class="flex items-center justify-between gap-2">${chip(tile)}<span class="inline-flex min-w-0 items-center gap-1 text-small font-semibold text-muted${tile.status === 'reserved' ? INFO_ICON : ''}">${statusIcon(tile.status)}${truncated(tile.statusLabel)}</span></span>
      <span class="flex min-w-0 items-center gap-3 text-small text-muted"><span class="pos-table-mini${tile.h > tile.w ? ' v' : ''}" aria-hidden="true">${before}<span class="pos-table-mini-top"></span>${after}</span><span class="flex min-w-0 flex-col gap-0.5"><span>${esc(tile.seatsLabel)}</span>${timer(tile)}${extra}</span></span>
      ${bottom}
      ${waiter}
    </span>
  </button></li>`
}

const SWATCH = status =>
  status === 'cleaning'
    ? '<span class="size-3 flex-none rounded-sm border-2 border-dashed border-[var(--ds-border-bold)]" aria-hidden="true"></span>'
    : `<span class="pos-table ${status} size-3 flex-none rounded-sm bg-[var(--table-chip-bg)]" aria-hidden="true"></span>`

// How many tables are in each state, as a plain legend.
const countsMarkup = (counts, label) =>
  `<p class="m-0 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-small text-muted" role="group" aria-label="${esc(label)}">${counts
    .map(entry => `<span class="inline-flex items-center gap-1.5 whitespace-nowrap tabular-nums">${SWATCH(entry.status)}${esc(entry.text)}</span>`)
    .join('')}</p>`

const floorsMarkup = (floors, current, label) =>
  selectInput({id: 'pos-floor', value: current, options: floors, extra: {class: `${SELECT_CONTROL_CLASS} touch:min-h-11`, 'aria-label': label, 'data-pos-floor': true}})

const keyRow = (mark, name, note = '') =>
  `<li class="flex items-start gap-3"><span class="inline-flex h-5 w-8 flex-none items-center justify-center" aria-hidden="true">${mark}</span><span class="min-w-0 text-dense text-ink">${esc(name)}${note ? `<span class="block text-small text-muted">${esc(note)}</span>` : ''}</span></li>`
const keySection = (heading, rows) =>
  `<section><h3 class="m-0 mb-2 text-small font-semibold text-muted">${esc(heading)}</h3><ul class="m-0 grid list-none gap-2 p-0">${rows.join('')}</ul></section>`
const WARN_ICON = name => `<span class="inline-flex text-[var(--ds-icon-warning)]">${icon(name, 14)}</span>`

// The key: an icon button that opens a short guide to the colours and
// symbols, in three groups. Its tooltip says what it is for. It opens above
// the bar of the plan, and below the legend of the grid.
function keyMarkup({labels, status, placement}) {
  const k = labels.key
  const side = placement === 'above' ? 'bottom-full mb-2' : 'top-full mt-2'
  return `<span class="relative inline-flex flex-none">
    <button type="button" class="ibtn ${FOCUS_RING}" data-keytoggle aria-expanded="false" aria-controls="pos-table-key" aria-label="${esc(k.tip)}" title="${esc(k.tip)}">${icon('i-info', 16)}</button>
    <div class="absolute end-0 z-30 grid max-h-[min(34rem,60vh,var(--key-room,100vh))] w-72 max-w-[calc(100vw-2rem)] gap-4 overflow-y-auto rounded-lg border border-line bg-surface p-3 [box-shadow:var(--shadow-2)] ${side}" id="pos-table-key" data-key-panel role="group" aria-label="${esc(k.title)}" hidden>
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

// Zoom, fit, centre and full screen. The last three say their names where the
// frame has the room (shell.css), and keep them as tooltips where it has not.
const toolsMarkup = labels => {
  const tools = labels.tools
  const button = (action, label, iconName, {word = false, extra = ''} = {}) =>
    `<button type="button" class="ibtn ${FOCUS_RING}${extra ? ' aria-pressed:bg-[var(--accent-soft)]' : ''}" data-canvas="${action}"${extra} aria-label="${esc(label)}" title="${esc(label)}">${icon(iconName, 16)}${word ? `<span class="pos-canvas-word">${esc(label)}</span>` : ''}</button>`
  return `<span class="pos-canvas-tools">
    <span class="inline-flex items-center gap-0.5" dir="ltr">
      ${button('out', tools.zoomOut, 'i-minus')}
      <span class="min-w-11 text-center text-small tabular-nums text-muted" data-canvas-zoom>100%</span>
      ${button('in', tools.zoomIn, 'i-plus')}
    </span>
    <span class="mx-1 h-5 w-px bg-line" aria-hidden="true"></span>
    ${button('fit', tools.fit, 'i-panel', {word: true})}
    ${button('center', tools.center, 'i-frame-center', {word: true})}
    ${button('fs', tools.fullscreen, 'i-expand', {word: true, extra: ' aria-pressed="false"'})}
  </span>`
}

export function tablesMarkup({view, floors, floor, counts, tiles, labels, action = '', notice = '', keyStatus}) {
  const planGrid = `<div class="grid w-full min-w-0 grid-cols-8 gap-4 p-4 [grid-auto-rows:8.5rem]" dir="ltr" role="group" aria-label="${esc(labels.plan)}">${tiles.map(planTile).join('')}</div>`
  // The floor on one side, the screen's actions and the view switch on the other.
  // On a phone they wrap one by one, so the floor shares its row with an action.
  const head = `<div class="flex flex-wrap items-center justify-between gap-2">
      ${floorsMarkup(floors, floor, labels.floor)}
      <div class="ms-auto flex flex-wrap items-center justify-end gap-2 max-sm:contents max-sm:[&>:first-child]:ms-auto max-sm:[&>:last-child]:ms-auto">
        ${action}
        <div class="[&>div]:flex [&_button]:flex-1 [&_button]:justify-center [&_button]:whitespace-nowrap touch:[&_button]:min-h-11">${segmented({label: 'Table view', views: [['plan', 'Floor plan'], ['grid', 'Grid']], current: view, dataAttr: 'data-pos-table-view'})}</div>
      </div>
    </div>
    ${notice}`
  const legend = placement => `${countsMarkup(counts, labels.status)}${keyMarkup({labels, status: keyStatus, placement})}`
  // The head is inside the canvas, so full screen keeps it.
  const body =
    view === 'plan'
      ? `<div class="pos-canvas" data-canvas-wrap>
          ${head}
          <div class="pos-canvas-frame">
            <div class="pos-canvas-viewport" data-canvas-viewport tabindex="0" role="group" aria-label="${esc(labels.canvas)}">
              <div class="pos-canvas-inner" data-canvas-inner data-canvas-sig="${esc(floor)}">${planGrid}</div>
            </div>
            <div class="pos-canvas-bar" data-canvas-overlay>
              <div class="pos-canvas-legend">${legend('above')}</div>
              <span class="pos-canvas-sep" aria-hidden="true"></span>
              ${toolsMarkup(labels)}
            </div>
          </div>
        </div>`
      : `${head}
        <div class="flex items-center justify-between gap-3">${legend('below')}</div>
        <ul class="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] gap-3 p-0" aria-label="${esc(labels.plan)}">${tiles.map(gridTile).join('')}</ul>`
  // No heading: the Tables tab above already names the screen.
  return `<section class="flex min-h-0 flex-1 flex-col gap-3" aria-label="${esc(labels.title)}">
    ${body}
  </section>`
}
