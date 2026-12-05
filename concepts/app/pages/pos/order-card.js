// One POS order as a data-list card, laid out like the Invoices card: number,
// order type and time with the status badge (and a returned badge on a paid
// order with returned items), a snapshot with the table or customer and the
// guests (dine in) and item count beside the total, then the cashier and how
// long an open order has been open. The card's action opens the
// order (in progress or held), or shows a paid, cancelled or returned one.
// Card classes are passed in by pages/list-cards.js, as for POS points.
import {encodeHtml, uiLocale} from '../../core/locale.js'
import {POS_ORDER_STATUSES, POS_RETURN_STATES} from '../../prototype/fixtures/pos.js'

const ORDER_TYPE_ICON = {'dine-in': 'i-bowl', takeaway: 'i-archive', delivery: 'i-location'}

export function renderPosOrderCard(row, {dataListIcon, cardClass, identityClass}) {
  const {t} = uiLocale
  const status = POS_ORDER_STATUSES[row.status]
  const id = encodeHtml(row.id)
  const fact = (label, value) =>
    `<div class="min-w-0"><dt class="mb-0.5! text-small text-muted">${encodeHtml(t(label))}</dt><dd class="m-0! truncate text-dense font-semibold text-ink">${encodeHtml(value)}</dd></div>`
  const closed = ['paid', 'canceled', 'return'].includes(row.status)
  const actionLabel = row.status === 'paid' || row.status === 'return' ? 'View bill' : row.status === 'canceled' ? 'View order' : 'Open order'
  const returned = row.returnState ? `<span class="badge ${POS_RETURN_STATES[row.returnState].tone}">${encodeHtml(row.returnStateLabel)}</span>` : ''
  const action = `<button type="button" class="lbtn ${closed ? 'out ' : 'pri '}w-full justify-center touch:min-h-11" data-list-open-record="${id}">${encodeHtml(t(actionLabel))}</button>`
  const facts = [['Cashier', row.cashier], row.openFor && ['Open for', row.openFor]].filter(Boolean)
  const counts = [row.guestsLabel, row.itemsLabel].filter(Boolean).join(' · ')
  // A flex column, not the shared grid, as on the POS point card: the footer
  // takes any spare height, so the actions in a row line up.
  return `<article class="${cardClass} data-record-card-pos flex! flex-col touch:gap-4" role="listitem" data-list-row-key="${id}" data-pos-status="${encodeHtml(row.status)}">
    <header class="data-record-card-header flex min-w-0 items-start gap-2">
      <button class="${identityClass}" type="button" data-list-open-record="${id}" aria-label="${encodeHtml(`${row.numberLabel}, ${row.statusLabel}`)}"><div><strong>${encodeHtml(row.numberLabel)}</strong><span>${encodeHtml(row.typeLabel)} · ${encodeHtml(row.time)}</span></div></button>
      <span class="flex max-w-3/5 flex-none flex-wrap justify-end gap-1"><span class="badge ${status.tone}">${encodeHtml(row.statusLabel)}</span>${returned}</span>
    </header>
    <div class="data-record-card-snapshot grid grid-cols-[minmax(0,1fr)_auto] items-end gap-5 rounded-md bg-[var(--line-2)] px-3 py-3 [&>div]:min-w-0 [&_small]:block [&_small]:text-small [&_small]:text-muted [&_span]:block [&_span]:text-small [&_span]:text-muted">
      <div><span>${encodeHtml(row.placeLabel)}</span><strong class="my-0.5! flex min-w-0 items-center gap-1.5 text-body text-ink [&_svg]:flex-none [&_svg]:text-muted">${dataListIcon(ORDER_TYPE_ICON[row.type], 14)}<b class="min-w-0 truncate font-semibold">${encodeHtml(row.placeValue)}</b></strong><small class="truncate">${encodeHtml(counts)}</small></div>
      <div class="text-end"><span>${encodeHtml(t('Total'))}</span><strong class="my-0.5! block truncate text-card-title text-accent tabular-nums">${encodeHtml(row.total)}</strong></div>
    </div>
    <dl class="m-0! grid grid-cols-2 gap-x-3 gap-y-2">${facts.map(([label, value]) => fact(label, value)).join('')}</dl>
    <footer class="mt-auto border-t border-line pt-2">${action}</footer>
  </article>`
}
