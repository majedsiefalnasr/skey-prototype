// POS Invoice: the invoices of the POS points, read only, on the shared
// data-list. Each invoice opens its details and prints. An invoice is a paid
// order; a return or an exchange has its own screen (POS Return). The rules
// are in docs/design-rationale/point-of-sale.md.
import {
  POS_ITEMS,
  POS_ORDER_TYPES,
  POS_POINTS,
  POS_PRICES_INCLUDE_VAT,
  POS_RETAIL_ITEMS,
  POS_RETURN_STATES,
  POS_VAT_RATE,
} from '../../prototype/fixtures/pos.js'
import {escapeHtml} from '../../components/collab/fields.js'
import {intlLocale} from '../../core/locale.js'
import {TOUCH, createDialogShell} from './dialog-shell.js'
import {getOrders, onOrdersChange} from './orders-store.js'
import {lineTotal} from './order-math.js'
import {printSheet} from './print-sheet.js'

const ROOT_CLASS = 'pos-invoice-view flex min-h-0 flex-1 flex-col gap-3 pb-4'
const ALL_ITEMS = [...POS_ITEMS, ...POS_RETAIL_ITEMS]
const METHOD_LABEL = {cash: 'Cash', card: 'Card', wallet: 'E-wallet', credit: 'Credit receipt'}

export function createPosInvoice({t, locale, formatCurrency, formatDate = value => value, trapFocus, releaseFocus, listInstance}) {
  const dialogShell = createDialogShell(t)
  const root = document.createElement('div')
  root.className = ROOT_CLASS
  root.innerHTML = `
    <header data-invoices-head></header>
    <div class="canvas" id="pos-invoices-canvas"></div>
    <div class="fnav fnav-list" id="pos-invoices-fnav"></div>
    <div data-invoice-dialog></div>`
  const head = root.querySelector('[data-invoices-head]')
  const canvas = root.querySelector('#pos-invoices-canvas')
  const footer = root.querySelector('#pos-invoices-fnav')
  const dialogHost = root.querySelector('[data-invoice-dialog]')
  let mounted = false
  let unsubscribeLocale = null
  let unsubscribeOrders = null
  let dialog = null

  const esc = value => escapeHtml(String(value ?? ''))
  const tr = (key, values = {}) =>
    Object.entries(values).reduce((text, [name, value]) => text.replaceAll(`{${name}}`, String(value)), t(key))
  const money = value => formatCurrency(value)
  const moment = time => {
    const date = new Date(time)
    return `${formatDate(date.toLocaleDateString('en-CA'))} ${date.toLocaleTimeString(intlLocale(locale.getLocale?.()), {hour: '2-digit', minute: '2-digit'})}`
  }
  const pointName = id => t(POS_POINTS.find(point => point.id === id).name)
  const invoices = () => getOrders().filter(entry => entry.status === 'paid' && entry.sale && !entry.returnOf)
  const invoiceNumber = entry => tr('Invoice #{number}', {number: entry.number})
  const itemOf = itemId => ALL_ITEMS.find(item => item.id === itemId)

  // How much of the invoice came back: nothing, some lines, or every line.
  function returnState(entry) {
    const back = getOrders().filter(other => other.returnOf === entry.number && other.status === 'return')
    if (!back.length) return ''
    const returned = key => back.reduce((sum, other) => sum + other.returned.filter(line => line.key === key).reduce((count, line) => count + line.qty, 0), 0)
    return entry.lines.every(line => returned(line.key) >= line.qty) ? 'full' : 'partly'
  }

  const paymentLabel = entry => [...new Set(entry.sale.payments.map(payment => t(METHOD_LABEL[payment.method])))].join(' · ')

  function lineLabel(line) {
    const item = itemOf(line.itemId)
    const options = [line.color, line.size, ...line.addons.map(id => item?.options?.addons?.find(option => option.id === id)?.name ?? id)]
    const extra = options.filter(Boolean).map(option => t(option)).join(' · ')
    return `${line.qty} × ${t(item?.name ?? line.itemId)}${extra ? ` (${extra})` : ''}`
  }

  // What the details and the printed invoice both say, as plain rows.
  function invoiceData(entry) {
    const {totals, payments, change} = entry.sale
    // Where prices include VAT (retail), the VAT line is part of the total, not added to it.
    const included = POS_PRICES_INCLUDE_VAT[POS_POINTS.find(point => point.id === entry.pointId).business]
    const vat = tr(included ? 'VAT {rate} included' : 'VAT {rate}', {rate: `${Math.round(POS_VAT_RATE * 100)}%`})
    return {
      lines: entry.lines.map(line => [lineLabel(line), money(lineTotal(line))]),
      totals: [
        [t('Subtotal'), money(totals.subtotal)],
        ...(totals.discount ? [[t('Discount'), `-${money(totals.discount)}`]] : []),
        [vat, money(totals.vat)],
      ],
      total: money(totals.total),
      payments: payments.map(payment => [t(METHOD_LABEL[payment.method]), money(payment.amount)]),
      change: change ? money(change) : '',
    }
  }

  function row(entry) {
    const state = returnState(entry)
    const units = entry.lines.reduce((sum, line) => sum + line.qty, 0)
    const number = invoiceNumber(entry)
    return {
      id: String(entry.number),
      number,
      customer: t(entry.customer),
      amount: money(entry.sale.totals.total),
      payment: paymentLabel(entry),
      typeLabel: t(POS_ORDER_TYPES.find(type => type.id === entry.type).label),
      itemsLabel: tr(units === 1 ? '{count} item' : '{count} items', {count: units}),
      point: pointName(entry.pointId),
      sold: `${moment(entry.sale.time)} · ${entry.sale.by}`,
      returnLabel: state ? t(POS_RETURN_STATES[state].label) : '',
      returnTone: state ? POS_RETURN_STATES[state].tone : '',
      actionHtml: `<button type="button" class="lbtn out justify-center ${TOUCH}" data-action="details" data-invoice="${entry.number}" aria-label="${esc(tr('Details of {invoice}', {invoice: number}))}">${esc(t('Details'))}</button>
        <button type="button" class="lbtn out justify-center ${TOUCH}" data-action="print-invoice" data-invoice="${entry.number}" aria-label="${esc(tr('Print {invoice}', {invoice: number}))}">${esc(t('Print invoice'))}</button>`,
    }
  }

  function headMarkup() {
    const list = invoices()
    const sold = list.reduce((sum, entry) => sum + entry.sale.totals.total, 0)
    return `<div class="phead flex items-start gap-5 px-4 [.d1_&]:[padding:var(--ds-space-150)_0] flex-wrap">
      <div class="l min-w-0 flex-[1_1_20rem]">
        <nav class="crumbs" aria-label="${esc(t('Breadcrumb'))}"><a href="/" data-home-link>${esc(t('Home'))}</a><span class="sep">›</span><span>${esc(t('POS System Management'))}</span><span class="sep">›</span><span aria-current="page">${esc(t('POS Invoice'))}</span></nav>
        <div class="mt-2"><h1 class="text-page-title font-semibold leading-tight text-ink [body.density-compact_&]:text-title">${esc(t('POS Invoice'))}</h1></div>
        <p class="mt-0.5 text-body text-muted">${esc(tr('Invoices: {count} · {amount} sold.', {count: list.length, amount: money(sold)}))}</p>
      </div>
    </div>`
  }

  function detailsMarkup(entry) {
    const data = invoiceData(entry)
    const state = returnState(entry)
    const pair = ([label, value], strong = false) =>
      `<div class="flex items-baseline justify-between gap-3${strong ? ' font-semibold text-ink' : ''}"><dt class="min-w-0 text-body ${strong ? 'text-ink' : 'text-muted'}">${esc(label)}</dt><dd class="m-0 text-body tabular-nums text-ink">${esc(value)}</dd></div>`
    const section = (title, rows) =>
      `<section class="grid gap-2" aria-label="${esc(title)}"><h4 class="m-0 text-xs font-semibold uppercase tracking-[.04em] text-faint">${esc(title)}</h4><dl class="m-0 grid gap-1.5">${rows}</dl></section>`
    const body = `
      <p class="m-0 text-body text-muted">${esc(t(entry.customer))} · ${esc(pointName(entry.pointId))} · ${esc(moment(entry.sale.time))} · ${esc(entry.sale.by)}</p>
      ${state ? `<p class="m-0"><span class="badge ${POS_RETURN_STATES[state].tone}">${esc(t(POS_RETURN_STATES[state].label))}</span></p>` : ''}
      ${section(t('Items'), data.lines.map(line => pair(line)).join(''))}
      ${section(t('Total'), data.totals.map(line => pair(line)).join('') + pair([t('Total'), data.total], true))}
      ${section(t('Payment'), data.payments.map(line => pair(line)).join('') + (data.change ? pair([t('Change'), data.change]) : ''))}`
    return dialogShell({
      title: esc(invoiceNumber(entry)),
      subtitle: esc(t('POS Invoice')),
      body,
      footer: `<span class="ms-auto flex gap-2">
        <button type="button" class="lbtn out ${TOUCH}" data-action="dialog-close">${esc(t('Close'))}</button>
        <button type="button" class="lbtn pri ${TOUCH}" data-action="print-invoice" data-invoice="${entry.number}">${esc(t('Print invoice'))}</button>
      </span>`,
      size: 'medium',
    })
  }

  function printMarkup(entry) {
    const data = invoiceData(entry)
    const rows = items => items.map(([label, value]) => `<tr><td>${esc(label)}</td><td>${esc(value)}</td></tr>`).join('')
    return `
      <h2>${esc(invoiceNumber(entry))}</h2>
      <p>${esc(t(entry.customer))}</p>
      <p>${esc(moment(entry.sale.time))} · ${esc(entry.sale.by)} · ${esc(pointName(entry.pointId))}</p>
      <table>${rows(data.lines)}</table>
      <table>${rows(data.totals)}</table>
      <p><strong>${esc(t('Total'))}: ${esc(data.total)}</strong></p>
      <table>${rows(data.payments)}</table>`
  }

  const find = number => invoices().find(entry => entry.number === number)

  function openDetails(number) {
    const entry = find(number)
    if (!entry) return
    dialog = {number, opener: document.activeElement}
    dialogHost.innerHTML = detailsMarkup(entry)
    trapFocus?.(dialogHost.querySelector('.dlg'))
    dialogHost.querySelector('[data-action="dialog-close"]').focus()
  }

  function closeDialog() {
    if (!dialog) return
    const {opener} = dialog
    dialog = null
    dialogHost.innerHTML = ''
    releaseFocus?.()
    if (opener?.isConnected) opener.focus()
  }

  function render() {
    head.innerHTML = headMarkup()
    listInstance.setRows(invoices().sort((first, second) => second.sale.time - first.sale.time).map(row))
    listInstance.activate({root: canvas, footer})
  }

  function handle(event) {
    const button = event.target.closest('[data-action]')
    if (!button) return
    const number = Number(button.dataset.invoice)
    if (button.dataset.action === 'details') openDetails(number)
    else if (button.dataset.action === 'print-invoice') {
      const entry = find(number)
      if (entry) printSheet(printMarkup(entry))
    }
  }

  canvas.addEventListener('click', handle)
  dialogHost.addEventListener('click', event => {
    if (event.target.matches('[data-pos-dialog-scrim]') || event.target.closest('[data-action="dialog-close"]')) closeDialog()
    else handle(event)
  })
  dialogHost.addEventListener('keydown', event => {
    if (event.key === 'Escape') closeDialog()
  })

  function deactivate() {
    if (!mounted) return
    closeDialog()
    unsubscribeLocale?.()
    unsubscribeLocale = null
    unsubscribeOrders?.()
    unsubscribeOrders = null
    listInstance.deactivate()
    mounted = false
    root.remove()
  }

  return {
    id: 'pos-invoice',
    get roots() {
      return mounted ? [root] : []
    },
    activate() {
      if (!root.isConnected) document.querySelector('.page-content').append(root)
      root.hidden = false
      mounted = true
      unsubscribeLocale ??= locale.subscribe(() => render())
      unsubscribeOrders ??= onOrdersChange(() => mounted && render())
      render()
    },
    deactivate,
    dispose: deactivate,
  }
}
