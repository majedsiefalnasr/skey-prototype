// One POS point as a data-list card, laid out like the Customers card: name
// and branch with a status badge (and an offline badge with what is waiting
// to sync), a shift summary (who sells here and since when, or why nobody
// does) beside the last closing date, allowed order types, and the main
// action. It never shows what the drawer holds: the cashier counts it blind.
// A point missing a setup says what and who fixes it; a point that cannot be
// opened says why in place of the action.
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
    .map(type => `<span class="inline-flex items-center gap-1">${dataListIcon(ORDER_TYPE_ICON[type.id], 14)}${encodeHtml(type.label)}</span>`)
    .join('')
  const setup = row.issues.length
    ? `<ul class="m-0 grid list-none gap-1 rounded-md bg-[var(--warn-bg)] p-2 text-small text-[var(--warn-ink)]" aria-label="${encodeHtml(t('Setup needed'))}">${row.issues
        .map(
          issue =>
            `<li class="flex gap-2">${dataListIcon('i-warn', 14)}<span><strong class="font-semibold">${encodeHtml(issue.label)}</strong> ${encodeHtml(issue.fix)}</span></li>`
        )
        .join('')}</ul>`
    : ''
  const action = openable
    ? `<button type="button" class="lbtn pri w-full justify-center touch:min-h-11" data-list-open-record="${id}">${encodeHtml(row.actionLabel)}</button>`
    : `<p class="m-0 flex min-h-8 items-center gap-1.5 text-small text-muted touch:min-h-11 [body.density-compact_&]:min-h-7">${dataListIcon(row.status === 'in-use' ? 'i-user' : 'i-lock', 14)}${encodeHtml(row.blocked ? t('A shift cannot start yet') : row.reason)}</p>`
  // A flex column, not the shared grid: a card stretched to the tallest card
  // in its row would share the spare height between its rows. The footer
  // takes it instead, so the actions in a row line up.
  return `<article class="${cardClass} data-record-card-pos flex! flex-col touch:gap-4" role="listitem" data-list-row-key="${id}" data-pos-status="${encodeHtml(row.status)}">
    <header class="data-record-card-header flex min-w-0 items-start gap-2">
      <button class="${identityClass}" type="button" data-list-open-record="${id}" aria-label="${encodeHtml(`${row.name}, ${row.statusLabel}`)}"><div><strong>${encodeHtml(row.name)}</strong><span>${encodeHtml(row.branchLabel)}</span></div></button>
      <span class="flex max-w-3/5 flex-none flex-wrap justify-end gap-1"><span class="badge ${row.blocked ? 'warn' : status.tone}">${encodeHtml(row.statusLabel)}</span>${row.offline ? `<span class="badge warn">${encodeHtml(row.offlineLabel)}</span>` : ''}</span>
    </header>
    <div class="data-record-card-snapshot grid grid-cols-[minmax(0,1fr)_auto] items-end gap-5 rounded-md bg-[var(--line-2)] px-3 py-3 [&>div]:min-w-0 [&_small]:block [&_small]:text-small [&_small]:text-muted [&_span]:block [&_span]:text-small [&_span]:text-muted">
      <div><span>${encodeHtml(t('Shift'))}</span><strong class="my-0.5! block truncate text-body ${row.status === 'mine' ? 'text-accent-selected-ink' : 'text-ink'}">${encodeHtml(row.shiftLabel)}</strong><small>${encodeHtml(row.shiftNote)}</small></div>
      <div class="text-end"><span>${encodeHtml(t('Last closing'))}</span><strong class="my-0.5! block truncate text-subtitle text-ink">${encodeHtml(row.lastClosing)}</strong></div>
    </div>
    ${setup}
    <dl class="m-0!"><div class="min-w-0"><dt class="mb-0.5! text-small text-muted">${encodeHtml(t('Order types'))}</dt><dd class="m-0! flex flex-wrap gap-x-3 gap-y-0.5 text-dense font-semibold text-ink [&_svg]:text-muted">${orderTypes}</dd></div></dl>
    <footer class="mt-auto border-t border-line pt-2">${action}</footer>
  </article>`
}
