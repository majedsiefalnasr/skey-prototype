// POS Return: the returns made at the POS points, read only, on the shared
// data-list. Each return prints its receipt. A return is made from its
// original order in the Point of Sale; the rules are in
// docs/design-rationale/point-of-sale.md.
import {POS_ITEMS, POS_POINTS, POS_RETAIL_ITEMS, POS_RETURN_REASONS} from '../../prototype/fixtures/pos.js'
import {escapeHtml} from '../../components/collab/fields.js'
import {intlLocale} from '../../core/locale.js'
import {getOrders, onOrdersChange} from './orders-store.js'

const ROOT_CLASS = 'pos-return-view flex min-h-0 flex-1 flex-col gap-3 pb-4'
const ALL_ITEMS = [...POS_ITEMS, ...POS_RETAIL_ITEMS]

export function createPosReturn({t, locale, formatCurrency, formatDate = value => value, listInstance}) {
  const root = document.createElement('div')
  root.className = ROOT_CLASS
  root.innerHTML = `
    <header data-returns-head></header>
    <div class="canvas" id="pos-returns-canvas"></div>
    <div class="fnav fnav-list" id="pos-returns-fnav"></div>`
  const head = root.querySelector('[data-returns-head]')
  const canvas = root.querySelector('#pos-returns-canvas')
  const footer = root.querySelector('#pos-returns-fnav')
  let mounted = false
  let unsubscribeLocale = null
  let unsubscribeOrders = null

  const esc = value => escapeHtml(String(value ?? ''))
  const tr = (key, values = {}) =>
    Object.entries(values).reduce((text, [name, value]) => text.replaceAll(`{${name}}`, String(value)), t(key))
  const money = value => formatCurrency(value)
  const moment = time => {
    const date = new Date(time)
    return `${formatDate(date.toLocaleDateString('en-CA'))} ${date.toLocaleTimeString(intlLocale(locale.getLocale?.()), {hour: '2-digit', minute: '2-digit'})}`
  }
  const pointName = id => t(POS_POINTS.find(point => point.id === id).name)
  const returns = () => getOrders().filter(entry => entry.status === 'return')
  const refundOf = entry => entry.returned.reduce((sum, line) => sum + line.refund, 0)
  const itemName = itemId => t(ALL_ITEMS.find(item => item.id === itemId)?.name ?? itemId)

  function reasonOf(entry) {
    const reason = entry.returnReason
    if (!reason) return ''
    const label = t(POS_RETURN_REASONS.find(option => option.id === reason.reason)?.label ?? reason.reason)
    return reason.reason === 'other' && reason.note ? `${label}: ${reason.note}` : label
  }

  function row(entry) {
    return {
      id: String(entry.number),
      number: tr('Return #{number}', {number: entry.number}),
      original: tr('Order #{number}', {number: entry.returnOf}),
      customer: t(entry.customer),
      amount: money(refundOf(entry)),
      reason: reasonOf(entry),
      returned: `${moment(entry.time)} · ${entry.waiter}`,
      point: pointName(entry.pointId),
      printHtml: `<button type="button" class="lbtn out w-full justify-center touch:min-h-11" data-action="print-return" data-return="${entry.number}">${esc(t('Print return'))}</button>`,
    }
  }

  function headMarkup() {
    const list = returns()
    return `<div class="phead flex items-start gap-5 px-4 [.d1_&]:[padding:var(--ds-space-150)_0] flex-wrap">
      <div class="l min-w-0 flex-[1_1_20rem]">
        <nav class="crumbs" aria-label="${esc(t('Breadcrumb'))}"><a href="/" data-home-link>${esc(t('Home'))}</a><span class="sep">›</span><span>${esc(t('POS System Management'))}</span><span class="sep">›</span><span aria-current="page">${esc(t('POS Return'))}</span></nav>
        <div class="mt-2"><h1 class="text-page-title font-semibold leading-tight text-ink [body.density-compact_&]:text-title">${esc(t('POS Return'))}</h1></div>
        <p class="mt-0.5 text-body text-muted">${esc(tr('Returns: {count} · {amount} refunded.', {count: list.length, amount: money(list.reduce((sum, entry) => sum + refundOf(entry), 0))}))}</p>
      </div>
    </div>`
  }

  function receiptMarkup(entry) {
    const lines = entry.returned.map(line => `
      <tr>
        <td>${line.qty} × ${esc(itemName(line.itemId))}${line.color || line.size ? ` (${esc([line.color, line.size].filter(Boolean).join(' · '))})` : ''}</td>
        <td>${esc(money(line.refund))}</td>
      </tr>`).join('')
    return `
      <h2>${esc(tr('Return #{number}', {number: entry.number}))}</h2>
      <p>${esc(tr('Order #{number}', {number: entry.returnOf}))} · ${esc(t(entry.customer))}</p>
      <p>${esc(moment(entry.time))} · ${esc(entry.waiter)} · ${esc(pointName(entry.pointId))}</p>
      <p>${esc(t('Reason'))}: ${esc(reasonOf(entry))}</p>
      <table>${lines}</table>
      <p><strong>${esc(t('Refund'))}: ${esc(money(refundOf(entry)))}</strong></p>`
  }

  // Prints one receipt: the sheet is the only thing the print stylesheet shows.
  function printReceipt(number) {
    const entry = returns().find(item => item.number === number)
    if (!entry) return
    const sheet = document.createElement('section')
    sheet.className = 'return-print-sheet'
    sheet.innerHTML = receiptMarkup(entry)
    document.body.append(sheet)
    document.body.classList.add('printing-return')
    const done = () => {
      document.body.classList.remove('printing-return')
      sheet.remove()
      window.removeEventListener('afterprint', done)
    }
    window.addEventListener('afterprint', done)
    window.print()
  }

  function render() {
    head.innerHTML = headMarkup()
    listInstance.setRows(returns().map(row))
    listInstance.activate({root: canvas, footer})
  }

  root.addEventListener('click', event => {
    const button = event.target.closest('[data-action="print-return"]')
    if (button) printReceipt(Number(button.dataset.return))
  })

  function deactivate() {
    if (!mounted) return
    unsubscribeLocale?.()
    unsubscribeLocale = null
    listInstance.deactivate()
    mounted = false
    root.remove()
  }

  return {
    id: 'pos-return',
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
    dispose() {
      deactivate()
      unsubscribeOrders?.()
      unsubscribeOrders = null
    },
  }
}
