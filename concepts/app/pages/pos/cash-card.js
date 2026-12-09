// One cash movement as a data-list card: the amount, why, who recorded it,
// when and where. Card classes are passed in by pages/list-cards.js.
import {encodeHtml, uiLocale} from '../../core/locale.js'

export function renderPosCashCard(row, {cardClass, identityClass}) {
  const {t} = uiLocale
  const fact = (label, value, wide = false) =>
    `<div class="min-w-0${wide ? ' col-span-2' : ''}"><dt class="mb-0.5! text-small text-muted">${encodeHtml(t(label))}</dt><dd class="m-0! text-dense font-semibold text-ink [overflow-wrap:anywhere]">${encodeHtml(value || '—')}</dd></div>`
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
  </article>`
}
