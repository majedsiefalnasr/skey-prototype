// One table booking as a data-list card: the table and who booked it, the time
// and the number of guests, then floor, seats, phone and note. Its footer holds
// Guests arrived and Cancel. Card classes are passed in by pages/list-cards.js.
import {encodeHtml, uiLocale} from '../../core/locale.js'

export function renderPosReservationCard(row, {cardClass, identityClass}) {
  const {t} = uiLocale
  const id = encodeHtml(row.id)
  const fact = (label, value, wide = false) =>
    `<div class="min-w-0${wide ? ' col-span-2' : ''}"><dt class="mb-0.5! text-small text-muted">${encodeHtml(t(label))}</dt><dd class="m-0! text-dense font-semibold text-ink [overflow-wrap:anywhere]">${value}</dd></div>`
  const text = value => encodeHtml(value || '—')
  const badge = row.occupied ? `<span class="badge warn ms-auto shrink-0" id="res-occupied-${id}">${encodeHtml(row.statusLabel)}</span>` : ''
  return `<article class="${cardClass} data-record-card-pos flex! flex-col touch:gap-4" role="listitem" data-list-row-key="${id}" data-table="${id}">
    <header class="data-record-card-header flex min-w-0 items-start gap-2">
      <div class="${identityClass}"><div><strong>${encodeHtml(row.tableName)}</strong><span>${encodeHtml(row.name)}</span></div></div>
      ${badge}
    </header>
    <div data-record-card-snapshot class="grid grid-cols-2 gap-3 rounded-md bg-[var(--line-2)] px-3 py-3">
      <div class="min-w-0"><div class="text-small text-muted">${encodeHtml(t('Time'))}</div><div class="text-heading font-semibold text-ink">${encodeHtml(row.time)}</div></div>
      <div class="min-w-0"><div class="text-small text-muted">${encodeHtml(t('Guests'))}</div><div class="text-heading font-semibold text-ink">${encodeHtml(row.guestsLabel)}</div></div>
    </div>
    <dl class="m-0! grid grid-cols-2 gap-x-3 gap-y-2">
      ${fact('Floor', text(row.floorLabel))}
      ${fact('Seats', text(row.seatsLabel))}
      ${row.phone ? fact('Phone', `<span dir="ltr">${encodeHtml(row.phone)}</span>`, true) : ''}
      ${row.note ? fact('Note', text(row.note), true) : ''}
    </dl>
    <footer class="mt-auto grid grid-cols-2 gap-2 border-t border-line pt-2 [&_.lbtn]:justify-center">${row.actionHtml}</footer>
  </article>`
}
