// One POS point as a data-list card: name and branch, status (and an
// offline badge with what is waiting to sync), allowed order types, last
// closing date, cash balance and cashier. The card's main action opens the
// point; a point in another cashier's shift or closed says why it cannot.
// Card classes are passed in by pages/list-cards.js (importing them here
// would make the two modules import each other).
import {encodeHtml, uiLocale} from '../../core/locale.js'
import {POS_POINT_STATUSES} from '../../prototype/fixtures/pos.js'

const ORDER_TYPE_ICON = {'dine-in': 'i-bowl', takeaway: 'i-archive', delivery: 'i-location', 'in-store': 'i-home'}

export function renderPosPointCard(row, {dataListIcon, cardClass, identityClass}) {
  const {t} = uiLocale
  const status = POS_POINT_STATUSES[row.status]
  const id = encodeHtml(row.id)
  const openable = row.status === 'available' || row.status === 'mine'
  const orderTypes = row.orderTypes
    .map(
      type =>
        `<li class="inline-flex min-h-7 items-center gap-1.5 rounded-md bg-[var(--line-2)] px-2 text-small text-ink">${dataListIcon(ORDER_TYPE_ICON[type.id], 14)}${encodeHtml(type.label)}</li>`
    )
    .join('')
  const fact = (label, value, wide = false) =>
    `<div class="min-w-0${wide ? ' col-span-2' : ''}"><dt class="mb-0.5! text-small text-muted">${encodeHtml(t(label))}</dt><dd class="m-0! truncate text-dense font-semibold text-ink">${encodeHtml(value || '—')}</dd></div>`
  const action = openable
    ? `<button type="button" class="lbtn pri w-full justify-center [.pos-touch_&]:min-h-11" data-list-open-record="${id}">${encodeHtml(t(row.status === 'mine' ? 'Continue selling' : 'Start selling'))}</button>`
    : `<p class="m-0 flex min-h-8 items-center gap-1.5 text-small text-muted">${dataListIcon(row.status === 'closed' ? 'i-lock' : 'i-user', 14)}${encodeHtml(row.reason)}</p>`
  return `<article class="${cardClass} data-record-card-pos [.pos-touch_&]:gap-4" role="listitem" data-list-row-key="${id}" data-pos-status="${encodeHtml(row.status)}">
    <header class="data-record-card-header flex min-w-0 items-start gap-2">
      <button class="${identityClass}" type="button" data-list-open-record="${id}" aria-label="${encodeHtml(`${row.name}, ${row.statusLabel}`)}"><div><strong>${encodeHtml(row.name)}</strong><span>${encodeHtml(row.branchLabel)}</span></div></button>
      <span class="ms-auto flex flex-none flex-wrap justify-end gap-1"><span class="badge ${status.tone}">${encodeHtml(row.statusLabel)}</span>${row.offline ? `<span class="badge warn">${encodeHtml(row.offlineLabel)}</span>` : ''}</span>
    </header>
    <ul class="m-0 flex list-none flex-wrap gap-1.5 p-0" aria-label="${encodeHtml(t('Order types'))}">${orderTypes}</ul>
    <dl class="m-0! grid grid-cols-2 gap-x-3 gap-y-2">
      ${fact('Cashier', row.cashier, true)}
      ${fact('Last closing date', row.lastClosing)}
      ${fact('Cash balance', row.cashBalanceLabel)}
    </dl>
    <footer class="border-t border-line pt-2">${action}</footer>
  </article>`
}
