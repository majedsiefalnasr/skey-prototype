import {uiLocale} from '../../core/locale.js'
// Mechanically extracted invoice behavior; fixture values and markup are preserved.
import {notifyInvoiceEdited} from './operations.js'
export function createInvoicePayments({connectRecordLabels, applyRecordValueDirections, applyState}) {
const pageAbort = new AbortController()

       const PAYMENT_METHODS = ['Cash', 'Bank', 'Credit Card', 'Cheque', 'Transfer']
       const PAYMENT_EXTRA_FIELDS = {
         Cash: [{label: 'Cash Code', value: '2001 - Main Cash'}],
         Bank: [
           {label: 'Bank Name', value: ''},
           {label: 'Account No.', value: ''},
         ],
         'Credit Card': [
           {label: 'Card Type', value: ''},
           {label: 'Approval No.', value: ''},
         ],
         Cheque: [
           {label: 'Cheque No.', value: ''},
           {label: 'Bank', value: ''},
         ],
         Transfer: [{label: 'Transfer Reference', value: ''}],
       }
       let paymentRowCount = 0

       /* containerId lets Task 6's Concepts B and C reuse this for their own
          payment-row containers, since only one concept's canvas is visible
          at a time but all three will exist in the DOM simultaneously */
       function addPaymentMethodRow(containerId = 'payment-rows', method = 'Cash', amount = '') {
         const id = paymentRowCount++
         const row = document.createElement('div')
         row.className = 'rec-card [border:1px_solid_var(--line)] rounded-lg mb-3! overflow-hidden [.rec-card-flow>&]:[flex:1_1_calc(var(--card-cols,_3)_*_200px)] [.rec-card-flow>&]:[min-width:min(100%,_320px)] [.rec-card-flow>&]:mb-0!'
         row.dataset.paymentRow = id
         row.innerHTML =
           '<div class="rec-payment-row flex items-end gap-4 [padding:var(--ds-space-150)]">' +
           `<div class="rec-field"><label><span data-i18n="Payment Method">${uiLocale.t('Payment Method')}</span> <span class="req [.rfld_label_&]:[color:var(--danger)] [.rec-field_&]:[color:var(--danger)]">*</span></label>` +
           `<select data-field data-payment-method>${PAYMENT_METHODS.map(m => `<option value="${m}" data-i18n="${m}"${m === method ? ' selected' : ''}>${uiLocale.t(m)}</option>`).join('')}</select></div>` +
           `<div class="rec-field"><label><span data-i18n="The Amount">${uiLocale.t('The Amount')}</span> <span class="req [.rfld_label_&]:[color:var(--danger)] [.rec-field_&]:[color:var(--danger)]">*</span></label><input data-field value="${amount}"></div>` +
           `<div class="rec-payment-extra [display:contents]"></div>` +
           `<button type="button" class="ibtn danger rec-remove-payment [.rec-adjustment-row_&]:[margin-bottom:var(--ds-space-0)]! [flex:none]" aria-label="${uiLocale.t('Remove payment method')}"><svg width="14" height="14" aria-hidden="true"><use href="#i-x"/></svg></button>` +
           '</div>'
         document.getElementById(containerId).appendChild(row)
         renderPaymentExtraFields(row, method)
         connectRecordLabels(row)
         applyRecordValueDirections(row)
         row
           .querySelector('[data-payment-method]')
           .addEventListener('change', e => renderPaymentExtraFields(row, e.target.value), {signal: pageAbort.signal})
         row.querySelector('.rec-remove-payment').addEventListener('click', () => { row.remove(); notifyInvoiceEdited() }, {signal: pageAbort.signal})
         /* a freshly-added row's [data-field] inputs start enabled by default —
  sweep the current editable/locked state onto them immediately so they
  don't escape a locked record */
         applyState()
       }

       function renderPaymentExtraFields(row, method) {
         const extra = row.querySelector('.rec-payment-extra')
         extra.innerHTML = (PAYMENT_EXTRA_FIELDS[method] || [])
           .map(
             f =>
               `<div class="rec-field"><label data-i18n="${f.label}">${uiLocale.t(f.label)}</label><input data-field value="${f.value}"></div>`
           )
           .join('')
         connectRecordLabels(extra)
         applyRecordValueDirections(extra)
       }


  return {dispose: () => pageAbort.abort(), addPaymentMethodRow}
}
