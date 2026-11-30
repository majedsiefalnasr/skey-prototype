// Kitchen Display System (KDS) for the restaurant POS.
// Receives dine-in orders from POS points, shows items with kitchen notes,
// and lets kitchen staff mark orders/items as ready.
import {
  POS_POINTS,
  POS_ITEMS,
  POS_RETAIL_ITEMS,
  POS_SEED_ORDERS,
} from '../../prototype/fixtures/pos.js'
import {
  ERROR_CLASS,
  escapeHtml,
  icon,
  sectionMessage,
} from '../../components/collab/fields.js'
import {intlLocale} from '../../core/locale.js'
import {orderTotals} from './order-math.js'

const ALL_ITEMS = [...POS_ITEMS, ...POS_RETAIL_ITEMS]

function seededOrder(seed) {
  const business = POS_POINTS.find(point => point.id === seed.pointId).business
  const lines = seed.lines.map(line => {
    const spec = {itemId: line.itemId, color: line.color || '', size: line.size || '', addons: [...(line.addons || [])], note: ''}
    const item = ALL_ITEMS.find(entry => entry.id === line.itemId)
    return {...spec, discount: null, key: [spec.itemId, spec.color, spec.size, [...spec.addons].sort().join('+'), spec.note.trim()].join('|'), qty: line.qty, unit: item.price}
  })
  const time = Date.now() - ((seed.daysAgo || 0) * 1440 + seed.minutesAgo) * 60000
  const created = {
    pointId: seed.pointId,
    number: seed.number,
    time,
    type: seed.type,
    customer: seed.customer,
    table: seed.table || '',
    guests: seed.guests || '1',
    status: seed.status,
    lines,
    discount: seed.discount ? {...seed.discount} : {type: 'percent', value: 0},
    sale: null,
    canceled: seed.canceledMinutesAgo ? {time: Date.now() - seed.canceledMinutesAgo * 60000, by: 'Cashier', reason: seed.cancelReason || 'other', note: ''} : null,
  }
  if (seed.payments) {
    const payments = seed.payments.map(payment => ({tendered: payment.amount, change: 0, ...payment}))
    created.sale = {
      order: created,
      totals: orderTotals(lines, {discount: created.discount, vatRate: 0.14, vatIncluded: false}),
      payments,
      refunds: [],
      change: Math.round(payments.reduce((sum, payment) => sum + payment.change, 0)),
      offline: false,
      time,
      by: 'Cashier',
    }
  }
  return created
}

const orders = POS_SEED_ORDERS.map(seededOrder)

const TOUCH = '[.pos-touch_&]:min-h-11'
const TOUCH_ICON = '[.pos-touch_&]:min-h-11 [.pos-touch_&]:min-w-11'
const PANEL = 'rounded-lg border border-line bg-surface'
const FOCUS_RING = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)]'
const KITCHEN_ROOT = 'kitchen-view flex min-h-0 flex-1 flex-col gap-3 pt-4 pb-4'

// Status progression: pending → preparing → ready
const KITCHEN_STATUS_ORDER = ['pending', 'preparing', 'ready']
const KITCHEN_STATUS_LABEL = {
  pending: 'قيد الانتظار',
  preparing: 'قيد التحضير',
  ready: 'جاهز',
}
const KITCHEN_STATUS_TONE = {
  pending: 'warn',
  preparing: 'info',
  ready: 'ok',
}

function itemById(id) {
  return ALL_ITEMS.find(item => item.id === id)
}

function pointById(id) {
  return POS_POINTS.find(point => point.id === id)
}

function lineKey(line) {
  return [line.itemId, line.color || '', line.size || '', [...line.addons].sort().join('+'), line.note.trim()].join('|')
}

function clock(time) {
  return new Date(time).toLocaleTimeString(intlLocale(), {hour: '2-digit', minute: '2-digit'})
}

export function createKitchen({t, locale, formatDate = value => value, toast, trapFocus, releaseFocus}) {
  const root = document.createElement('div')
  root.className = KITCHEN_ROOT
  root.innerHTML = `
    <p class="sr-only" aria-live="polite" data-kitchen-live></p>
    <header class="md:sticky md:top-0 md:z-[5] md:bg-[var(--bg)]" data-kitchen-strip></header>
    <div class="flex min-h-0 flex-1 flex-col gap-3" data-kitchen-orders></div>
  `
  const strip = root.querySelector('[data-kitchen-strip]')
  const ordersRegion = root.querySelector('[data-kitchen-orders]')
  const live = root.querySelector('[data-kitchen-live]')

  // Kitchen-specific state
  const state = {
    filter: 'all', // all, pending, preparing, ready
    station: 'all', // all, grill, fryer, cold, drinks
    sound: true,
    autoAdvance: true, // auto-advance item status when all items in order are ready
  }
  let mounted = false
  let unsubscribeLocale = null

  const esc = value => escapeHtml(String(value ?? ''))
  const tr = (key, values = {}) =>
    Object.entries(values).reduce((text, [name, value]) => text.replaceAll(`{${name}}`, String(value)), t(key))

  // Get dine-in orders that are open/hold (not paid/canceled/return)
  function kitchenOrders() {
    return orders
      .filter(entry => {
        const point = pointById(entry.pointId)
        // Only restaurant points with dine-in orders
        if (!point || point.business !== 'restaurant') return false
        if (!entry.type === 'dine-in') return false
        if (!['open', 'hold'].includes(entry.status)) return false
        return true
      })
      .map(entry => {
        const point = pointById(entry.pointId)
        const totals = orderTotals(entry.lines, {discount: entry.discount, vatRate: 0.14, vatIncluded: false})
        // Determine kitchen status from line statuses
        const lineStatuses = entry.lines.map(line => line.kitchenStatus || 'pending')
        const orderStatus = lineStatuses.every(s => s === 'ready') ? 'ready'
          : lineStatuses.some(s => s === 'preparing') ? 'preparing'
          : 'pending'
        return {
          ...entry,
          pointName: t(point.name),
          table: entry.table,
          guests: entry.guests,
          time: entry.time,
          status: orderStatus,
          statusLabel: t(KITCHEN_STATUS_LABEL[orderStatus]),
          statusTone: KITCHEN_STATUS_TONE[orderStatus],
          totals,
          lines: entry.lines.map(line => ({
            ...line,
            itemName: t(itemById(line.itemId)?.name || line.itemId),
            kitchenStatus: line.kitchenStatus || 'pending',
            kitchenStatusLabel: t(KITCHEN_STATUS_LABEL[line.kitchenStatus || 'pending']),
          })),
        }
      })
      .sort((a, b) => {
        // Sort by status priority (pending first), then by time
        const statusPriority = {pending: 0, preparing: 1, ready: 2}
        const aPriority = statusPriority[a.status]
        const bPriority = statusPriority[b.status]
        if (aPriority !== bPriority) return aPriority - bPriority
        return a.time - b.time
      })
  }

  function filteredOrders() {
    const list = kitchenOrders()
    if (state.filter !== 'all') {
      return list.filter(order => order.status === state.filter)
    }
    return list
  }

  function announce(message) {
    live.textContent = ''
    requestAnimationFrame(() => (live.textContent = message))
  }

  function playSound() {
    if (!state.sound) return
    // Create a simple notification sound
    const ctx = new (window.AudioContext || window.webkitAudioContext)()
    const oscillator = ctx.createOscillator()
    const gain = ctx.createGain()
    oscillator.connect(gain)
    gain.connect(ctx.destination)
    oscillator.type = 'sine'
    oscillator.frequency.value = 880
    gain.gain.setValueAtTime(0.1, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.5)
    oscillator.start(ctx.currentTime)
    oscillator.stop(ctx.currentTime + 0.5)
  }

  function advanceLineStatus(order, lineKey) {
    const line = order.lines.find(l => lineKey(l) === lineKey)
    if (!line) return
    const currentIndex = KITCHEN_STATUS_ORDER.indexOf(line.kitchenStatus)
    if (currentIndex < KITCHEN_STATUS_ORDER.length - 1) {
      line.kitchenStatus = KITCHEN_STATUS_ORDER[currentIndex + 1]
      line.kitchenStatusLabel = t(KITCHEN_STATUS_LABEL[line.kitchenStatus])
      // Find the actual order in the orders array and update it
      const realOrder = orders.find(o => o.number === order.number)
      if (realOrder) {
        const realLine = realOrder.lines.find(l => lineKey(l) === lineKey)
        if (realLine) realLine.kitchenStatus = line.kitchenStatus
      }
      announce(tr('{item} is now {status}', {item: line.itemName, status: line.kitchenStatusLabel}))
      playSound()
      if (state.autoAdvance && order.lines.every(l => l.kitchenStatus === 'ready')) {
        // All lines ready, order will show as ready on next render
      }
      render()
    }
  }

  function toggleOrderReady(order) {
    const realOrder = orders.find(o => o.number === order.number)
    if (!realOrder) return
    const allReady = realOrder.lines.every(l => l.kitchenStatus === 'ready')
    if (allReady) {
      // Reset all to pending (for re-cook)
      realOrder.lines.forEach(l => { l.kitchenStatus = 'pending' })
      announce(tr('Order #{number} reset to pending', {number: order.number}))
    } else {
      // Mark all as ready
      realOrder.lines.forEach(l => { l.kitchenStatus = 'ready' })
      announce(tr('Order #{number} marked ready', {number: order.number}))
      playSound()
    }
    render()
  }

  function lineDetails(line) {
    const item = itemById(line.itemId)
    const color = item.options?.colors?.find(c => c.id === line.color)
    const size = item.options?.sizes?.find(s => s.id === line.size)
    const addons = line.addons.map(id => item.options?.addons?.find(a => a.id === id)?.label).filter(Boolean)
    return [color?.label, size?.label, ...addons].filter(Boolean).map(label => t(label)).join(' · ')
  }

  function orderCard(order) {
    const statusBadge = `<span class="badge ${order.statusTone}">${esc(order.statusLabel)}</span>`
    const lines = order.lines.map(line => {
      const status = line.kitchenStatus
      const statusTone = KITCHEN_STATUS_TONE[status]
      const statusLabel = t(KITCHEN_STATUS_LABEL[status])
      const isReady = status === 'ready'
      const canAdvance = status !== 'ready'
      const key = lineKey(line)
      return `
        <li class="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-3 border-b border-[var(--line-2)] px-3 py-2 ${isReady ? 'opacity-60' : ''}" data-line-key="${esc(key)}">
          <div class="inline-flex items-center gap-0.5" role="group" aria-label="${esc(tr('Quantity of {item}', {item: line.itemName}))}">
            <span class="min-w-6 text-center text-body font-semibold tabular-nums">${line.qty}×</span>
          </div>
          <div class="min-w-0">
            <p class="m-0 text-body font-semibold text-ink [overflow-wrap:anywhere]">${esc(line.itemName)}</p>
            ${lineDetails(line) ? `<p class="m-0 text-small text-muted">${esc(lineDetails(line))}</p>` : ''}
            ${line.note ? `<p class="m-0 text-small text-[var(--accent)]">${esc(tr('Kitchen note: {note}', {note: line.note}))}</p>` : ''}
          </div>
          <div class="flex items-center gap-2">
            <span class="badge ${statusTone} whitespace-nowrap">${esc(statusLabel)}</span>
            ${canAdvance ? `
              <button type="button" class="lbtn pri ${TOUCH}" data-action="advance-line" data-order="${esc(order.number)}" data-line="${esc(key)}" aria-label="${esc(tr('Mark {item} as {nextStatus}', {item: line.itemName, nextStatus: t(KITCHEN_STATUS_LABEL[KITCHEN_STATUS_ORDER[KITCHEN_STATUS_ORDER.indexOf(status) + 1]])}))}">
                ${icon(KITCHEN_STATUS_ORDER.indexOf(status) === 0 ? 'i-play' : 'i-check', 14)}
              </button>
            ` : ''}
          </div>
        </li>
      `
    }).join('')

    return `
      <article class="${PANEL} flex flex-col overflow-hidden" data-order="${esc(order.number)}">
        <header class="flex flex-wrap items-center justify-between gap-3 border-b border-line p-3">
          <div class="flex items-center gap-3">
            <h3 class="m-0 text-heading font-semibold text-ink">${esc(tr('Order #{number}', {number: order.number}))}</h3>
            ${statusBadge}
          </div>
          <div class="flex flex-wrap items-center gap-2 text-small text-muted">
            ${order.table ? `${icon('i-grid', 14)}${esc(tr('Table {table}', {table: order.table}))}` : ''}
            ${order.guests ? `${icon('i-users', 14)}${esc(tr('{count} guests', {count: order.guests}))}` : ''}
            ${icon('i-clock', 14)}${esc(clock(order.time))}
            ${icon('i-map-pin', 14)}${esc(order.pointName)}
          </div>
        </header>
        <ul class="m-0 list-none p-0 flex-1 overflow-auto" aria-label="${esc(tr('Items for order #{number}', {number: order.number}))}">
          ${lines}
        </ul>
        <footer class="flex flex-wrap items-center justify-between gap-2 border-t border-line p-3">
          <span class="text-small text-muted">${esc(tr('{count} items', {count: order.lines.length}))} · ${esc(tr('Total: {total}', {total: order.totals.total.toFixed(2)}))}</span>
          <div class="flex items-center gap-2">
            ${order.status !== 'ready' ? `
              <button type="button" class="lbtn pri ${TOUCH}" data-action="ready-order" data-order="${esc(order.number)}" aria-label="${esc(tr('Mark order #{number} as ready', {number: order.number}))}">
                ${icon('i-check-circle', 14)}${esc(t('Mark ready'))}
              </button>
            ` : `
              <button type="button" class="lbtn out ${TOUCH}" data-action="reset-order" data-order="${esc(order.number)}" aria-label="${esc(tr('Reset order #{number} to pending', {number: order.number}))}">
                ${icon('i-rotate-ccw', 14)}${esc(t('Reset'))}
              </button>
            `}
          </div>
        </footer>
      </article>
    `
  }

  function stripMarkup() {
    const pendingCount = kitchenOrders().filter(o => o.status === 'pending').length
    const preparingCount = kitchenOrders().filter(o => o.status === 'preparing').length
    const readyCount = kitchenOrders().filter(o => o.status === 'ready').length
    const soundLabel = t(state.sound ? 'Mute alerts' : 'Enable alerts')
    const soundIcon = state.sound ? 'i-bell' : 'i-bell-off'
    const autoLabel = t(state.autoAdvance ? 'Auto-advance: on' : 'Auto-advance: off')
    return `
      <div class="flex flex-wrap items-center gap-x-5 gap-y-2 ${PANEL} px-3 py-2">
        <nav class="crumbs" aria-label="Breadcrumb">
          <a href="/" data-home-link>${esc(t('Home'))}</a>
          <span class="sep">›</span>
          <span>${esc(t('POS System Management'))}</span>
          <span class="sep">›</span>
          <span aria-current="page">${esc(t('Kitchen Display'))}</span>
        </nav>
        <h1 class="mt-2 text-page-title font-semibold text-ink">${esc(t('Kitchen Display System'))}</h1>
        <div class="ms-auto flex flex-wrap items-center gap-3">
          <div class="flex items-center gap-2 text-small text-muted">
            <span class="badge warn">${pendingCount}</span>
            <span class="badge info">${preparingCount}</span>
            <span class="badge ok">${readyCount}</span>
          </div>
          <div class="flex items-center gap-2 [&_button]:whitespace-nowrap [.pos-touch_&_button]:min-h-11">
            ${['all', 'pending', 'preparing', 'ready'].map(f => `
              <button type="button" class="ibtn border border-line ${FOCUS_RING} ${TOUCH} ${state.filter === f ? 'bg-[var(--accent)] text-accent border-[var(--accent)]' : ''}" data-action="filter" data-filter="${f}" aria-pressed="${state.filter === f}">
                ${esc(t({all: 'All', pending: 'Pending', preparing: 'Preparing', ready: 'Ready'}[f]))}
              </button>
            `).join('')}
          </div>
          <button type="button" class="ibtn border border-line ${FOCUS_RING} ${TOUCH} ${TOUCH_ICON}" data-action="sound" aria-pressed="${state.sound}" aria-label="${esc(soundLabel)}">
            ${icon(soundIcon, 14)}
          </button>
          <button type="button" class="ibtn border border-line ${FOCUS_RING} ${TOUCH}" data-action="auto-advance" aria-pressed="${state.autoAdvance}" aria-label="${esc(autoLabel)}">
            ${icon('i-zap', 14)}${esc(autoLabel)}
          </button>
        </div>
      </div>
    `
  }

  function ordersMarkup() {
    const list = filteredOrders()
    if (!list.length) {
      return sectionMessage({
        iconName: 'i-check-circle',
        title: t('All caught up'),
        body: t('No orders waiting in the kitchen.'),
      })
    }
    return `<div class="grid gap-3" role="list" aria-label="${esc(t('Kitchen orders'))}">${list.map(orderCard).join('')}</div>`
  }

  function bindEvents() {
    // Strip events
    strip.addEventListener('click', e => {
      const action = e.target.closest('[data-action]')
      if (!action) return
      const {action: act} = action.dataset
      if (act === 'filter') {
        state.filter = action.dataset.filter
        render()
      } else if (act === 'sound') {
        state.sound = !state.sound
        render()
      } else if (act === 'auto-advance') {
        state.autoAdvance = !state.autoAdvance
        render()
      }
    })

    // Orders events
    ordersRegion.addEventListener('click', e => {
      const action = e.target.closest('[data-action]')
      if (!action) return
      const {action: act} = action.dataset
      if (act === 'advance-line') {
        const orderNumber = Number(action.dataset.order)
        const lineKeyStr = action.dataset.line
        const order = orders.find(o => o.number === orderNumber)
        if (order) advanceLineStatus(order, lineKeyStr)
      } else if (act === 'ready-order') {
        const orderNumber = Number(action.dataset.order)
        const order = orders.find(o => o.number === orderNumber)
        if (order) toggleOrderReady(order)
      } else if (act === 'reset-order') {
        const orderNumber = Number(action.dataset.order)
        const order = orders.find(o => o.number === orderNumber)
        if (order) toggleOrderReady(order)
      }
    })
  }

  function render() {
    strip.innerHTML = stripMarkup()
    ordersRegion.innerHTML = ordersMarkup()
  }

  function mount() {
    if (mounted) return
    bindEvents()
    mounted = true
    unsubscribeLocale = locale.subscribe(render)
    render()
  }

  function dispose() {
    if (!mounted) return
    unsubscribeLocale?.()
    mounted = false
  }

  return {mount, dispose, root}
}