// One POS return as a data-list card: return number, the order it came from,
// the customer, the refund and why it was returned. Its footer opens the
// details or prints the receipt. Card classes are passed in by
// pages/list-cards.js, as for refunds.
import {encodeHtml} from '../../core/locale.js'
import {posCardFact} from './card-fact.js'

export function renderPosReturnCard(row, {cardClass, identityClass}) {
  const id = encodeHtml(row.id)
  const fact = (label, value, wide = false) => posCardFact(label, value, {wide, dash: true})
  return `<article class="${cardClass} data-record-card-pos touch:gap-4" role="listitem" data-list-row-key="${id}" data-order="${id}">
    <header class="data-record-card-header flex min-w-0 items-start gap-2">
      <div class="${identityClass}"><div><strong>${encodeHtml(row.number)}</strong><span>${encodeHtml(row.customer)}</span></div></div>
    </header>
    <dl class="m-0! grid grid-cols-2 gap-x-3 gap-y-2">
      ${fact('Refund', row.amount)}
      ${fact('Original order', row.original)}
      ${fact('Reason', row.reason, true)}
      ${fact('Returned on', row.returned, true)}
      ${fact('POS point', row.point, true)}
    </dl>
    <footer class="mt-auto grid grid-cols-2 gap-2 border-t border-line pt-2">${row.actionHtml}</footer>
  </article>`
}
