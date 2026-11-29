// One POS order as a data-list card: number, time, order type and place
// (table or customer), item count, total and status. The card's action
// opens the order (in progress or held), or shows a paid, cancelled or
// returned one. A paid order with returned items has a second badge.
// Card classes are passed in by pages/list-cards.js, as for POS points.
import {encodeHtml, uiLocale} from '../../core/locale.js'
import {POS_ORDER_STATUSES, POS_RETURN_STATES} from '../../prototype/fixtures/pos.js'

const ORDER_TYPE_ICON = {'dine-in': 'i-bowl', takeaway: 'i-archive', delivery: 'i-location'}

export function renderPosOrderCard(row, {dataListIcon, cardClass, identityClass}) {
  const {t} = uiLocale
  const status = POS_ORDER_STATUSES[row.status]
  const id = encodeHtml(row.id)
  const fact = (label, value, wide = false) =>
    `<div class="min-w-0${wide ? ' col-span-2' : ''}"><dt class="mb-0.5! text-small text-muted">${encodeHtml(t(label))}</dt><dd class="m-0! truncate text-dense font-semibold text-ink">${encodeHtml(value || '—')}</dd></div>`
  const closed = ['paid', 'canceled', 'return'].includes(row.status)
  const actionLabel = row.status === 'paid' || row.status === 'return' ? 'View bill' : row.status === 'canceled' ? 'View order' : 'Open order'
  const returned = row.returnState ? `<span class="badge ${POS_RETURN_STATES[row.returnState].tone}">${encodeHtml(row.returnStateLabel)}</span>` : ''
  const action = `<button type="button" class="lbtn ${closed ? 'out ' : 'pri '}w-full justify-center [.pos-touch_&]:min-h-11" data-list-open-record="${id}">${encodeHtml(t(actionLabel))}</button>`
  return `<article class="${cardClass} data-record-card-pos [.pos-touch_&]:gap-4" role="listitem" data-list-row-key="${id}" data-pos-status="${encodeHtml(row.status)}">
    <header class="data-record-card-header flex min-w-0 items-start gap-2">
      <button class="${identityClass}" type="button" data-list-open-record="${id}" aria-label="${encodeHtml(`${row.numberLabel}, ${row.statusLabel}`)}"><div><strong>${encodeHtml(row.numberLabel)}</strong><span>${encodeHtml(row.typeLabel)} · ${encodeHtml(row.time)}</span></div></button>
      <span class="ms-auto flex flex-none flex-wrap justify-end gap-1"><span class="badge ${status.tone}">${encodeHtml(row.statusLabel)}</span>${returned}</span>
    </header>
    <p class="m-0 inline-flex min-h-7 items-center gap-1.5 text-small text-ink">${dataListIcon(ORDER_TYPE_ICON[row.type], 14)}${encodeHtml(row.place)}</p>
    <dl class="m-0! grid grid-cols-2 gap-x-3 gap-y-2">
      ${fact('Items', String(row.items))}
      ${fact('Total', row.total)}
      ${fact('Cashier', row.cashier, true)}
    </dl>
    <footer class="border-t border-line pt-2">${action}</footer>
  </article>`
}
