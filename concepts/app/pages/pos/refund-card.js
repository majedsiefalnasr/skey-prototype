// One deferred refund as a data-list card: return number, customer, amount,
// why it waits and who took the return. A waiting one is paid from the
// card; a paid one says who paid it and when.
// Card classes are passed in by pages/list-cards.js, as for POS points.
import {encodeHtml, uiLocale} from '../../core/locale.js'

export function renderPosRefundCard(row, {cardClass, identityClass}) {
  const {t} = uiLocale
  const id = encodeHtml(row.id)
  const fact = (label, value, wide = false) =>
    `<div class="min-w-0${wide ? ' col-span-2' : ''}"><dt class="mb-0.5! text-small text-muted">${encodeHtml(t(label))}</dt><dd class="m-0! text-dense font-semibold text-ink [overflow-wrap:anywhere]">${encodeHtml(value || '—')}</dd></div>`
  const action =
    row.status === 'due'
      ? `<button type="button" class="lbtn pri w-full justify-center touch:min-h-11" data-list-open-record="${id}" data-pos-pay-refund${row.blocked ? ' disabled aria-describedby="pos-refunds-blocked"' : ''}>${encodeHtml(row.payLabel)}</button>`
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
    <footer class="mt-auto border-t border-line pt-2">${action}</footer>
  </article>`
}
