import {uiLocale} from '../../core/locale.js'
// Mechanically extracted invoice behavior; fixture values and markup are preserved.
import {notifyInvoiceEdited} from './operations.js'
export function createInvoiceAdjustments({applyRecordValueDirections, applyState}) {
const pageAbort = new AbortController()

  let invoiceAdjustmentCount = 0
  const formatInvoiceMoney = value =>
    Number(value || 0).toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })

  function recalcInvoiceSummary() {
    const subtotal = 200
    const itemsDiscount = 0
    const discountValue = Math.max(
      0,
      Number(document.getElementById('invoice-discount-value')?.value) || 0
    )
    const discountCalculation =
      document.getElementById('invoice-discount-calculation')?.value || 'percent'
    const invoiceDiscount =
      discountCalculation === 'percent'
        ? ((subtotal - itemsDiscount) * Math.min(discountValue, 100)) / 100
        : Math.min(discountValue, subtotal - itemsDiscount)
    let charges = 0
    document
      .querySelectorAll('#invoice-adjustment-list [data-adjustment-kind]')
      .forEach(row => {
        const amount = Math.max(
          0,
          Number(row.querySelector('[data-adjustment-value]').value) || 0
        )
        charges += amount
      })
    const tax = 0
    const net = Math.max(0, subtotal - itemsDiscount - invoiceDiscount + charges + tax)
    document.getElementById('invoice-summary-subtotal').textContent =
      formatInvoiceMoney(subtotal)
    document.getElementById('invoice-summary-items-discount').textContent =
      `− ${formatInvoiceMoney(itemsDiscount)}`
    document.getElementById('invoice-summary-discount').textContent =
      `− ${formatInvoiceMoney(invoiceDiscount)}`
    document.getElementById('invoice-summary-charges').textContent =
      `+ ${formatInvoiceMoney(charges)}`
    document.getElementById('invoice-summary-tax').textContent =
      `+ ${formatInvoiceMoney(tax)}`
    document.getElementById('invoice-summary-net').textContent =
      `${formatInvoiceMoney(net)} EGP`
  }

  function syncInvoiceAdjustmentEmptyState() {
    const list = document.getElementById('invoice-adjustment-list')
    const hasRows = Boolean(list.querySelector('[data-adjustment-kind]'))
    let empty = list.querySelector('.rec-adjustment-empty')
    if (hasRows) {
      empty?.remove()
      return
    }
    if (!empty) {
      empty = document.createElement('div')
      empty.className = 'rec-adjustment-empty grid [min-height:72px] [place-items:center] [padding:var(--ds-space-150)] text-muted text-center'
      empty.dataset.i18n = 'No invoice charges.'
      empty.textContent = uiLocale.t('No invoice charges.')
      list.appendChild(empty)
    }
  }

  function addInvoiceAdjustment() {
    const list = document.getElementById('invoice-adjustment-list')
    const row = document.createElement('div')
    const id = invoiceAdjustmentCount++
    row.className = 'rec-adjustment-row grid [grid-template-columns:minmax(150px,_1.4fr)_minmax(120px,_0.8fr)_minmax(100px,_0.6fr)_32px] gap-2 items-end [padding:var(--ds-space-100)] rounded-md bg-[var(--line-2)]'
    row.dataset.adjustmentKind = 'charge'
    row.dataset.adjustmentId = String(id)
    row.innerHTML = `<div class="rec-field"><label for="invoice-adjustment-name-${id}" data-i18n="Charge">${uiLocale.t('Charge')}</label><select id="invoice-adjustment-name-${id}" data-field><option value="Freight" data-i18n="Freight">${uiLocale.t('Freight')}</option><option value="Delivery" data-i18n="Delivery">${uiLocale.t('Delivery')}</option><option value="Insurance" data-i18n="Insurance">${uiLocale.t('Insurance')}</option><option value="Other" data-i18n="Other">${uiLocale.t('Other')}</option></select></div><div class="rec-field"><label for="invoice-adjustment-calculation-${id}" data-i18n="Tax treatment">${uiLocale.t('Tax treatment')}</label><select id="invoice-adjustment-calculation-${id}" data-field><option value="Before tax" data-i18n="Before tax">${uiLocale.t('Before tax')}</option><option value="After tax" data-i18n="After tax">${uiLocale.t('After tax')}</option></select></div><div class="rec-field"><label for="invoice-adjustment-value-${id}" data-i18n="Amount">${uiLocale.t('Amount')}</label><input id="invoice-adjustment-value-${id}" data-field data-adjustment-value type="number" min="0" step="0.01" value="0" inputmode="decimal"></div>`
    const remove = document.createElement('button')
    remove.type = 'button'
    remove.className = 'ibtn danger [.rec-adjustment-row_&]:[margin-bottom:var(--ds-space-0)]!'
    remove.setAttribute('aria-label', 'Remove charge')
    remove.innerHTML =
      '<svg width="14" height="14" aria-hidden="true"><use href="#i-x" /></svg>'
    row.appendChild(remove)
    row.addEventListener('input', recalcInvoiceSummary, {signal: pageAbort.signal})
    row.addEventListener('change', event => {
      if (event.target.matches('[data-adjustment-calculation]')) {
        const value = row.querySelector('[data-adjustment-value]')
        value.max = event.target.value === 'percent' ? '100' : ''
      }
      recalcInvoiceSummary()
    }, {signal: pageAbort.signal})
    remove.addEventListener('click', () => {
      row.remove()
      syncInvoiceAdjustmentEmptyState()
      recalcInvoiceSummary()
      notifyInvoiceEdited()
    }, {signal: pageAbort.signal})
    list.appendChild(row)
    applyRecordValueDirections(row)
    syncInvoiceAdjustmentEmptyState()
    applyState()
    row.querySelector('select, input')?.focus()
  }

  return {dispose: () => pageAbort.abort(), recalcInvoiceSummary, addInvoiceAdjustment}
}
