// Cash put into or taken out of the drawer, a new customer, how a refund is
// given back and paying with a credit receipt. Markup only; pages/pos owns
// the steps.
import {SECTION_TITLE_CLASS, field, icon, segmented, textarea, textInput} from '../../components/collab/fields.js'
import {POS_CASH_REASONS, POS_DEFER_REASONS} from '../../prototype/fixtures/pos.js'
import {TOUCH, keypadMarkup} from './dialog-shell.js'
import {CREDIT_CODE_LENGTH} from './refunds-store.js'

const SEGMENT_ROW = '[&>div]:flex [&_button]:flex-1 [&_button]:justify-center touch:[&_button]:min-h-11'

export function createMoneyViews({t, tr, esc, money, dialogShell, optionRow, touch}) {
  const hint = (text, attributes = '') => `<p class="m-0 text-small text-muted"${attributes}>${esc(text)}</p>`
  const choice = ({label, views, current, dataAttr}) =>
    `<div class="grid gap-1.5"><span class="${SECTION_TITLE_CLASS} mb-0!" aria-hidden="true">${esc(t(label))}</span><div class="${SEGMENT_ROW}">${segmented({label, views, current, dataAttr})}</div></div>`
  const reasons = ({name, options, value}) =>
    `<fieldset class="m-0 grid gap-2 border-0 p-0"><legend class="${SECTION_TITLE_CLASS}">${esc(t('Reason'))} <span aria-hidden="true" class="text-[color:var(--danger)]">*</span></legend>${options
      .map(reason => optionRow({type: 'radio', name, value: reason.id, checked: reason.id === value, label: reason.label}))
      .join('')}</fieldset>`
  const note = ({id, value, required}) =>
    field({id, label: 'Note', required, control: textarea({id, value, rows: 2, placeholder: t(required ? 'Say what it is for' : 'Optional')})})
  const bigValue = (label, value, attribute) =>
    `<div class="grid gap-1 rounded-lg bg-[var(--line-2)] p-3">
      <span class="text-small text-muted">${esc(t(label))}</span>
      <output class="text-page-title font-semibold tabular-nums text-ink" ${attribute} aria-live="polite">${esc(value)}</output>
    </div>`

  function cashDialogMarkup({type, entry, reason, note: noteText}, {name, offline}) {
    const label = type === 'in' ? 'Amount added' : 'Amount taken out'
    const amount = touch()
      ? `${bigValue(label, entry === '' ? '—' : money(Number(entry)), 'data-cash-amount tabindex="-1"')}${keypadMarkup(t, 'cash-key')}`
      : field({id: 'pos-cash-amount', label, required: true, control: textInput({id: 'pos-cash-amount', value: entry, extra: {inputmode: 'decimal', autocomplete: 'off', dir: 'ltr'}})})
    const details = `${reasons({name: 'pos-cash-reason', options: POS_CASH_REASONS[type], value: reason})}${note({id: 'pos-cash-note', value: noteText, required: reason === 'other'})}`
    const body = `${choice({label: 'Cash movement', views: [['in', 'Cash in'], ['out', 'Cash out']], current: type, dataAttr: 'data-pos-cash-type'})}
      <div class="grid content-start gap-4${touch() ? ' sm:grid-cols-2' : ''}">
        <div class="grid content-start gap-2">${amount}</div>
        <div class="grid content-start gap-4">${details}</div>
      </div>
      ${offline ? hint(t('Saved on this device. It will sync when the connection is back.')) : ''}`
    const footer = `<span class="ms-auto flex flex-wrap gap-2">
        <button type="button" class="lbtn out ${TOUCH}" data-action="dialog-close">${esc(t('Cancel'))}</button>
        <button type="button" class="lbtn pri ${TOUCH}" id="pos-cash-save" data-action="cash-save">${esc(t(type === 'in' ? 'Add cash' : 'Take out cash'))}</button>
      </span>`
    return dialogShell({title: esc(t('Cash in / out')), subtitle: esc(name), body, footer, size: touch() ? 'medium' : 'small'})
  }

  const customerWarningMarkup = match =>
    match
      ? `<div class="flex flex-wrap items-center justify-between gap-2 rounded-md bg-[var(--warn-bg)] p-2 text-body text-[var(--warn-ink)]">
          <span class="min-w-0 [overflow-wrap:anywhere]">${esc(tr('{name} already has this mobile number.', {name: t(match.name)}))}</span>
          <button type="button" class="lbtn out ${TOUCH}" data-action="customer-use" data-id="${esc(match.id)}">${esc(tr('Use {name}', {name: t(match.name)}))}</button>
        </div>`
      : ''

  function customerDialogMarkup({name, mobile}, {match, offline}) {
    const body = `<div class="grid gap-3 touch:[&_input]:h-11">
        ${field({id: 'pos-customer-name', label: 'Name', required: true, control: textInput({id: 'pos-customer-name', value: name, required: true, extra: {autocomplete: 'off'}})})}
        ${field({id: 'pos-customer-mobile', label: 'Mobile No.', required: true, control: textInput({id: 'pos-customer-mobile', type: 'tel', value: mobile, required: true, extra: {autocomplete: 'off', dir: 'ltr'}})})}
        <div role="status" data-customer-warning>${customerWarningMarkup(match)}</div>
        ${offline ? hint(t('Saved on this device. It will sync when the connection is back.')) : ''}
      </div>`
    const footer = `<span class="ms-auto flex flex-wrap gap-2">
        <button type="button" class="lbtn out ${TOUCH}" data-action="dialog-close">${esc(t('Cancel'))}</button>
        <button type="button" class="lbtn pri ${TOUCH}" id="pos-customer-save" data-action="customer-save">${esc(t(match ? 'Save anyway' : 'Save customer'))}</button>
      </span>`
    return dialogShell({title: esc(t('New customer')), subtitle: esc(t('The customer is added to this order.')), body, footer})
  }

  // How the money of a return goes back: the way it was paid, or all of it
  // on a new credit receipt. Cash can be handed over now or paid later.
  function refundChoicesMarkup({as, cash, reason, note: noteText}, {hasCash}) {
    const later = as === 'original' && hasCash && cash === 'later'
    return `<div class="grid gap-3">
      ${choice({label: 'Give the refund as', views: [['original', 'Original payment', 'i-undo'], ['credit', 'Credit receipt', 'i-doc']], current: as, dataAttr: 'data-pos-refund-as'})}
      ${as === 'credit' ? hint(t('A receipt with a barcode. The customer can spend it in parts, here or online.')) : ''}
      ${as === 'original' && hasCash ? choice({label: 'Cash', views: [['now', 'Give now'], ['later', 'Pay later']], current: cash, dataAttr: 'data-pos-refund-cash'}) : ''}
      ${later ? `${reasons({name: 'pos-defer-reason', options: POS_DEFER_REASONS, value: reason})}${note({id: 'pos-defer-note', value: noteText, required: reason === 'other'})}` : ''}
    </div>`
  }

  // A code is entered, checked against its balance, then used.
  function creditPanelMarkup({code, found, error}, {left, remaining}) {
    if (found) {
      const used = Math.min(left, remaining)
      const rows = [['Balance', money(left)], ['Used now', money(used)], ['Left on the receipt', money(Math.round((left - used) * 100) / 100)]]
      return `<div class="grid gap-2 rounded-lg border border-line p-3" role="status">
        <p class="m-0 flex flex-wrap items-center gap-1.5 text-body font-semibold text-ink">${icon('i-doc', 16)}${esc(t('Credit receipt'))} <bdi dir="ltr" class="tabular-nums">${esc(found)}</bdi></p>
        <dl class="m-0 grid gap-1">${rows
          .map(([label, value]) => `<div class="flex items-center justify-between gap-3"><dt class="text-body text-muted">${esc(t(label))}</dt><dd class="m-0 text-body font-semibold tabular-nums text-ink">${esc(value)}</dd></div>`)
          .join('')}</dl>
        <button type="button" class="lbtn out justify-center ${TOUCH}" data-action="credit-clear" data-fk="credit-clear">${esc(t('Use another receipt'))}</button>
      </div>`
    }
    const help = tr('Scan the receipt’s barcode or type its {count} digits.', {count: CREDIT_CODE_LENGTH})
    const entry = touch()
      ? `${bigValue('Receipt code', code || '—', 'data-credit-code dir="ltr"')}${hint(help)}${keypadMarkup(t, 'code-key', {decimal: false})}`
      : `${field({id: 'pos-credit-code', label: 'Receipt code', control: textInput({id: 'pos-credit-code', value: code, extra: {inputmode: 'numeric', autocomplete: 'off', dir: 'ltr', maxlength: CREDIT_CODE_LENGTH, 'aria-describedby': 'pos-credit-help'}})})}${hint(help, ' id="pos-credit-help"')}`
    return `<div class="grid gap-2">${entry}</div>
      ${error ? `<p class="m-0 rounded-md bg-[var(--danger-soft-bg)] p-2 text-body text-[color:var(--danger)]" role="alert" data-pos-pay-error>${esc(error)}</p>` : ''}`
  }

  return {cashDialogMarkup, customerDialogMarkup, customerWarningMarkup, refundChoicesMarkup, creditPanelMarkup}
}
