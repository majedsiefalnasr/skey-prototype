// POS Return: the returns made at the POS points, read only, on the shared
// data-list. Each return prints its receipt. A return is made from its
// original order in the Point of Sale; the rules are in
// docs/design-rationale/point-of-sale.md.
import {POS_POINTS, POS_RETURN_REASONS} from '../../prototype/fixtures/pos.js'
import {escapeHtml} from '../../components/collab/fields.js'
import {intlLocale} from '../../core/locale.js'
import {TOUCH, createDialogShell, redrawDialogIn} from './dialog-shell.js'
import {itemOf, optionLabels} from './item-options.js'
import {pageHead} from '../../components/page-head.js'
import {getOrders, onOrdersChange} from './orders-store.js'
import {printSheet} from './print-sheet.js'

const ROOT_CLASS = 'pos-return-view flex min-h-0 flex-1 flex-col gap-3'

export function createPosReturn({t, locale, formatCurrency, formatDate = value => value, trapFocus, releaseFocus, listInstance}) {
  const dialogShell = createDialogShell(t)
  const root = document.createElement('div')
  root.className = ROOT_CLASS
  root.innerHTML = `
    <header data-returns-head></header>
    <div class="canvas" id="pos-returns-canvas"></div>
    <div class="fnav fnav-list" id="pos-returns-fnav"></div>
    <div data-returns-dialog></div>`
  const head = root.querySelector('[data-returns-head]')
  const canvas = root.querySelector('#pos-returns-canvas')
  const footer = root.querySelector('#pos-returns-fnav')
  const dialogHost = root.querySelector('[data-returns-dialog]')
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
  const returns = () => getOrders().filter(entry => entry.status === 'return')
  const refundOf = entry => entry.returned.reduce((sum, line) => sum + line.refund, 0)
  function returnedLineLabel(line) {
    const item = itemOf(line.itemId)
    const options = optionLabels(t, item, line).join(' · ')
    return `${line.qty} × ${t(item?.name ?? line.itemId)}${options ? ` (${options})` : ''}`
  }

  function reasonOf(entry) {
    const reason = entry.returnReason
    if (!reason) return ''
    const label = t(POS_RETURN_REASONS.find(option => option.id === reason.reason)?.label ?? reason.reason)
    return reason.reason === 'other' && reason.note ? `${label}: ${reason.note}` : label
  }

  function row(entry) {
    return {
      id: String(entry.number),
      status: entry.returnReason?.reason,
      number: tr('Return #{number}', {number: entry.number}),
      original: tr('Order #{number}', {number: entry.returnOf}),
      customer: t(entry.customer),
      amount: money(refundOf(entry)),
      amountValue: refundOf(entry),
      reason: reasonOf(entry),
      returned: `${moment(entry.time)} · ${entry.waiter}`,
      point: pointName(entry.pointId),
      menu: [
        {command: 'details', icon: 'i-external', label: t('Details')},
        {command: 'print-return', icon: 'i-print', label: t('Print return')},
      ],
      actionHtml: `<button type="button" class="lbtn out justify-center touch:min-h-11" data-action="details" data-return="${entry.number}" aria-label="${esc(`${t('Details')}: ${tr('Return #{number}', {number: entry.number})}`)}">${esc(t('Details'))}</button>
        <button type="button" class="lbtn out justify-center touch:min-h-11" data-action="print-return" data-return="${entry.number}" aria-label="${esc(`${t('Print return')}: ${tr('Return #{number}', {number: entry.number})}`)}">${esc(t('Print return'))}</button>`,
    }
  }

  function detailsMarkup(entry) {
    const lines = entry.returned.map(line =>
      `<div class="flex items-baseline justify-between gap-3"><dt class="min-w-0 text-body text-muted">${esc(returnedLineLabel(line))}</dt><dd class="m-0 text-body tabular-nums text-ink">${esc(money(line.refund))}</dd></div>`
    ).join('')
    return dialogShell({
      title: esc(tr('Return #{number}', {number: entry.number})),
      subtitle: esc(t('POS Return')),
      body: `<p class="m-0 text-body text-muted">${esc(tr('Order #{number}', {number: entry.returnOf}))} · ${esc(t(entry.customer))} · ${esc(pointName(entry.pointId))} · ${esc(moment(entry.time))} · ${esc(entry.waiter)}</p>
        <section class="grid gap-2" aria-label="${esc(t('Items'))}"><h4 class="m-0 text-xs font-semibold uppercase tracking-[.04em] text-faint">${esc(t('Items'))}</h4><dl class="m-0 grid gap-1.5">${lines}</dl></section>
        <p class="m-0 text-body text-muted">${esc(t('Reason'))}: ${esc(reasonOf(entry))}</p>
        <p class="m-0 flex items-baseline justify-between gap-3 font-semibold text-ink"><span>${esc(t('Refund'))}</span><span class="tabular-nums">${esc(money(refundOf(entry)))}</span></p>`,
      footer: `<span class="ms-auto flex gap-2"><button type="button" class="lbtn out touch:min-h-11" data-action="dialog-close">${esc(t('Close'))}</button><button type="button" class="lbtn pri touch:min-h-11" data-action="print-return" data-return="${entry.number}">${esc(t('Print return'))}</button></span>`,
      size: 'medium',
    })
  }

  function openDetails(number) {
    const entry = returns().find(item => item.number === number)
    if (!entry) return
    dialog = {number, opener: document.activeElement}
    dialogHost.innerHTML = detailsMarkup(entry)
    trapFocus?.(dialogHost.querySelector('.dlg'))
    dialogHost.querySelector('[data-action="dialog-close"]').focus()
  }

  // A language change redraws the open dialog in the new language.
  function redrawDialog() {
    if (!dialog) return
    const entry = returns().find(item => item.number === dialog.number)
    if (entry) redrawDialogIn(dialogHost, detailsMarkup(entry), trapFocus)
    else closeDialog()
  }

  function closeDialog() {
    if (!dialog) return
    const {opener} = dialog
    dialog = null
    dialogHost.innerHTML = ''
    releaseFocus?.()
    if (opener?.isConnected) opener.focus()
  }

  function headMarkup() {
    return pageHead({
      t,
      section: t('POS System Management'),
      title: t('POS Return'),
      context: 'posReturns',
    })
  }

  function receiptMarkup(entry) {
    const lines = entry.returned.map(line => `
      <tr>
        <td>${esc(returnedLineLabel(line))}</td>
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

  function printReceipt(number) {
    const entry = returns().find(item => item.number === number)
    if (entry) printSheet(receiptMarkup(entry))
  }

  function render() {
    head.innerHTML = headMarkup()
    listInstance.setRows(returns().map(row))
    listInstance.activate({root: canvas, footer})
  }

  root.addEventListener('click', event => {
    const button = event.target.closest('[data-action]')
    if (!button) return
    if (button.dataset.action === 'details') openDetails(Number(button.dataset.return))
    else if (button.dataset.action === 'print-return') printReceipt(Number(button.dataset.return))
  })
  // Print in the dialog footer bubbles to the root listener above.
  dialogHost.addEventListener('click', event => {
    if (event.target.matches('[data-pos-dialog-scrim]') || event.target.closest('[data-action="dialog-close"]')) closeDialog()
  })
  dialogHost.addEventListener('keydown', event => {
    if (event.key === 'Escape') closeDialog()
  })
  document.addEventListener('pos:row-action', ({detail}) => {
    if (detail.context !== 'posReturns') return
    if (detail.command === 'details') openDetails(Number(detail.key))
    else if (detail.command === 'print-return') printReceipt(Number(detail.key))
  })

  function deactivate() {
    if (!mounted) return
    closeDialog()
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
      unsubscribeLocale ??= locale.subscribe(() => {
        render()
        redrawDialog()
      })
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
