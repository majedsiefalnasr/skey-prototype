// One closed shift as a data-list card: the POS point and who worked it, what
// the drawer should have held against what was counted, the difference, then
// the other payment methods, notes and the accountant's buttons. The parts are
// prepared by pages/pos/clearance.js; card classes come from pages/list-cards.js.
import {encodeHtml, uiLocale} from '../../core/locale.js'

export function renderPosClearanceCard(row, {cardClass, identityClass, overflow}) {
  const {t} = uiLocale
  const id = encodeHtml(row.id)
  const snap = (label, value, note = '', tone = 'text-ink') =>
    `<div class="min-w-0"><div class="text-small text-muted">${encodeHtml(t(label))}</div><div class="text-body font-semibold tabular-nums [overflow-wrap:anywhere] ${tone}">${encodeHtml(value)}</div>${note ? `<div class="text-small text-muted">${encodeHtml(note)}</div>` : ''}</div>`
  const time = (label, value) =>
    `<div class="min-w-0"><dt class="mb-0.5! text-small text-muted">${encodeHtml(t(label))}</dt><dd class="m-0! text-dense font-semibold text-ink">${encodeHtml(value)}</dd></div>`
  return `<article class="${cardClass} data-record-card-pos flex! flex-col touch:gap-4" role="listitem" data-list-row-key="${id}" data-shift="${id}" data-point="${encodeHtml(row.pointId)}" data-status="${encodeHtml(row.status)}">
    <header class="data-record-card-header flex min-w-0 items-start gap-2">
      <div class="${identityClass}"><div><strong>${encodeHtml(row.name)}</strong><span>${encodeHtml(row.branchLabel)} · <bdi>${encodeHtml(row.cashier)}</bdi></span></div></div>
      <span class="badge ${encodeHtml(row.statusTone)} ms-auto shrink-0">${encodeHtml(row.statusLabel)}</span>
    </header>
    <dl class="m-0! grid grid-cols-2 gap-x-3 gap-y-2">
      ${time('Opened at', row.openedLabel)}
      ${time('Closed at', row.closedLabel)}
      ${row.waitingLabel ? `<div class="col-span-2 text-dense font-semibold text-ink">${encodeHtml(row.waitingLabel)}</div>` : ''}
    </dl>
    <div data-record-card-snapshot class="grid grid-cols-3 gap-3 rounded-md bg-[var(--line-2)] px-3 py-3">
      ${snap('Expected', row.expected)}
      ${snap('Counted', row.counted, row.countedNote)}
      ${snap('Difference', row.differenceLabel, '', row.differenceTone)}
    </div>
    <dl class="m-0! grid grid-cols-2 gap-x-3 gap-y-2">${row.factsHtml}</dl>
    ${row.methodsHtml}
    ${row.notesHtml}
    <footer class="mt-auto flex flex-wrap items-center gap-3 border-t border-line pt-2 [&>span]:w-full [&_.lbtn]:flex-1 [&_.lbtn]:justify-center ${overflow ? 'max-sm:[&>span]:w-auto max-sm:[&>span]:flex-1' : ''}">
      ${row.footerHtml}
      ${overflow ? `<div class="hidden flex-none max-sm:block touch:[&_summary]:min-h-11">${overflow}</div>` : ''}
    </footer>
  </article>`
}
