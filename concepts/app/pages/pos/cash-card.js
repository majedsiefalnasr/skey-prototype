// One cash movement as a data-list card: the amount, why, who recorded it,
// when and where. Card classes are passed in by pages/list-cards.js.
import {encodeHtml} from '../../core/locale.js'
import {posCardFact} from './card-fact.js'

export function renderPosCashCard(row, {cardClass, identityClass}) {
  const fact = (label, value, wide = false) => posCardFact(label, value, {wide, dash: true})
  return `<article class="${cardClass} data-record-card-pos touch:gap-4" role="listitem" data-list-row-key="${encodeHtml(row.id)}">
    <header class="data-record-card-header flex min-w-0 items-start gap-2">
      <div class="${identityClass}"><div><strong>${encodeHtml(row.amount)}</strong><span>${encodeHtml(row.reason)}</span></div></div>
    </header>
    <dl class="m-0! grid grid-cols-2 gap-x-3 gap-y-2">
      ${fact('POS point', row.point)}
      ${fact('Cashier', row.cashier)}
      ${fact('Recorded on', row.recorded, true)}
      ${fact('Note', row.note, true)}
    </dl>
    <footer class="mt-auto grid border-t border-line pt-2">${row.actionHtml}</footer>
  </article>`
}
