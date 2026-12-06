// Shared Orders Store for POS and the Chef display
// Single source of truth for all orders across POS points and kitchen displays.
import {
  POS_POINTS,
  POS_ITEMS,
  POS_RETAIL_ITEMS,
  POS_SEED_ORDERS,
  POS_SEED_RETURNS,
  POS_CUSTOMERS,
  POS_TABLE_PLAN,
  POS_VAT_RATE,
  POS_PRICES_INCLUDE_VAT,
  POS_CURRENT_CASHIER,
} from '../../prototype/fixtures/pos.js'
import {orderTotals, round} from './order-math.js'

const ALL_ITEMS = [...POS_ITEMS, ...POS_RETAIL_ITEMS]

function seededOrder(seed) {
  const business = POS_POINTS.find(point => point.id === seed.pointId).business
  const lines = seed.lines.map(line => {
    const spec = {itemId: line.itemId, color: line.color || '', size: line.size || '', addons: [...(line.addons || [])], note: ''}
    const item = ALL_ITEMS.find(entry => entry.id === line.itemId)
    const sent = business === 'restaurant' && ['dine-in', 'delivery'].includes(seed.type) ? line.qty : 0
    const kitchen = line.kitchenStatus ? {kitchenStatus: line.kitchenStatus} : {}
    return {...spec, discount: null, key: [spec.itemId, spec.color, spec.size, [...spec.addons].sort().join('+'), spec.note.trim()].join('|'), qty: line.qty, unit: unitPrice(item, spec), sent, ...kitchen}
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
    waiter: seed.waiter || POS_CURRENT_CASHIER,
    status: seed.status,
    lines,
    sentAt: lines.some(line => line.sent > 0) ? time : null,
    discount: seed.discount ? {...seed.discount} : {type: 'percent', value: 0},
    sale: null,
    canceled: seed.canceledMinutesAgo ? {time: Date.now() - seed.canceledMinutesAgo * 60000, by: POS_CURRENT_CASHIER, reason: seed.cancelReason || 'other', note: ''} : null,
  }
  if (seed.delivery) {
    const {outMinutesAgo, ...delivery} = seed.delivery
    created.delivery = {driverId: '', stage: '', reason: '', note: '', ...delivery, ...(outMinutesAgo ? {outAt: Date.now() - outMinutesAgo * 60000} : {})}
  }
  // A return keeps the lines it gave back and the refund for each, as pos.js records them.
  if (seed.returnOf) {
    created.returnOf = seed.returnOf
    created.returned = seed.returned.map(line => ({...line}))
    created.returnReason = {...seed.returnReason}
  }
  // The bill is printed for this total: any change to the order makes it stale.
  if (seed.billPrinted) created.billPrintedTotal = orderTotals(lines, {discount: created.discount, vatRate: POS_VAT_RATE, vatIncluded: POS_PRICES_INCLUDE_VAT[business]}).total
  if (seed.payments) {
    const payments = seed.payments.map(payment => ({tendered: payment.amount, change: 0, ...payment}))
    created.sale = {
      order: created,
      totals: orderTotals(lines, {discount: created.discount, vatRate: POS_VAT_RATE, vatIncluded: POS_PRICES_INCLUDE_VAT[business]}),
      payments,
      refunds: [],
      change: round(payments.reduce((sum, payment) => sum + payment.change, 0)),
      offline: false,
      time,
      by: POS_CURRENT_CASHIER,
    }
  }
  return created
}

// Unit price helper (duplicated from pos.js to avoid circular deps)
function unitPrice(item, {size = '', addons = []} = {}) {
  const sizeDelta = item.options?.sizes?.find(option => option.id === size)?.delta || 0
  const addonTotal = addons.reduce(
    (sum, id) => sum + (item.options?.addons?.find(option => option.id === id)?.price || 0),
    0
  )
  return Math.round((item.price + sizeDelta + addonTotal + Number.EPSILON) * 100) / 100
}

// Line key generator
function lineKey(line) {
  return [line.itemId, line.color || '', line.size || '', [...line.addons].sort().join('+'), line.note.trim()].join('|')
}

// Initialize with seed data
let orders = [...POS_SEED_ORDERS, ...POS_SEED_RETURNS].map(seededOrder)
let nextNumber = Math.max(...orders.map(o => o.number)) + 1
const tablePlan = POS_TABLE_PLAN.map(table => ({...table, reservation: table.reservation ? {...table.reservation} : null}))

// Event system for real-time updates
const listeners = new Set()

function notify(type, detail) {
  const event = new CustomEvent('pos:orders-changed', {detail: {type, ...detail}})
  document.dispatchEvent(event)
  listeners.forEach(fn => fn({type, ...detail}))
}

function subscribe(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

// Public API
export function getTablePlan() {
  return tablePlan
}

export function getOrders() {
  return orders
}

export function getOrderByNumber(number) {
  return orders.find(o => o.number === number)
}

export function getOrdersByPoint(pointId) {
  return orders.filter(o => o.pointId === pointId)
}

export function getOpenDineInOrders() {
  return orders.filter(o => {
    const point = POS_POINTS.find(p => p.id === o.pointId)
    return point?.business === 'restaurant' && o.type === 'dine-in' && ['open', 'hold'].includes(o.status)
  })
}

export function createOrder({pointId, type, table = '', guests = '2'}) {
  const point = POS_POINTS.find(p => p.id === pointId)
  // For retail points, customer is null. For restaurant, use first customer from POS_CUSTOMERS (walk-in)
  const customer = point?.business === 'retail' ? null : POS_CUSTOMERS[0]
  const created = {
    pointId,
    number: nextNumber++,
    time: Date.now(),
    type,
    customer,
    table,
    guests,
    waiter: POS_CURRENT_CASHIER,
    status: 'open',
    lines: [],
    discount: {type: 'percent', value: 0},
    sale: null,
    canceled: null,
  }
  
  orders.push(created)
  notify('created', {order: created})
  return created
}

export function updateOrder(number, updates) {
  const order = orders.find(o => o.number === number)
  if (!order) return null
  Object.assign(order, updates)
  notify('updated', {order, updates})
  return order
}

export function setOrderStatus(number, status) {
  const order = orders.find(o => o.number === number)
  if (!order) return null
  order.status = status
  notify('status-changed', {order, status})
  return order
}

export function setLineKitchenStatus(orderNumber, lineKeyStr, kitchenStatus) {
  const order = orders.find(o => o.number === orderNumber)
  if (!order) return false
  const line = order.lines.find(l => lineKey(l) === lineKeyStr)
  if (!line) return false
  line.kitchenStatus = kitchenStatus
  // The Waiter display waits from the moment the item turned ready; an item
  // that is no longer ready is not served yet.
  if (kitchenStatus === 'ready') line.readyAt = Date.now()
  else clearServing(line)
  notify('line-kitchen-status', {order, line, kitchenStatus})
  return true
}

function clearServing(line) {
  delete line.readyAt
  delete line.served
}

// The waiter took a ready item to the table. It leaves the Waiter display; the
// kitchen status stays Ready, so the Chef and Customer displays do not change.
export function serveLine(orderNumber, lineKeyStr) {
  const order = orders.find(o => o.number === orderNumber)
  const line = order?.lines.find(l => lineKey(l) === lineKeyStr)
  if (!line || line.kitchenStatus !== 'ready' || line.served) return false
  line.served = true
  notify('line-served', {order, line})
  return true
}

// Units on the order the kitchen has not been told about yet.
export const unsentUnits = order => order.lines.reduce((sum, line) => sum + Math.max(0, line.qty - (line.sent || 0)), 0)

// Sends only what is new: a line already sent keeps its status, unless it was
// ready, because the added units still need cooking.
export function sendToKitchen(number) {
  const order = orders.find(o => o.number === number)
  const units = order ? unsentUnits(order) : 0
  if (!units) return 0
  order.sentAt ??= Date.now()
  order.lines.forEach(line => {
    if (line.qty <= (line.sent || 0)) return
    line.sent = line.qty
    if (line.kitchenStatus === 'ready') {
      line.kitchenStatus = 'pending'
      clearServing(line)
    }
  })
  notify('sent-to-kitchen', {order, units})
  return units
}

// A sent item the cashier cancelled, kept so the kitchen sees what and why.
export function recordVoid(number, entry) {
  const order = orders.find(o => o.number === number)
  if (!order) return false
  order.voids = [...(order.voids || []), entry]
  notify('line-voided', {order, entry})
  return true
}

export function addLineToOrder(orderNumber, line) {
  const order = orders.find(o => o.number === orderNumber)
  if (!order) return false
  order.lines.push(line)
  notify('line-added', {order, line})
  return true
}

export function removeLineFromOrder(orderNumber, lineKeyStr) {
  const order = orders.find(o => o.number === orderNumber)
  if (!order) return false
  const idx = order.lines.findIndex(l => lineKey(l) === lineKeyStr)
  if (idx === -1) return false
  order.lines.splice(idx, 1)
  notify('line-removed', {order, lineKey: lineKeyStr})
  return true
}

export function completeOrder(number, sale) {
  const order = orders.find(o => o.number === number)
  if (!order) return null
  order.status = order.returnOf ? 'return' : 'paid'
  order.sale = sale
  notify('completed', {order, sale})
  return order
}

export function holdOrder(number) {
  const order = orders.find(o => o.number === number)
  if (!order) return null
  order.status = 'hold'
  notify('held', {order})
  return order
}

export function resumeOrder(number) {
  const order = orders.find(o => o.number === number)
  if (!order) return null
  order.status = 'open'
  notify('resumed', {order})
  return order
}

export function cancelOrder(number, reason, note, by = POS_CURRENT_CASHIER) {
  const order = orders.find(o => o.number === number)
  if (!order) return null
  order.status = 'canceled'
  order.canceled = {time: Date.now(), by, reason, note}
  notify('canceled', {order, reason, note})
  return order
}

export function dropOrder(number) {
  const idx = orders.findIndex(o => o.number === number)
  if (idx === -1) return false
  orders.splice(idx, 1)
  notify('dropped', {number})
  return true
}

// The kitchen has seen that an order was cancelled, so its notice goes away.
export function acknowledgeCancel(number) {
  const order = orders.find(o => o.number === number)
  if (!order || order.status !== 'canceled') return false
  order.kitchenAck = true
  notify('cancel-acknowledged', {order})
  return true
}

export function getNextNumber() {
  return nextNumber
}

// Orders a shift cannot close with: held or in progress, with items.
export function getPendingOrders(pointId) {
  return orders.filter(o => o.pointId === pointId && ['open', 'hold'].includes(o.status) && o.lines.length && !o.returnOf)
}

// Hands orders to the next shift at the same point, keeping who and when.
export function transferOrders(numbers, {by, time = Date.now()}) {
  for (const order of orders.filter(o => numbers.includes(o.number))) {
    order.transfers = [...(order.transfers || []), {by, time, received: false}]
    notify('transferred', {order})
  }
}

// The orders waiting for the shift that now opens at a point.
export function receiveTransfers(pointId) {
  const waiting = getPendingOrders(pointId).filter(o => o.transfers?.at(-1)?.received === false)
  waiting.forEach(o => (o.transfers.at(-1).received = true))
  return waiting
}

export function setNextNumber(num) {
  nextNumber = num
}

// Subscribe to order changes (for the Chef display)
export function onOrdersChange(fn) {
  return subscribe(fn)
}

// Delivery. The kitchen decides Preparing and Ready from the items; the rest of
// the way is kept on `order.delivery`: the driver and the stage once the order
// is Out for delivery, Delivered, or Not delivered (with a reason).
const LEFT_THE_KITCHEN = ['out', 'delivered', 'failed']

export const leftKitchen = order => LEFT_THE_KITCHEN.includes(order.delivery?.stage)

export function deliveryStage(order) {
  if (order.delivery?.stage) return order.delivery.stage
  const sent = order.lines.filter(line => line.sent > 0)
  return sent.length && sent.every(line => line.kitchenStatus === 'ready') ? 'ready' : 'preparing'
}

// Delivery orders of the restaurant points whose items went to the kitchen.
export function getDeliveryOrders() {
  return orders.filter(order => order.type === 'delivery' && order.status !== 'canceled' && order.lines.some(line => line.sent > 0))
}

const deliveryOf = order => (order.delivery ??= {driverId: '', stage: '', reason: '', note: ''})

export function assignDriver(number, driverId) {
  const order = orders.find(o => o.number === number)
  if (!order || LEFT_THE_KITCHEN.includes(deliveryStage(order))) return false
  deliveryOf(order).driverId = driverId
  notify('driver-assigned', {order})
  return true
}

// Only a ready order with a driver goes out.
export function sendOut(number, time = Date.now()) {
  const order = orders.find(o => o.number === number)
  if (!order || deliveryStage(order) !== 'ready' || !order.delivery?.driverId) return false
  Object.assign(order.delivery, {stage: 'out', outAt: time})
  notify('delivery-out', {order})
  return true
}

export function markDelivered(number) {
  const order = orders.find(o => o.number === number)
  if (!order || deliveryStage(order) !== 'out') return false
  order.delivery.stage = 'delivered'
  notify('delivery-delivered', {order})
  return true
}

export function markNotDelivered(number, reason, note = '') {
  const order = orders.find(o => o.number === number)
  if (!order || deliveryStage(order) !== 'out') return false
  Object.assign(order.delivery, {stage: 'failed', reason, note})
  notify('delivery-failed', {order, reason})
  return true
}

// A Not delivered order goes back to Ready, to be given to a driver again.
export function sendAgain(number) {
  const order = orders.find(o => o.number === number)
  if (!order || deliveryStage(order) !== 'failed') return false
  Object.assign(order.delivery, {stage: '', driverId: '', reason: '', note: '', outAt: null})
  notify('delivery-again', {order})
  return true
}

// Also expose lineKey for external use
export {lineKey}
