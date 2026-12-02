// One POS point as a data-list card: name and branch, status (and an
// offline badge with what is waiting to sync), allowed order types, cashier
// and last closing date. It never shows what the drawer holds: the cashier
// counts it blind. A point missing a setup says what and who fixes it, and a
// shift waiting for clearance shows its age. The card's main action opens
// the point; a point that cannot be opened says why.
// Card classes are passed in by pages/list-cards.js (importing them here
// would make the two modules import each other).
import {encodeHtml, uiLocale} from '../../core/locale.js'
import {POS_POINT_STATUSES} from '../../prototype/fixtures/pos.js'

const ORDER_TYPE_ICON = {'dine-in': 'i-bowl', takeaway: 'i-archive', delivery: 'i-location', 'in-store': 'i-home'}

export function renderPosPointCard(row, {dataListIcon, cardClass, identityClass}) {
  const {t} = uiLocale
  const status = POS_POINT_STATUSES[row.status]
  const id = encodeHtml(row.id)
  const openable = !row.blocked && (row.status === 'available' || row.status === 'mine')
  const orderTypes = row.orderTypes
    .map(
      type =>
        `<li class="inline-flex min-h-7 items-center gap-1.5 rounded-md bg-[var(--line-2)] px-2 text-small text-ink">${dataListIcon(ORDER_TYPE_ICON[type.id], 14)}${encodeHtml(type.label)}</li>`
    )
    .join('')
  const fact = (label, value) =>
    `<div class="min-w-0"><dt class="mb-0.5! text-small text-muted">${encodeHtml(t(label))}</dt><dd class="m-0! truncate text-dense font-semibold text-ink">${encodeHtml(value || '—')}</dd></div>`
  const setup = row.issues.length
    ? `<ul class="m-0 grid list-none gap-1 rounded-md bg-[var(--warn-bg)] p-2 text-small text-[var(--warn-ink)]" aria-label="${encodeHtml(t('Setup needed'))}">${row.issues
        .map(issue => `<li><strong class="font-semibold">${encodeHtml(issue.label)}</strong> ${encodeHtml(issue.fix)}</li>`)
        .join('')}</ul>`
    : ''
  const waiting = row.clearanceLabel
    ? `<p class="m-0 flex items-center gap-1.5 text-small text-muted">${dataListIcon('i-clock', 14)}${encodeHtml(row.clearanceLabel)}</p>`
    : ''
  const action = openable
    ? `<button type="button" class="lbtn pri w-full justify-center touch:min-h-11" data-list-open-record="${id}">${encodeHtml(row.actionLabel)}</button>`
    : `<p class="m-0 flex min-h-8 items-center gap-1.5 text-small text-muted">${dataListIcon(row.status === 'in-use' ? 'i-user' : 'i-lock', 14)}${encodeHtml(row.blocked ? t('A shift cannot start yet') : row.reason)}</p>`
  return `<article class="${cardClass} data-record-card-pos touch:gap-4" role="listitem" data-list-row-key="${id}" data-pos-status="${encodeHtml(row.status)}">
    <header class="data-record-card-header flex min-w-0 flex-wrap items-start gap-x-2 gap-y-1 [&>[data-list-open-record]]:min-w-36">
      <button class="${identityClass}" type="button" data-list-open-record="${id}" aria-label="${encodeHtml(`${row.name}, ${row.statusLabel}`)}"><div><strong>${encodeHtml(row.name)}</strong><span>${encodeHtml(row.branchLabel)}</span></div></button>
      <span class="ms-auto flex flex-none flex-wrap justify-end gap-1"><span class="badge ${row.blocked ? 'warn' : status.tone}">${encodeHtml(row.statusLabel)}</span>${row.offline ? `<span class="badge warn">${encodeHtml(row.offlineLabel)}</span>` : ''}</span>
    </header>
    <ul class="m-0 flex list-none flex-wrap gap-1.5 p-0" aria-label="${encodeHtml(t('Order types'))}">${orderTypes}</ul>
    ${setup}
    <dl class="m-0! grid grid-cols-2 gap-x-3 gap-y-2">
      ${fact('Cashier', row.cashier)}
      ${fact('Last closing date', row.lastClosing)}
    </dl>
    ${waiting}
    <footer class="border-t border-line pt-2">${action}</footer>
  </article>`
}
