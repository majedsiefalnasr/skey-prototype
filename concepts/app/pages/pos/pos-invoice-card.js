// One POS invoice as a data-list card: its number, the customer, the total and
// how it was paid. Its footer opens the details or prints the invoice. Card
// classes are passed in by pages/list-cards.js, as for returns and refunds.
import {encodeHtml, uiLocale} from '../../core/locale.js'

export function renderPosInvoiceCard(row, {cardClass, identityClass}) {
  const {t} = uiLocale
  const id = encodeHtml(row.id)
  const fact = (label, value, wide = false) =>
    `<div class="min-w-0${wide ? ' col-span-2' : ''}"><dt class="mb-0.5! text-small text-muted">${encodeHtml(t(label))}</dt><dd class="m-0! text-dense font-semibold text-ink [overflow-wrap:anywhere]">${encodeHtml(value || '—')}</dd></div>`
  const returned = row.returnLabel ? `<span class="badge ${row.returnTone} flex-none">${encodeHtml(row.returnLabel)}</span>` : ''
  return `<article class="${cardClass} data-record-card-pos flex! flex-col touch:gap-4" role="listitem" data-list-row-key="${id}" data-order="${id}">
    <header class="data-record-card-header flex min-w-0 items-start gap-2">
      <div class="${identityClass} cursor-default"><div><strong>${encodeHtml(row.number)}</strong><span>${encodeHtml(row.customer)}</span></div></div>
      ${returned}
    </header>
    <dl class="m-0! grid grid-cols-2 gap-x-3 gap-y-2">
      ${fact('Total', row.amount)}
      ${fact('Items', row.itemsLabel)}
      ${fact('Payment', row.payment, true)}
      ${fact('Type', row.typeLabel)}
      ${fact('POS point', row.point)}
      ${fact('Sold on', row.sold, true)}
    </dl>
    <footer class="mt-auto grid grid-cols-2 gap-2 border-t border-line pt-2">${row.actionHtml}</footer>
  </article>`
}
