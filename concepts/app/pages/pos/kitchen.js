// Chef display for the restaurant POS.
// Shows only what the cashier has sent to the kitchen, with kitchen notes and
// cancelled items, lets kitchen staff mark orders/items as ready, can be
// narrowed to one station, and tells the kitchen when an order was cancelled.
import {
  POS_POINTS,
  POS_ITEMS,
  POS_RETAIL_ITEMS,
  POS_CANCEL_REASONS,
  POS_ORDER_TYPES,
  POS_STATIONS,
} from '../../prototype/fixtures/pos.js'
import {
  getOrders,
  setLineKitchenStatus,
  acknowledgeCancel,
  onOrdersChange,
  lineKey as storeLineKey,
} from './orders-store.js'
import {
  ERROR_CLASS,
  countTabs,
  escapeHtml,
  icon,
} from '../../components/collab/fields.js'
import {intlLocale} from '../../core/locale.js'
import {coverShell} from './full-screen.js'

const ALL_ITEMS = [...POS_ITEMS, ...POS_RETAIL_ITEMS]

const TOUCH = 'touch:min-h-11'
const TOUCH_ICON = 'touch:min-h-11 touch:min-w-11'
const PANEL = 'rounded-lg border border-line bg-surface'
const FOCUS_RING = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus'
const KITCHEN_ROOT = 'kitchen-view flex min-h-0 flex-1 flex-col gap-3 pb-4'
const FULLSCREEN_KEY = 'skey-chef-fullscreen'
const FULLSCREEN_CLASSES = 'fixed inset-0 z-110 overflow-auto bg-bg px-4'
const WAITING_TICK_MS = 30000

// Status progression: pending → preparing → ready
const KITCHEN_STATUS_ORDER = ['pending', 'preparing', 'ready']
const KITCHEN_STATUS_LABEL = {
  pending: 'Pending',
  preparing: 'Preparing',
  ready: 'Ready',
}
const KITCHEN_STATUS_KEY = {...KITCHEN_STATUS_LABEL, pending: 'Kitchen pending'}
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

const lineKey = storeLineKey

function clock(time, language) {
  return new Date(time).toLocaleTimeString(intlLocale(language), {hour: '2-digit', minute: '2-digit'})
}

function stationOf(itemId) {
  const category = itemById(itemId)?.category
  return POS_STATIONS.find(station => station.categories.includes(category))?.id
}

function readFullscreen() {
  try {
    return localStorage.getItem(FULLSCREEN_KEY) === 'on'
  } catch {
    return false
  }
}

function saveFullscreen(on) {
  try {
    localStorage.setItem(FULLSCREEN_KEY, on ? 'on' : 'off')
  } catch {}
}

function reasonLabel(t, reason, note) {
  return reason === 'other' ? note : t(POS_CANCEL_REASONS.find(entry => entry.id === reason).label)
}

export function createKitchen({t, locale, formatDate = value => value, toast, trapFocus, releaseFocus, listInstance}) {
  const statusText = status => t(KITCHEN_STATUS_KEY[status], KITCHEN_STATUS_LABEL[status])
  const root = document.createElement('div')
  root.className = KITCHEN_ROOT
  root.innerHTML = `
    <p class="sr-only" aria-live="polite" data-kitchen-live></p>
    <header class="md:sticky md:top-0 md:z-5 md:bg-surface md:[.fixed>&]:bg-bg" data-kitchen-strip></header>
    <div class="canvas" data-kitchen-canvas></div>
    <div class="fnav fnav-list" data-kitchen-fnav></div>
  `
  const strip = root.querySelector('[data-kitchen-strip]')
  const canvas = root.querySelector('[data-kitchen-canvas]')
  const footer = root.querySelector('[data-kitchen-fnav]')
  const live = root.querySelector('[data-kitchen-live]')

  // Kitchen-specific state
  const state = {
    station: 'all', // all, or a POS_STATIONS id
    sound: true,
    fullscreen: false,
  }
  let mounted = false
  let waitingTimer = null
  let unsubscribeLocale = null
  let unsubscribeOrders = null
  let keyAbort = null

  const esc = value => escapeHtml(String(value ?? ''))
  const tr = (key, values = {}) =>
    Object.entries(values).reduce((text, [name, value]) => text.replaceAll(`{${name}}`, String(value)), t(key))

  const atStation = (itemId, station = state.station) => station === 'all' || stationOf(itemId) === station

  const waitingText = since => {
    const minutes = Math.max(0, Math.floor((Date.now() - since) / 60000))
    return minutes ? tr('Waiting {count} min', {count: minutes}) : t('Waiting under 1 min')
  }

  function tickWaiting() {
    for (const element of root.querySelectorAll('[data-waiting]')) element.textContent = waitingText(Number(element.dataset.since))
  }

  function applyFullscreen() {
    for (const name of FULLSCREEN_CLASSES.split(' ')) root.classList.toggle(name, state.fullscreen)
    coverShell(state.fullscreen)
  }

  // Orders with items sent to the kitchen. Dine in is paid after the meal, so a
  // paid dine-in order leaves. Takeaway and delivery are paid before cooking,
  // so they stay until every sent item is ready. A cancelled order stays as a
  // notice until the kitchen acknowledges it. A station sees only its own
  // lines and cancelled items, and the orders that have some.
  function kitchenOrders(station = state.station) {
    return getOrders()
      .filter(entry => {
        const point = pointById(entry.pointId)
        if (!point || point.business !== 'restaurant') return false
        const sent = entry.lines.filter(line => line.sent > 0 && atStation(line.itemId, station))
        const voided = (entry.voids || []).filter(entryVoid => atStation(entryVoid.itemId, station))
        if (entry.status === 'canceled') return !entry.kitchenAck && (voided.length > 0 || sent.some(line => line.kitchenStatus !== 'ready'))
        if (!sent.length) return false
        if (['open', 'hold'].includes(entry.status)) return true
        return entry.status === 'paid' && entry.type !== 'dine-in' && sent.some(line => line.kitchenStatus !== 'ready')
      })
      .map(entry => {
        const point = pointById(entry.pointId)
        const cancelled = entry.status === 'canceled'
        const sentLines = entry.lines.filter(line => line.sent > 0 && atStation(line.itemId, station))
        const lineStatuses = sentLines.map(line => line.kitchenStatus || 'pending')
        const orderStatus = lineStatuses.every(s => s === 'ready') ? 'ready'
          : lineStatuses.some(s => s === 'preparing') ? 'preparing'
          : 'pending'
        return {
          ...entry,
          pointName: t(point.name),
          table: entry.table,
          guests: entry.guests,
          time: entry.time,
          cancelled,
          status: cancelled ? 'canceled' : orderStatus,
          statusLabel: cancelled ? t('Cancelled') : statusText(orderStatus),
          statusTone: cancelled ? 'gray' : KITCHEN_STATUS_TONE[orderStatus],
          cancelNote: cancelled
            ? tr('Cancelled at {time} by {name}', {time: clock(entry.canceled.time, locale.getLocale()), name: entry.canceled.by})
            : '',
          cancelReason: cancelled ? reasonLabel(t, entry.canceled.reason, entry.canceled.note) : '',
          typeLabel: t(POS_ORDER_TYPES.find(type => type.id === entry.type).label),
          voids: (entry.voids || []).filter(voided => atStation(voided.itemId, station)).map(voided => ({
            ...voided,
            itemName: t(itemById(voided.itemId)?.name || voided.itemId),
            reasonLabel: reasonLabel(t, voided.reason, voided.note),
          })),
          lines: sentLines.map(line => ({
            ...line,
            qty: line.sent,
            itemName: t(itemById(line.itemId)?.name || line.itemId),
            kitchenStatus: line.kitchenStatus || 'pending',
            kitchenStatusLabel: statusText(line.kitchenStatus || 'pending'),
          })),
        }
      })
      .sort((a, b) => {
        // Cancelled notices first, then by status priority (pending first), then by time
        const statusPriority = {canceled: -1, pending: 0, preparing: 1, ready: 2}
        const aPriority = statusPriority[a.status]
        const bPriority = statusPriority[b.status]
        if (aPriority !== bPriority) return aPriority - bPriority
        return a.cancelled ? a.canceled.time - b.canceled.time : a.time - b.time
      })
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

  function advanceLineStatus(order, lineKeyStr) {
    const line = order.lines.find(l => lineKey(l) === lineKeyStr)
    if (!line) return
    const currentIndex = KITCHEN_STATUS_ORDER.indexOf(line.kitchenStatus || 'pending')
    if (currentIndex < KITCHEN_STATUS_ORDER.length - 1) {
      const nextStatus = KITCHEN_STATUS_ORDER[currentIndex + 1]
      // Update via shared store - this will notify all listeners (including POS if needed)
      setLineKitchenStatus(order.number, lineKeyStr, nextStatus)
      announce(tr('{item} is now {status}', {item: t(itemById(line.itemId).name), status: statusText(nextStatus)}))
      playSound()
      // Re-render will happen via store subscription
    }
  }

  function toggleOrderReady(order) {
    const realOrder = getOrders().find(o => o.number === order.number)
    if (!realOrder) return
    const sentLines = realOrder.lines.filter(l => l.sent > 0 && atStation(l.itemId))
    const allReady = sentLines.every(l => l.kitchenStatus === 'ready')
    if (allReady) {
      // Reset all to pending (for re-cook)
      sentLines.forEach(l => {
        setLineKitchenStatus(realOrder.number, lineKey(l), 'pending')
      })
      announce(tr('Order #{number} reset to pending', {number: order.number}))
    } else {
      // Mark all as ready
      sentLines.forEach(l => {
        setLineKitchenStatus(realOrder.number, lineKey(l), 'ready')
      })
      announce(tr('Order #{number} marked ready', {number: order.number}))
      playSound()
    }
    // Re-render will happen via store subscription
  }

  function lineDetails(line) {
    const item = itemById(line.itemId)
    const color = item.options?.colors?.find(c => c.id === line.color)
    const size = item.options?.sizes?.find(s => s.id === line.size)
    const addons = line.addons.map(id => item.options?.addons?.find(a => a.id === id)?.label).filter(Boolean)
    return [color?.label, size?.label, ...addons].filter(Boolean).map(label => t(label)).join(' · ')
  }

  function orderMeta(order) {
    return `
      <div class="flex flex-wrap items-center gap-2 text-small text-muted">
        ${order.table ? `${icon('i-grid', 14)}${esc(tr('Table {table}', {table: order.table}))}` : ''}
        ${order.type === 'dine-in' && order.guests ? `${icon('i-user', 14)}${esc(tr('{count} guests', {count: order.guests}))}` : `<span class="badge gray">${esc(order.typeLabel)}</span>`}
        ${icon('i-clock', 14)}${esc(clock(order.time, locale.getLocale()))}
        ${icon('i-location', 14)}${esc(order.pointName)}
      </div>
    `
  }

  function voidsMarkup(order) {
    if (!order.voids.length) return ''
    return `<ul class="m-0 grid list-none gap-1 border-t border-line p-3" aria-label="${esc(tr('Cancelled items for order #{number}', {number: order.number}))}">${order.voids
      .map(voided => `<li class="flex items-start gap-2 text-small text-danger">${icon('i-x', 14)}<span class="min-w-0 wrap-anywhere">${esc(tr('Cancelled: {count}× {item}', {count: voided.qty, item: voided.itemName}))} · <bdi>${esc(voided.reasonLabel)}</bdi></span></li>`)
      .join('')}</ul>`
  }

  // The whole order was cancelled. Its items are struck through and cannot be
  // advanced; the kitchen stops cooking it and presses Got it.
  function cancelledCard(order) {
    const lines = order.lines.map(line => `
      <li class="flex items-start gap-3 border-b border-line-2 px-3 py-2 text-muted line-through" data-line-key="${esc(lineKey(line))}">
        <span class="min-w-6 flex-none text-center text-body font-semibold tabular-nums">${line.qty}×</span>
        <span class="min-w-0 flex-1 text-body wrap-anywhere">${esc(line.itemName)}</span>
      </li>
    `).join('')
    return `
      <article class="rounded-lg border border-danger bg-surface ${FOCUS_RING} flex flex-col overflow-hidden" role="listitem" data-order="${esc(order.number)}" data-cancelled tabindex="-1">
        <header class="flex flex-wrap items-center justify-between gap-3 border-b border-line p-3">
          <div class="flex items-center gap-3">
            <h3 class="m-0 text-heading font-semibold text-ink">${esc(tr('Order #{number}', {number: order.number}))}</h3>
            <span class="badge ${order.statusTone}">${esc(order.statusLabel)}</span>
          </div>
          ${orderMeta(order)}
        </header>
        <p class="m-0 p-3 text-body text-danger wrap-anywhere">${esc(order.cancelNote)} · <bdi>${esc(order.cancelReason)}</bdi></p>
        ${lines ? `<ul class="m-0 list-none border-t border-line p-0" aria-label="${esc(tr('Items for order #{number}', {number: order.number}))}">${lines}</ul>` : ''}
        ${voidsMarkup(order)}
        <footer class="flex items-center justify-end border-t border-line p-3">
          <button type="button" class="lbtn pri ${TOUCH}" data-action="ack-cancel" data-order="${esc(order.number)}" aria-label="${esc(tr('Got it, order #{number} is cancelled', {number: order.number}))}">
            ${icon('i-check', 14)}${esc(t('Got it'))}
          </button>
        </footer>
      </article>
    `
  }

  function orderCard(order) {
    if (order.cancelled) return cancelledCard(order)
    const statusBadge = `<span class="badge ${order.statusTone}">${esc(order.statusLabel)}</span>`
    const lines = order.lines.map(line => {
      const status = line.kitchenStatus
      const statusTone = KITCHEN_STATUS_TONE[status]
      const statusLabel = statusText(status)
      const isReady = status === 'ready'
      const canAdvance = status !== 'ready'
      const key = lineKey(line)
      return `
        <li class="flex items-start gap-3 border-b border-line-2 px-3 py-2 ${isReady ? 'opacity-60' : ''}" data-line-key="${esc(key)}">
          <div class="inline-flex flex-none items-center gap-0.5" role="group" aria-label="${esc(tr('Quantity of {item}', {item: line.itemName}))}">
            <span class="min-w-6 flex-none text-center text-body font-semibold tabular-nums">${line.qty}×</span>
          </div>
          <div class="min-w-0 flex-1">
            <p class="m-0 text-body font-semibold text-ink wrap-anywhere">${esc(line.itemName)}</p>
            ${lineDetails(line) ? `<p class="m-0 text-small text-muted">${esc(lineDetails(line))}</p>` : ''}
            ${line.note ? `<p class="m-0 text-small text-accent">${esc(tr('Kitchen note: {note}', {note: line.note}))}</p>` : ''}
          </div>
          <div class="flex flex-none items-center gap-2">
            <span class="badge ${statusTone} whitespace-nowrap">${esc(statusLabel)}</span>
            ${canAdvance ? `
              <button type="button" class="lbtn pri ${TOUCH_ICON}" data-action="advance-line" data-order="${esc(order.number)}" data-line="${esc(key)}" aria-label="${esc(tr('Mark {item} as {nextStatus}', {item: line.itemName, nextStatus: statusText(KITCHEN_STATUS_ORDER[KITCHEN_STATUS_ORDER.indexOf(status) + 1])}))}">
                ${icon(KITCHEN_STATUS_ORDER.indexOf(status) === 0 ? 'i-flame' : 'i-check', 14)}
              </button>
            ` : ''}
          </div>
        </li>
      `
    }).join('')

    return `
      <article class="${PANEL} ${FOCUS_RING} flex flex-col overflow-hidden" role="listitem" data-order="${esc(order.number)}" tabindex="-1">
        <header class="flex flex-wrap items-center justify-between gap-3 border-b border-line p-3">
          <div class="flex items-center gap-3">
            <h3 class="m-0 text-heading font-semibold text-ink">${esc(tr('Order #{number}', {number: order.number}))}</h3>
            ${statusBadge}
            ${order.status === 'ready' ? '' : `<span class="text-small text-muted" data-waiting data-since="${order.sentAt ?? order.time}">${esc(waitingText(order.sentAt ?? order.time))}</span>`}
          </div>
          ${orderMeta(order)}
        </header>
        <ul class="m-0 list-none p-0 flex-1 overflow-auto" aria-label="${esc(tr('Items for order #{number}', {number: order.number}))}">
          ${lines}
        </ul>
        ${voidsMarkup(order)}
        <footer class="flex flex-wrap items-center justify-between gap-2 border-t border-line p-3">
          <span class="text-small text-muted">${esc(tr(order.lines.length === 1 ? '{count} item' : '{count} items', {count: order.lines.length}))}</span>
          <div class="flex flex-none items-center gap-2">
            ${order.status !== 'ready' ? `
              <button type="button" class="lbtn pri ${TOUCH}" data-action="ready-order" data-order="${esc(order.number)}" aria-label="${esc(tr('Mark order #{number} as ready', {number: order.number}))}">
                ${icon('i-check', 14)}${esc(t('Mark ready'))}
              </button>
            ` : `
              <button type="button" class="lbtn out ${TOUCH}" data-action="reset-order" data-order="${esc(order.number)}" aria-label="${esc(tr('Reset order #{number} to pending', {number: order.number}))}">
                ${icon('i-undo', 14)}${esc(t('Reset'))}
              </button>
            `}
          </div>
        </footer>
      </article>
    `
  }

  function stripMarkup() {
    const soundLabel = t(state.sound ? 'Mute alerts' : 'Enable alerts')
    const soundIcon = state.sound ? 'i-bell' : 'i-bell-off'
    return `
      <div class="phead flex items-start gap-5 px-4 [.d1_&]:[padding:var(--ds-space-150)_0] flex-wrap">
        <div class="l min-w-0 flex-auto basis-xs">
          <nav class="crumbs" aria-label="${esc(t('Breadcrumb'))}">
            <a href="/" data-home-link>${esc(t('Home'))}</a>
            <span class="sep">›</span>
            <span>${esc(t('POS System Management'))}</span>
            <span class="sep">›</span>
            <span aria-current="page">${esc(t('Chef display'))}</span>
          </nav>
          <div class="mt-2"><h1 class="text-page-title font-semibold leading-tight text-ink [body.density-compact_&]:text-title">${esc(t('Chef display'))}</h1></div>
        </div>
        <div class="r flex flex-wrap items-center gap-2 [.d1_.phead_&]:mt-1.5!">
          <button type="button" class="ibtn border border-line ${FOCUS_RING} ${TOUCH} ${TOUCH_ICON}" data-action="sound" aria-pressed="${state.sound}" aria-label="${esc(soundLabel)}">
            ${icon(soundIcon, 14)}
          </button>
          <button type="button" class="ibtn border border-line ${FOCUS_RING} ${TOUCH_ICON}" data-action="fullscreen" aria-label="${esc(t(state.fullscreen ? 'Exit full screen' : 'Full screen'))}">
            ${icon(state.fullscreen ? 'i-collapse' : 'i-expand', 14)}
          </button>
        </div>
      </div>
      ${countTabs({
        label: 'Station',
        current: state.station,
        dataAttr: 'data-kitchen-station',
        tabs: [{id: 'all', label: 'All stations'}, ...POS_STATIONS].map(station => ({
          value: station.id,
          text: t(station.label),
          count: kitchenOrders(station.id).filter(order => !order.cancelled).length,
        })),
      })}
    `
  }

  // The order's one button: Mark ready, Reset once ready, Got it for a cancellation.
  function orderAction(order, extra = '') {
    const number = esc(order.number)
    if (order.cancelled)
      return `<button type="button" class="lbtn pri ${TOUCH} ${extra}" data-action="ack-cancel" data-order="${number}" aria-label="${esc(tr('Got it, order #{number} is cancelled', {number: order.number}))}">${icon('i-check', 14)}${esc(t('Got it'))}</button>`
    if (order.status === 'ready')
      return `<button type="button" class="lbtn out ${TOUCH} ${extra}" data-action="reset-order" data-order="${number}" aria-label="${esc(tr('Reset order #{number} to pending', {number: order.number}))}">${icon('i-undo', 14)}${esc(t('Reset'))}</button>`
    return `<button type="button" class="lbtn pri ${TOUCH} ${extra}" data-action="ready-order" data-order="${number}" aria-label="${esc(tr('Mark order #{number} as ready', {number: order.number}))}">${icon('i-check', 14)}${esc(t('Mark ready'))}</button>`
  }

  // One row of the shared list per order: the cards view shows the full card, the
  // list a row, the board a short card with the same button.
  function orderRow(order) {
    const place = order.table ? tr('Table {table}', {table: order.table}) : order.typeLabel
    const waiting = order.cancelled || order.status === 'ready' ? '' : waitingText(order.sentAt ?? order.time)
    const priority = {canceled: 0, pending: 1, preparing: 2, ready: 3}[order.status]
    return {
      id: String(order.number),
      number: tr('Order #{number}', {number: order.number}),
      typeLabel: order.typeLabel,
      place,
      itemsLabel: tr(order.lines.length === 1 ? '{count} item' : '{count} items', {count: order.lines.length}),
      waiting,
      status: order.status,
      statusLabel: order.statusLabel,
      statusTone: order.statusTone,
      sortOrder: `${priority}${String(order.cancelled ? order.canceled.time : order.time).padStart(16, '0')}`,
      cardHtml: orderCard(order),
      actionHtml: orderAction(order),
      face: {
        title: tr('Order #{number}', {number: order.number}),
        subtitle: `${order.typeLabel} · ${place}`,
        total: order.cancelled ? order.cancelNote : waiting,
        facts: order.lines.map(line => [line.itemName, `${line.qty}×`]),
        plain: true,
        action: `<div class="flex">${orderAction(order, 'flex-1 justify-center')}</div>`,
      },
    }
  }

  // Keyboard handler (minimal for kitchen)
  function onKeydown(event) {
    // Close any open dialogs on Escape (future-proofing)
    if (event.key === 'Escape') {
      // No dialogs currently, but keep for consistency
    }
  }

  function readControls() {
    // Kitchen doesn't have prototype controls like POS
  }

  function bindEvents() {
    // Strip events
    strip.addEventListener('click', e => {
      const tab = e.target.closest('[data-kitchen-station] button')
      if (tab) {
        state.station = tab.dataset.value
        render()
        return strip.querySelector(`[data-kitchen-station] button[data-value="${CSS.escape(state.station)}"]`).focus()
      }
      const action = e.target.closest('[data-action]')
      if (!action) return
      const {action: act} = action.dataset
      if (act === 'sound') {
        state.sound = !state.sound
        render()
      } else if (act === 'fullscreen') {
        state.fullscreen = !state.fullscreen
        saveFullscreen(state.fullscreen)
        applyFullscreen()
        render()
      }
    })

    // Orders events
    canvas.addEventListener('click', e => {
      const action = e.target.closest('[data-action]')
      if (!action) return
      const {action: act} = action.dataset
      if (act === 'advance-line') {
        const orderNumber = Number(action.dataset.order)
        const lineKeyStr = action.dataset.line
        const order = getOrders().find(o => o.number === orderNumber)
        if (order) advanceLineStatus(order, lineKeyStr)
      } else if (act === 'ready-order') {
        const orderNumber = Number(action.dataset.order)
        const order = getOrders().find(o => o.number === orderNumber)
        if (order) toggleOrderReady(order)
      } else if (act === 'reset-order') {
        const orderNumber = Number(action.dataset.order)
        const order = getOrders().find(o => o.number === orderNumber)
        if (order) toggleOrderReady(order)
      } else if (act === 'ack-cancel') {
        const orderNumber = Number(action.dataset.order)
        if (acknowledgeCancel(orderNumber)) announce(tr('Cancellation of order #{number} acknowledged', {number: orderNumber}))
      }
    })
  }

  function render() {
    const held = document.activeElement?.closest('[data-action], article[data-order]')
    const byKeyboard = held?.matches(':focus-visible')
    strip.innerHTML = stripMarkup()
    listInstance.setRows(kitchenOrders().map(orderRow))
    listInstance.activate({root: canvas, footer})
    if (held && !held.isConnected) restoreFocus(held.dataset, byKeyboard)
  }

  // Redrawing removes the focused control. Focus returns to it, else to its
  // order card, else to the chosen station, and never to another action.
  // The page follows only for keyboard users.
  function restoreFocus({action, order, line}, byKeyboard) {
    const same = [...root.querySelectorAll('[data-action]')].find(
      ({dataset}) => dataset.action === action && dataset.order === order && dataset.line === line,
    )
    const target =
      same ||
      canvas.querySelector(`article[data-order="${order}"]`) ||
      strip.querySelector(`[data-kitchen-station] button[aria-pressed="true"]`)
    target.focus({preventScroll: !byKeyboard})
  }

  function mount() {
    if (mounted) return
    // Subscribe to orders changes from POS
    unsubscribeOrders = onOrdersChange(() => {
      if (mounted) render()
    })
    mounted = true
    unsubscribeLocale = locale.subscribe(render)
    waitingTimer = setInterval(tickWaiting, WAITING_TICK_MS)
    render()
  }

  function deactivate() {
    if (!mounted) return
    unsubscribeOrders?.()
    unsubscribeLocale?.()
    listInstance.deactivate()
    keyAbort?.abort()
    keyAbort = null
    clearInterval(waitingTimer)
    waitingTimer = null
    coverShell(false)
    mounted = false
    root.remove()
  }

  function dispose() {
    deactivate()
  }

  bindEvents()

  return {
    id: 'kitchen',
    get roots() {
      return mounted ? [root] : []
    },
    activate() {
      readControls?.()
      state.fullscreen = readFullscreen()
      applyFullscreen()
      const pageContent = document.querySelector('.page-content')
      if (!root.isConnected) pageContent.append(root)
      root.hidden = false
      mount()
      keyAbort = new AbortController()
      document.addEventListener('keydown', onKeydown, {signal: keyAbort.signal})
    },
    deactivate,
    dispose,
  }
}
