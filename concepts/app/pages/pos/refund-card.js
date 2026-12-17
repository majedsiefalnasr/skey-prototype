// One deferred refund as a data-list card: return number, customer, amount,
// why it waits and who took the return. A waiting one is paid from the
// card; a paid one says who paid it and when.
// Card classes are passed in by pages/list-cards.js, as for POS points.
import {encodeHtml} from '../../core/locale.js'
import {icon} from '../../components/collab/fields.js'
import {DATA_MENU_POPOVER_CLASS, DATA_MENU_SUMMARY_CLASS} from '../../components/data-list/menu-classes.js'
import {posCardFact} from './card-fact.js'

export function renderPosRefundCard(row, {cardClass, identityClass}) {
  const id = encodeHtml(row.id)
  const fact = (label, value, wide = false) => posCardFact(label, value, {wide, dash: true})
  const action =
    row.status === 'due'
      ? `<button type="button" class="lbtn pri w-full justify-center touch:min-h-11 max-sm:w-auto max-sm:flex-1" data-pos-pay-refund data-refund-id="${id}"${row.blocked ? ' disabled aria-describedby="pos-refunds-blocked"' : ''}>${encodeHtml(row.payLabel)}</button>`
      : `<p class="m-0 flex min-h-8 items-center text-small text-muted">${encodeHtml(`${row.statusLabel}: ${row.paidLabel}`)}</p>`
  // Waiting refunds: Pay stays, Details moves into the more menu on a phone.
  // A paid refund keeps Details as its one action.
  const detailsButton = (extra = '') =>
    `<button type="button" class="lbtn out w-full justify-center touch:min-h-11${extra}" data-action="details" data-record="${id}" aria-label="${encodeHtml(row.detailsName)}">${encodeHtml(row.detailsLabel)}</button>`
  const details =
    row.status === 'due'
      ? `${detailsButton(' max-sm:hidden!')}<details class="data-menu refund-more relative hidden max-sm:block"><summary class="${DATA_MENU_SUMMARY_CLASS}" aria-label="${encodeHtml(row.moreLabel)}" title="${encodeHtml(row.moreLabel)}">${icon('i-dots')}</summary><div class="${DATA_MENU_POPOVER_CLASS}" role="group">${detailsButton()}</div></details>`
      : detailsButton()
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
    <footer class="mt-auto flex flex-col gap-2 border-t border-line pt-2${row.status === 'due' ? ' max-sm:flex-row max-sm:items-center' : ''}">${action}${details}</footer>
  </article>`
}
