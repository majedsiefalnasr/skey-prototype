// Waiter display for the restaurant POS: items the kitchen marked ready and
// nobody has taken to the table yet, grouped by table, with how long each has
// been waiting and a Served button.
import {POS_POINTS} from '../../prototype/fixtures/pos.js'
import {escapeHtml, icon} from '../../components/collab/fields.js'
import {pageHead} from '../../components/page-head.js'
import {getOrders, lineKey, onOrdersChange, serveLine} from './orders-store.js'
import {itemOf, optionLabels} from './item-options.js'

const ROOT_CLASS = 'waiter-display-view flex min-h-0 flex-1 flex-col gap-3'
const TOUCH = 'touch:min-h-11'
const WAITING_REFRESH_MS = 30000

// Ready items still to serve, by table. Dine-in orders that are open or on
// hold only: takeaway and delivery are not carried to a table. The table that
// has waited longest comes first.
export function waiterDisplayGroups(orders = getOrders()) {
  const tables = new Map()
  for (const order of orders) {
    const point = POS_POINTS.find(entry => entry.id === order.pointId)
    if (point?.business !== 'restaurant' || order.type !== 'dine-in' || !['open', 'hold'].includes(order.status)) continue
    for (const line of order.lines) {
      if (!(line.sent > 0) || line.kitchenStatus !== 'ready' || line.served) continue
      const entry = tables.get(order.table) ?? {table: order.table, items: []}
      entry.items.push({orderNumber: order.number, key: lineKey(line), itemId: line.itemId, color: line.color, size: line.size, addons: line.addons, qty: line.sent, note: line.note, readyAt: line.readyAt ?? Date.now()})
      tables.set(order.table, entry)
    }
  }
  const groups = [...tables.values()]
  for (const group of groups) group.items.sort((first, second) => first.readyAt - second.readyAt)
  return groups.sort((first, second) => first.items[0].readyAt - second.items[0].readyAt)
}

export function createWaiterDisplay({t, locale, listInstance}) {
  const root = document.createElement('div')
  root.className = ROOT_CLASS
  root.innerHTML = `
    <header data-waiter-head></header>
    <p class="sr-only" aria-live="polite" data-waiter-live></p>
    <p class="m-0 px-4 text-body text-muted [.d1_&]:px-0" data-waiter-empty></p>
    <div class="canvas" data-waiter-canvas></div>
    <div class="fnav fnav-list" data-waiter-fnav></div>
  `
  const head = root.querySelector('[data-waiter-head]')
  const live = root.querySelector('[data-waiter-live]')
  const empty = root.querySelector('[data-waiter-empty]')
  const canvas = root.querySelector('[data-waiter-canvas]')
  const footer = root.querySelector('[data-waiter-fnav]')
  let mounted = false
  let unsubscribeOrders = null
  let unsubscribeLocale = null
  let waitingTimer = null

  const esc = value => escapeHtml(String(value ?? ''))
  const tr = (key, values = {}) =>
    Object.entries(values).reduce((text, [name, value]) => text.replaceAll(`{${name}}`, String(value)), t(key))
  const itemName = item => t(itemOf(item.itemId)?.name || item.itemId)
  const itemOptions = item => optionLabels(t, itemOf(item.itemId), item).join(' · ')
  // Name and options in one line, so two sizes of an item do not read the same.
  const itemLabel = item => [itemName(item), itemOptions(item)].filter(Boolean).join(' · ')

  const waitingText = since => {
    const minutes = Math.max(0, Math.floor((Date.now() - since) / 60000))
    return minutes ? tr('Waiting {count} min', {count: minutes}) : t('Waiting under 1 min')
  }

  function itemMarkup(item) {
    const options = itemOptions(item)
    return `<li class="flex items-start gap-3 border-b border-line-2 px-3 py-2 last:border-b-0" data-waiter-item data-line-key="${esc(item.key)}">
      <span class="min-w-6 flex-none text-center text-body font-semibold tabular-nums">${item.qty}×</span>
      <div class="min-w-0 flex-1">
        <p class="m-0 text-body font-semibold text-ink wrap-anywhere">${esc(itemName(item))}</p>
          ${options ? `<p class="m-0 text-small text-muted wrap-anywhere">${esc(options)}</p>` : ''}
        ${item.note ? `<p class="m-0 text-small text-accent wrap-anywhere">${esc(tr('Kitchen note: {note}', {note: item.note}))}</p>` : ''}
        <p class="m-0 text-small text-muted"><span data-waiting data-since="${item.readyAt}">${esc(waitingText(item.readyAt))}</span></p>
      </div>
      <button type="button" class="lbtn pri flex-none ${TOUCH}" data-action="serve" data-order="${esc(item.orderNumber)}" data-line="${esc(item.key)}" aria-label="${esc(tr('Mark {item} as served', {item: itemLabel(item)}))}">${icon('i-check', 14)}${esc(t('Served'))}</button>
    </li>`
  }

  function tableMarkup(group) {
    const label = tr('Table {table}', {table: group.table})
    return `<article class="flex min-w-0 flex-col self-start overflow-hidden rounded-lg border border-line bg-surface" role="listitem" data-list-row-key="${esc(group.table)}" data-waiter-table="${esc(group.table)}" aria-label="${esc(label)}">
      <header class="flex items-center gap-2 border-b border-line p-3">
        <h2 class="m-0 text-heading font-semibold text-ink">${esc(label)}</h2>
        <span class="badge ok ms-auto">${group.items.length}</span>
      </header>
      <ul class="m-0 list-none p-0" aria-label="${esc(tr('Ready items for table {table}', {table: group.table}))}">${group.items.map(itemMarkup).join('')}</ul>
    </article>`
  }

  // One row per table: the card shows its items; the list row serves them from its menu.
  function tableRow(group) {
    return {
      id: group.table,
      table: group.table,
      itemsLabel: group.items.map(item => `${item.qty}× ${itemLabel(item)}`).join(', '),
      count: group.items.length,
      waitingSince: group.items[0].readyAt,
      waitingLabel: waitingText(group.items[0].readyAt),
      menu: group.items.map(item => ({
        command: `${item.orderNumber}:${encodeURIComponent(item.key)}`,
        icon: 'i-check',
        label: tr('Mark {item} as served', {item: itemLabel(item)}),
      })),
      cardHtml: tableMarkup(group),
    }
  }

  function render() {
    const groups = waiterDisplayGroups()
    head.innerHTML = pageHead({
      t,
      section: t('POS System Management'),
      title: t('Waiter display'),
      context: 'posWaiter',
      note: t('Ready items to take to the tables.'),
    })
    const message = groups.length ? '' : t('Nothing is waiting to be served.')
    empty.textContent = message
    empty.hidden = !message
    live.textContent = message || tr('Ready items: {count}', {count: groups.reduce((sum, group) => sum + group.items.length, 0)})
    canvas.hidden = !groups.length
    listInstance.setRows(groups.map(tableRow))
    listInstance.activate({root: canvas, footer})
    // After the list: it writes the footer's classes on each draw.
    footer.classList.toggle('hidden!', !groups.length)
  }

  function tickWaiting() {
    for (const element of root.querySelectorAll('[data-waiting]')) element.textContent = waitingText(Number(element.dataset.since))
  }

  function onClick(event) {
    const button = event.target.closest('[data-action="serve"]')
    if (button) serveLine(Number(button.dataset.order), button.dataset.line)
  }

  function deactivate() {
    if (!mounted) return
    unsubscribeOrders?.()
    unsubscribeLocale?.()
    listInstance.deactivate()
    clearInterval(waitingTimer)
    mounted = false
    root.remove()
  }

  root.addEventListener('click', onClick)
  document.addEventListener('pos:row-action', ({detail}) => {
    if (detail.context !== 'posWaiter') return
    const [orderNumber, key] = detail.command.split(':')
    serveLine(Number(orderNumber), decodeURIComponent(key))
  })

  return {
    id: 'waiter-display',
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
        waitingTimer = setInterval(tickWaiting, WAITING_REFRESH_MS)
      }
      mounted = true
      render()
    },
    deactivate,
    dispose: deactivate,
  }
}
