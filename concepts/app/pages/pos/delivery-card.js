// One delivery order as a data-list card, laid out like the POS order card:
// number and area with the status (and a Late badge), a snapshot with the
// customer beside the total, the facts, then the one next step at the foot.
// The row comes from pages/pos/delivery-orders.js, which also builds the footer
// (`row.footerHtml`) because its buttons act on the order.
// Card classes are passed in by pages/list-cards.js, as for POS orders.
import {encodeHtml, uiLocale} from '../../core/locale.js'
import {posCardFact} from './card-fact.js'

export function renderDeliveryOrderCard(row, {dataListIcon, cardClass, identityClass}) {
  const {t} = uiLocale
  const id = encodeHtml(row.id)
  const fact = (label, value) =>
    `<div class="min-w-0"><dt class="mb-0.5! text-small text-muted">${encodeHtml(t(label))}</dt><dd class="m-0! truncate text-dense font-semibold text-ink">${encodeHtml(value)}</dd></div>`
  const late = row.late ? `<span class="badge warn">${encodeHtml(t('Late'))}</span>` : ''
  return `<article class="${cardClass} data-record-card-pos flex! flex-col touch:gap-4" role="listitem" data-list-row-key="${id}" data-delivery-status="${encodeHtml(row.status)}" data-order="${id}">
    <header class="data-record-card-header flex min-w-0 items-start gap-2">
      <div class="${identityClass.replace(' hover:[&_strong]:text-accent hover:[&_strong]:underline', '')} cursor-default"><div><strong>${encodeHtml(row.numberLabel)}</strong><span>${encodeHtml(row.customer)}</span></div></div>
      <span class="flex max-w-3/5 flex-none flex-wrap justify-end gap-1"><span class="badge ${row.statusTone}" data-state-indicator>${encodeHtml(row.statusLabel)}</span>${late}</span>
    </header>
    <div class="data-record-card-snapshot grid grid-cols-[minmax(0,1fr)_auto] items-end gap-5 rounded-md bg-[var(--line-2)] px-3 py-3 [&>div]:min-w-0 [&_small]:block [&_small]:text-small [&_small]:text-muted [&_span]:block">
      <div><span class="text-small text-muted">${encodeHtml(t('Area'))}</span><strong class="my-0.5! flex min-w-0 items-center gap-1.5 text-body text-ink [&_svg]:flex-none [&_svg]:text-muted">${dataListIcon('i-location', 14)}<b class="min-w-0 truncate">${encodeHtml(row.area)}</b></strong><small class="truncate">${encodeHtml(row.address)}</small></div>
      <div class="text-end"><span class="text-small text-muted">${encodeHtml(t('Total'))}</span><strong class="my-0.5! block truncate text-card-title text-accent tabular-nums">${encodeHtml(row.total)}</strong></div>
    </div>
    <dl class="m-0! grid grid-cols-2 gap-x-3 gap-y-2">${fact('Payment', row.paymentLabel)}${fact('Driver', row.driverName)}${fact('Items', String(row.units))}${fact('Time', row.ageLabel)}</dl>
    <footer class="mt-auto grid gap-2 border-t border-line pt-2">${row.footerHtml}</footer>
  </article>`
}
