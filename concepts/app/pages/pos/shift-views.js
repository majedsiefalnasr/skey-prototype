// Dialogs of a shift: the opening count, closing (unpaid orders, blind
// count, review, difference) and the orders handed over to the next shift.
// Markup only; pages/pos owns the steps.
import {SECTION_TITLE_CLASS, field, textarea, textInput} from '../../components/collab/fields.js'
import {TOUCH, keypadMarkup} from './dialog-shell.js'

const startOfDay = time => new Date(time).setHours(0, 0, 0, 0)

// How long a closed shift has waited for its clearance, in calendar days.
export function waitingLabel(closedAt, {t, tr, now = Date.now()}) {
  const days = Math.round((startOfDay(now) - startOfDay(closedAt)) / 86400000)
  if (days < 1) return t('Awaiting clearance since today')
  if (days === 1) return t('Awaiting clearance since yesterday')
  return tr('Awaiting clearance for {count} days', {count: days})
}

// "Matches", "Short by EGP 50.00" or "Over by EGP 20.00".
export function differenceText(difference, {t, tr, money}) {
  if (!difference) return t('Matches')
  return tr(difference < 0 ? 'Short by {amount}' : 'Over by {amount}', {amount: money(Math.abs(difference))})
}

export function createShiftViews({t, tr, esc, money, dialogShell, touch}) {
  const button = (label, action, {primary = false, disabled = false} = {}) =>
    `<button type="button" class="lbtn ${primary ? 'pri' : 'out'} ${TOUCH}" data-action="${action}" data-fk="${action}"${disabled ? ' disabled' : ''}>${esc(label)}</button>`
  const actions = (...buttons) => `<span class="ms-auto flex flex-wrap gap-2">${buttons.join('')}</span>`
  const hint = text => `<p class="m-0 text-body text-muted">${esc(text)}</p>`
  const amount = entry => (entry === '' ? '—' : money(Number(entry)))

  // Touch counts on the keypad; a keyboard types into a field.
  const countPad = entry =>
    touch()
      ? `<div class="grid gap-1 rounded-lg bg-[var(--line-2)] p-3">
          <span class="text-small text-muted">${esc(t('Cash in the drawer'))}</span>
          <output class="text-page-title font-semibold tabular-nums text-ink" data-shift-amount tabindex="-1" aria-live="polite">${esc(amount(entry))}</output>
        </div>
        ${keypadMarkup(t, 'shift-key')}`
      : field({id: 'pos-shift-amount', label: 'Cash in the drawer', control: textInput({id: 'pos-shift-amount', value: entry, extra: {inputmode: 'decimal', autocomplete: 'off', dir: 'ltr', 'data-shift-amount': true}})})

  const facts = rows =>
    `<dl class="m-0 grid gap-1 rounded-lg border border-line p-3">${rows
      .map(([label, value, tone = 'text-ink']) => `<div class="flex items-center justify-between gap-3"><dt class="text-body text-muted">${esc(label)}</dt><dd class="m-0 text-body font-semibold tabular-nums ${tone}">${esc(value)}</dd></div>`)
      .join('')}</dl>`

  const differenceRow = difference => [
    t('Difference'),
    differenceText(difference, {t, tr, money}),
    difference ? 'text-[color:var(--danger)]' : 'text-[var(--st-post-ink)]',
  ]

  const noteField = note => field({id: 'pos-shift-note', label: 'Reason for the difference', required: true, control: textarea({id: 'pos-shift-note', value: note, rows: 2})})

  const locked = () => hint(t('Your count is locked. Only an accountant can correct it.'))
  const provisional = () =>
    `<p class="m-0 flex flex-wrap items-center gap-1.5 text-small text-muted"><span class="badge warn">${esc(t('Provisional'))}</span>${esc(t('Worked out on this device. It is checked when the connection is back.'))}</p>`

  function openShiftMarkup({step, entry, note}, {name, previous, offline}) {
    const title = esc(tr('Open a shift at {point}', {point: name}))
    if (step === 'count')
      return dialogShell({
        title,
        body: `${hint(t('Count the cash in the drawer before you start selling.'))}${countPad(entry)}`,
        footer: actions(button(t('Cancel'), 'dialog-close'), button(t('Confirm count'), 'shift-open-confirm', {primary: true, disabled: entry === ''})),
      })
    const difference = Math.round((Number(entry) - previous) * 100) / 100
    return dialogShell({
      title,
      body: `${facts([[t('Your count'), money(Number(entry))], [t('Last closing count'), money(previous)], differenceRow(difference)])}
        ${offline ? provisional() : ''}${difference ? noteField(note) : ''}${locked()}`,
      footer: actions(button(t('Start shift'), 'shift-open-start', {primary: true, disabled: Boolean(difference) && !note.trim()})),
    })
  }

  const orderList = (rows, label) =>
    `<ul class="m-0 list-none p-0" aria-label="${esc(label)}">${rows
      .map(
        row => `<li class="flex flex-wrap items-center gap-3 border-b border-[var(--line-2)] py-2 last:border-b-0">
          <div class="min-w-0 flex-1">
            <p class="m-0 flex flex-wrap items-center gap-1.5 font-semibold text-ink">${esc(row.title)}<span class="badge ${row.tone}">${esc(row.status)}</span></p>
            <p class="m-0 text-small text-muted [overflow-wrap:anywhere]">${esc(row.detail)}</p>
            ${row.transfer ? `<p class="m-0 text-small text-muted">${esc(row.transfer)}</p>` : ''}
          </div>
          <span class="font-semibold tabular-nums">${esc(row.total)}</span>
          <button type="button" class="lbtn out ${TOUCH}" data-action="shift-order-open" data-number="${row.number}" aria-label="${esc(`${t('Open')} ${row.title}`)}">${esc(t('Open'))}</button>
        </li>`
      )
      .join('')}</ul>`

  function closeShiftMarkup({step, entry, note, transfer}, {name, shift, rows}) {
    const title = esc(tr('Close shift at {point}', {point: name}))
    if (step === 'orders')
      return dialogShell({
        title,
        subtitle: esc(t('A shift cannot close with unpaid orders.')),
        body: `${hint(t('Open an order to pay or cancel it, or hand them all to the next shift at this point.'))}${orderList(rows, t('Unpaid orders'))}`,
        footer: actions(button(t('Keep selling'), 'dialog-close'), button(tr('Transfer to next shift ({count})', {count: rows.length}), 'shift-transfer', {primary: true})),
      })
    if (step === 'count')
      return dialogShell({
        title,
        subtitle: transfer.length ? esc(tr('Orders going to the next shift: {count}', {count: transfer.length})) : '',
        body: `${hint(t('Count all the cash in the drawer, including the opening cash.'))}${countPad(entry)}`,
        footer: actions(button(t('Cancel'), 'dialog-close'), button(t('Review count'), 'shift-review', {primary: true, disabled: entry === ''})),
      })
    if (step === 'review')
      return dialogShell({
        title,
        body: `<div class="grid justify-items-center gap-1 rounded-lg bg-[var(--line-2)] p-4 text-center">
            <span class="${SECTION_TITLE_CLASS} mb-0!">${esc(t('You counted'))}</span>
            <span class="text-page-title font-semibold tabular-nums text-ink">${esc(money(Number(entry)))}</span>
          </div>${hint(t('After you confirm, the count is locked. Only an accountant can correct it.'))}`,
        footer: actions(button(t('Count again'), 'shift-recount'), button(t('Confirm count'), 'shift-confirm-count', {primary: true})),
      })
    const {counted, expected, difference} = shift.closing
    return dialogShell({
      title,
      body: `${facts([[t('Your count'), money(counted)], [t('Expected'), money(expected)], differenceRow(difference)])}
        ${shift.pendingSync ? provisional() : ''}${difference ? noteField(note) : ''}${locked()}`,
      footer: actions(button(t('Close shift'), 'shift-close', {primary: true, disabled: Boolean(difference) && !note.trim()})),
    })
  }

  function handoverMarkup(rows) {
    return dialogShell({
      title: esc(t('Orders from the last shift')),
      subtitle: esc(t('They are yours now. Open one to continue it.')),
      body: orderList(rows, t('Orders from the last shift')),
      footer: actions(button(t('Continue'), 'dialog-close', {primary: true})),
    })
  }

  return {openShiftMarkup, closeShiftMarkup, handoverMarkup}
}
