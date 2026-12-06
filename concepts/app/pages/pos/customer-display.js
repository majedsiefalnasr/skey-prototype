// Customer display for the restaurant POS: the order numbers the kitchen is
// still preparing and the ones ready to collect. It is view only, fills the
// content area, never locks by itself, and shows no names, items or amounts.
import {POS_POINTS} from '../../prototype/fixtures/pos.js'
import {escapeHtml} from '../../components/collab/fields.js'
import {getOrders, leftKitchen, onOrdersChange} from './orders-store.js'

const ROOT_CLASS = 'customer-display-view flex min-h-0 flex-1 flex-col gap-4 pb-4'
const COLUMNS = [
  {key: 'preparing', title: 'Preparing', empty: 'Nothing is being prepared right now.', tone: 'info'},
  {key: 'ready', title: 'Ready', empty: 'No order is ready yet.', tone: 'ok'},
]

// The order numbers the kitchen still works on, by the Chef display's rule:
// restaurant orders with items sent to the kitchen, not cancelled. An order is
// Ready when every sent item is ready. A dine-in order stays until it is paid.
export function customerDisplayGroups(orders = getOrders()) {
  const groups = {preparing: [], ready: []}
  for (const order of orders) {
    const point = POS_POINTS.find(entry => entry.id === order.pointId)
    if (point?.business !== 'restaurant' || leftKitchen(order)) continue
    const sent = order.lines.filter(line => line.sent > 0)
    if (!sent.length) continue
    const open = ['open', 'hold'].includes(order.status)
    const waitingTakeaway = order.status === 'paid' && order.type !== 'dine-in' && sent.some(line => line.kitchenStatus !== 'ready')
    if (!open && !waitingTakeaway) continue
    const ready = sent.every(line => line.kitchenStatus === 'ready')
    groups[ready ? 'ready' : 'preparing'].push(order.number)
  }
  for (const key of Object.keys(groups)) groups[key].sort((first, second) => first - second)
  return groups
}

export function createCustomerDisplay({t, locale}) {
  const root = document.createElement('div')
  root.className = ROOT_CLASS
  let mounted = false
  let unsubscribeOrders = null
  let unsubscribeLocale = null

  const esc = value => escapeHtml(String(value ?? ''))

  function columnMarkup({key, title, empty, tone}, numbers) {
    const body = numbers.length
      ? `<ul class="m-0 grid list-none grid-cols-2 gap-3 p-0 md:grid-cols-4" role="list">${numbers
          .map(number => `<li class="rounded-lg border border-line bg-bg p-4 text-center text-page-title font-bold tabular-nums text-ink" dir="ltr">${esc(number)}</li>`)
          .join('')}</ul>`
      : `<p class="m-0 text-body text-muted">${esc(t(empty))}</p>`
    return `<section class="flex min-w-0 flex-col gap-3 rounded-xl border border-line bg-surface p-4" aria-labelledby="customer-display-${key}" data-customer-display-column="${key}">
      <header class="flex items-center gap-2"><h2 class="m-0 text-subtitle font-semibold text-ink" id="customer-display-${key}">${esc(t(title))}</h2><span class="badge ${tone} ms-auto">${numbers.length}</span></header>
      ${body}
    </section>`
  }

  function render() {
    const groups = customerDisplayGroups()
    root.innerHTML = `<header class="grid gap-1">
        <h1 class="m-0 text-page-title font-semibold leading-tight text-ink">${esc(t('Customer display'))}</h1>
        <p class="m-0 text-body text-muted">${esc(t('Order numbers in preparation and ready to collect.'))}</p>
      </header>
      <div class="grid flex-1 items-start gap-4 md:grid-cols-2" aria-live="polite">${COLUMNS.map(column => columnMarkup(column, groups[column.key])).join('')}</div>`
  }

  function deactivate() {
    if (!mounted) return
    unsubscribeOrders?.()
    unsubscribeLocale?.()
    mounted = false
    root.remove()
  }

  return {
    id: 'customer-display',
    get roots() {
      return mounted ? [root] : []
    },
    activate() {
      if (!root.isConnected) document.querySelector('.page-content').append(root)
      root.hidden = false
      if (!mounted) {
        unsubscribeOrders = onOrdersChange(() => {
          if (mounted) render()
        })
        unsubscribeLocale = locale.subscribe(render)
      }
      mounted = true
      render()
    },
    deactivate,
    dispose: deactivate,
  }
}
