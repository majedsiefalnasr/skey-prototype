// One deferred refund as a data-list card: return number, customer, amount,
// why it waits and who took the return. A waiting one is paid from the
// card; a paid one says who paid it and when.
// Card classes are passed in by pages/list-cards.js, as for POS points.
import {encodeHtml} from '../../core/locale.js'
import {posCardFact} from './card-fact.js'

export function renderPosRefundCard(row, {cardClass, identityClass}) {
  const id = encodeHtml(row.id)
  const fact = (label, value, wide = false) => posCardFact(label, value, {wide, dash: true})
  const action =
    row.status === 'due'
      ? `<button type="button" class="lbtn pri w-full justify-center touch:min-h-11" data-pos-pay-refund data-refund-id="${id}"${row.blocked ? ' disabled aria-describedby="pos-refunds-blocked"' : ''}>${encodeHtml(row.payLabel)}</button>`
      : `<p class="m-0 flex min-h-8 items-center text-small text-muted">${encodeHtml(`${row.statusLabel}: ${row.paidLabel}`)}</p>`
  return `<article class="${cardClass} data-record-card-pos touch:gap-4" role="listitem" data-list-row-key="${id}" data-pos-status="${encodeHtml(row.status)}">
    <header class="data-record-card-header flex min-w-0 items-start gap-2">
      <div class="${identityClass}"><div><strong>${encodeHtml(row.number)}</strong><span>${encodeHtml(row.customer)}</span></div></div>
      <span class="ms-auto flex flex-none"><span class="badge ${row.status === 'due' ? 'warn' : 'ok'}">${encodeHtml(row.statusLabel)}</span></span>
    </header>
    <dl class="m-0! grid grid-cols-2 gap-x-3 gap-y-2">
      ${fact('Amount', row.amount)}
      ${fact('Original order', row.original)}
      ${fact('Why it waits', row.reason, true)}
      ${fact('Returned on', row.returned, true)}
      ${fact('POS point', row.point, true)}
    </dl>
    <footer class="mt-auto grid gap-2 border-t border-line pt-2">${action}<button type="button" class="lbtn out w-full justify-center touch:min-h-11" data-action="details" data-record="${id}" aria-label="${encodeHtml(row.detailsName)}">${encodeHtml(row.detailsLabel)}</button></footer>
  </article>`
}
