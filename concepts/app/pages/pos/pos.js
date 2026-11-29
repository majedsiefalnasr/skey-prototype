// Point of Sale for a restaurant or a store. One top strip (cashier, shift, held
// orders, connection, touch mode, full screen) sits over the POS points
// (the shared data-list, cards by default). Inside a point, a section row
// moves between its tables (floor plan or grid), its order menu and its
// orders (the shared data-list). Payment ends on the paid bill.
// A retail point sells products in colours and sizes with stock counts,
// reads barcodes in the item search and has no tables.
// A paid retail order can be returned for 14 days: Return items on its bill
// opens a dialog of what comes back, then an order where the returned
// items are negative lines and new items can be added (an exchange). It
// ends on a payment for the difference or a refund to the methods the
// order was paid with, and is listed as its own record.
// Touch mode is a device setting: it only exists on a touch-capable
// device and makes every control at least 44px. Keyboard use is always
// on: F2 finds an item, Enter adds it, F12 pays.
// The page never adds a scrollport of its own: `.page-content` scrolls,
// the category column sticks to the top and the order total and Pay
// stick to the bottom.
import {
  POS_BRANCHES,
  POS_CANCEL_REASONS,
  POS_CATEGORIES,
  POS_CURRENT_CASHIER,
  POS_CUSTOMERS,
  POS_FLOORS,
  POS_ITEMS,
  POS_ORDER_TYPES,
  POS_ORDER_STATUSES,
  POS_POINT_STATUSES,
  POS_POINTS,
  POS_PRICES_INCLUDE_VAT,
  POS_RETAIL_CATEGORIES,
  POS_RETAIL_ITEMS,
  POS_RETURN_DAYS,
  POS_RETURN_REASONS,
  POS_RETURN_STATES,
  POS_SEED_ORDERS,
  POS_TABLE_PLAN,
  POS_UNKNOWN_BARCODE,
  POS_VAT_RATE,
  posVariants,
} from '../../prototype/fixtures/pos.js'
import {
  ERROR_CLASS,
  FIELD_CLASS,
  SECTION_TITLE_CLASS,
  emptyState,
  escapeHtml,
  field,
  icon,
  searchBox,
  sectionMessage,
  segmented,
  selectInput,
  setFieldError,
  switchInput,
  textarea,
  textInput,
} from '../../components/collab/fields.js'
import {createConfirm} from '../../components/collab/panel.js'
import {belowQuery} from '../../core/breakpoints.js'
import {intlLocale} from '../../core/locale.js'
import {
  discountAmount,
  exchangeTotals,
  lineShares,
  lineTotal,
  orderTotals,
  paidAmount,
  refundAmount,
  refundSplit,
  remainingAmount,
  round,
  takePayment,
  unitPrice,
} from './order-math.js'
import {tablesMarkup} from './tables.js'

const ALL_ITEMS = [...POS_ITEMS, ...POS_RETAIL_ITEMS]
const lineKey = spec => [spec.itemId, spec.color || '', spec.size, [...spec.addons].sort().join('+'), spec.note.trim()].join('|')
const variantKey = (itemId, color = '', size = '') => `${itemId}|${color}|${size}`
const LOW_STOCK = 3

// A sample order; a paid one comes with its sale (totals and payments).
function seededOrder(seed) {
  const business = POS_POINTS.find(point => point.id === seed.pointId).business
  const lines = seed.lines.map(line => {
    const spec = {itemId: line.itemId, color: line.color || '', size: line.size || '', addons: [...(line.addons || [])], note: ''}
    const item = ALL_ITEMS.find(entry => entry.id === line.itemId)
    return {...spec, discount: null, key: lineKey(spec), qty: line.qty, unit: unitPrice(item, spec)}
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
    canceled: seed.canceledMinutesAgo ? {time: Date.now() - seed.canceledMinutesAgo * 60000, by: POS_CURRENT_CASHIER, reason: seed.cancelReason || 'other', note: ''} : null,
  }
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

const METHODS = [
  {id: 'cash', label: 'Cash', icon: 'i-cash'},
  {id: 'card', label: 'Card', icon: 'i-card'},
  {id: 'wallet', label: 'E-wallet', icon: 'i-wallet'},
]
const KEYPAD = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'back']
const QUICK_CASH = ['full', '50', '100', '200', '500']
const ORDER_TYPE_ICON = {'dine-in': 'i-bowl', takeaway: 'i-archive', delivery: 'i-location', 'in-store': 'i-home'}
const GUESTS = Array.from({length: 12}, (_, index) => String(index + 1))

const TOUCH = '[.pos-touch_&]:min-h-11'
const TOUCH_ICON = '[.pos-touch_&]:min-h-11 [.pos-touch_&]:min-w-11'
const PANEL = 'rounded-lg border border-line bg-surface'
const FOCUS_RING =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)]'
const PICK_CLASS = `flex items-center gap-2 rounded-lg border border-line bg-surface text-start text-body font-medium text-ink hover:bg-[var(--line-2)] aria-pressed:border-[var(--accent-line)] aria-pressed:bg-[var(--accent-soft)] aria-pressed:text-accent disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS_RING}`
const BACK_ICON = '<svg width="14" height="14" aria-hidden="true" class="rtl:-scale-x-100"><use href="#i-prev"/></svg>'
const ROOT_CLASS =
  'pos-view flex min-h-0 flex-1 flex-col gap-3 pt-4 pb-4 [&.pos-fullscreen]:fixed [&.pos-fullscreen]:inset-0 [&.pos-fullscreen]:z-[110] [&.pos-fullscreen]:overflow-auto [&.pos-fullscreen]:bg-[var(--bg)] [&.pos-fullscreen]:p-3'

export function createPos({t, locale, formatCurrency, formatDate = value => value, toast: showToast, trapFocus, releaseFocus, listInstance, ordersListInstance}) {
  const confirm = createConfirm()
  const root = document.createElement('div')
  root.className = ROOT_CLASS
  // A message never covers the screen's main action (the sticky Pay bar on
  // a narrow screen, Take or Refund, New order): the flag group lifts above
  // whichever of them is shown when the flag is placed.
  const mainAction = () => [...root.querySelectorAll('[data-pos-paybar], #pos-pay-take, #pos-new-order')].find(node => node.offsetWidth)
  const toast = options => showToast({avoid: mainAction, ...options})
  root.innerHTML = `
    <p class="sr-only" aria-live="polite" data-pos-live></p>
    <header class="md:sticky md:top-0 md:z-[5] md:bg-[var(--bg)]" data-pos-strip></header>
    <nav class="overflow-x-auto" data-pos-sections hidden></nav>
    <section class="flex flex-col gap-3" data-pos-points>
      <div class="grid gap-4" data-pos-points-head></div>
      <div class="canvas" id="pos-list-canvas"></div>
      <div class="fnav fnav-list" id="pos-list-fnav"></div>
    </section>
    <section class="flex flex-col gap-3" data-pos-orders hidden>
      <div class="flex flex-wrap items-center justify-between gap-3" data-pos-orders-head></div>
      <div class="canvas" id="pos-orders-canvas"></div>
      <div class="fnav fnav-list" id="pos-orders-fnav"></div>
    </section>
    <div class="flex min-h-0 flex-1 flex-col" data-pos-work hidden></div>
    <div data-pos-dialog></div>`
  const strip = root.querySelector('[data-pos-strip]')
  const sectionsNav = root.querySelector('[data-pos-sections]')
  const pointsRegion = root.querySelector('[data-pos-points]')
  const pointsHead = root.querySelector('[data-pos-points-head]')
  const canvas = root.querySelector('#pos-list-canvas')
  const listFooter = root.querySelector('#pos-list-fnav')
  const ordersRegion = root.querySelector('[data-pos-orders]')
  const ordersHead = root.querySelector('[data-pos-orders-head]')
  const ordersCanvas = root.querySelector('#pos-orders-canvas')
  const ordersFooter = root.querySelector('#pos-orders-fnav')
  const work = root.querySelector('[data-pos-work]')
  const dialogHost = root.querySelector('[data-pos-dialog]')
  const live = root.querySelector('[data-pos-live]')

  const points = POS_POINTS.map(point => ({...point}))
  const orders = POS_SEED_ORDERS.map(seededOrder)
  const tablePlan = POS_TABLE_PLAN.map(table => ({...table, reservation: table.reservation ? {...table.reservation} : null}))
  const onHand = new Map(POS_RETAIL_ITEMS.flatMap(item => posVariants(item).map(variant => [variantKey(item.id, variant.color, variant.size), variant.stock])))
  const barcodes = new Map(POS_RETAIL_ITEMS.flatMap(item => posVariants(item).map(variant => [variant.barcode, {itemId: item.id, color: variant.color, size: variant.size}])))
  let scanIndex = 0
  let receiptIndex = 0
  let nextNumber = 1044
  const state = {
    screen: 'points',
    branch: 'all',
    pointId: null,
    orderNumber: null,
    floor: 'first',
    tablesView: null,
    category: 'all',
    query: '',
    touchDevice: true,
    touchMode: true,
    offline: false,
    cardDecline: false,
    fullscreen: false,
    tableError: false,
    scanError: '',
    payment: null,
    sale: null,
    dialog: null,
    moving: null,
  }
  let mounted = false
  let unsubscribeLocale = null
  let keyAbort = null
  const stripSize = new ResizeObserver(() => root.style.setProperty('--pos-strip-h', `${strip.offsetHeight}px`))
  const narrow = window.matchMedia(belowQuery('sm'))

  const esc = value => escapeHtml(String(value ?? ''))
  const tr = (key, values = {}) =>
    Object.entries(values).reduce((text, [name, value]) => text.replaceAll(`{${name}}`, String(value)), t(key))
  const money = value => formatCurrency(value)
  // Intl writes the sign with a direction mark, so it stays beside the
  // digits in Arabic; the minus sign itself is the typographic one.
  const minus = value => money(-value).replace('-', '−')
  const signed = value => (value < 0 ? minus(-value) : money(value))
  const touchActive = () => state.touchDevice && state.touchMode
  const itemById = id => ALL_ITEMS.find(item => item.id === id)
  const pointById = id => points.find(point => point.id === id)
  const currentPoint = () => pointById(state.pointId) || points.find(point => point.status === 'mine')
  const retail = () => currentPoint()?.business === 'retail'
  const catalog = () => (retail() ? POS_RETAIL_ITEMS : POS_ITEMS)
  const categories = () => (retail() ? POS_RETAIL_CATEGORIES : POS_CATEGORIES)
  const vatIncludedFor = current => POS_PRICES_INCLUDE_VAT[pointById(current.pointId)?.business || 'restaurant']
  const order = () => orders.find(entry => entry.number === state.orderNumber)
  // An exchange's total is its new items less the refund for what came back.
  const totalsOf = current => {
    const totals = orderTotals(current.lines, {discount: current.discount, vatRate: POS_VAT_RATE, vatIncluded: vatIncludedFor(current)})
    if (!current.returned?.length) return totals
    return exchangeTotals(totals, current.returned.reduce((sum, line) => sum + line.refund, 0), POS_VAT_RATE)
  }
  const pointOrders = () => orders.filter(entry => entry.pointId === state.pointId)
  const pointHeld = () => pointOrders().filter(entry => entry.status === 'hold')
  const hasTables = point => point.orderTypes.includes('dine-in')
  const tableOrder = id =>
    orders.find(entry => entry.type === 'dine-in' && entry.table === id && (entry.status === 'open' || entry.status === 'hold'))
  const tablesView = () => state.tablesView ?? (narrow.matches ? 'grid' : 'plan')
  const searchFocus = () => (touchActive() ? null : 'pos-item-search')
  const clock = time =>
    new Date(time).toLocaleTimeString(intlLocale(locale.getLocale?.()), {hour: '2-digit', minute: '2-digit'})
  const vatLabel = included => tr(included ? 'VAT {rate} included' : 'VAT {rate}', {rate: `${Math.round(POS_VAT_RATE * 100)}%`})
  // Stock is only counted for retail products. What is left to sell is
  // what is on hand less what this order already holds, so a line being
  // edited (exceptKey) does not count against itself.
  const tracked = item => item.stock !== undefined
  function available(itemId, color = '', size = '', exceptKey = null) {
    const item = itemById(itemId)
    if (!tracked(item)) return Infinity
    const current = order()
    const held = (current?.status === 'open' ? current.lines : [])
      .filter(line => line.key !== exceptKey && line.itemId === itemId && (line.color || '') === color && line.size === size)
      .reduce((sum, line) => sum + line.qty, 0)
    return Math.max(0, (onHand.get(variantKey(itemId, color, size)) || 0) - held)
  }
  const availableOf = item => posVariants(item).reduce((sum, variant) => sum + available(item.id, variant.color, variant.size), 0)
  const colorOf = (item, id) => item.options?.colors?.find(color => color.id === id)
  const announce = message => {
    live.textContent = ''
    requestAnimationFrame(() => (live.textContent = message))
  }

  /* ---------- returns ---------- */

  // Completed returns of a paid order, and how many of a line came back.
  const orderByNumber = number => orders.find(entry => entry.number === number)
  const returnsOf = original => orders.filter(entry => entry.returnOf === original.number && entry.status === 'return')
  const returnedQty = (original, key) =>
    returnsOf(original).reduce((sum, entry) => sum + entry.returned.filter(line => line.key === key).reduce((count, line) => count + line.qty, 0), 0)
  const returnableQty = (original, line) => line.qty - returnedQty(original, line.key)
  const returnState = entry =>
    entry.status !== 'paid' || !returnsOf(entry).length ? '' : entry.lines.every(line => returnableQty(entry, line) <= 0) ? 'full' : 'partly'
  const returnTitle = entry => tr(entry.lines.length ? 'Exchange #{number}' : 'Return #{number}', {number: entry.number})
  const startOfDay = time => new Date(time).setHours(0, 0, 0, 0)
  const daysSincePaid = entry => Math.round((startOfDay(Date.now()) - startOfDay(entry.sale?.time ?? entry.time)) / 86400000)
  const paidAgo = days => (days === 0 ? t('Paid today') : days === 1 ? t('Paid yesterday') : tr('Paid {count} days ago', {count: days}))

  // Why a paid order cannot be returned, or '' when it can.
  function returnBlocked(entry) {
    if (returnState(entry) === 'full') return t('Every item of this order was returned.')
    if (daysSincePaid(entry) > POS_RETURN_DAYS) return tr('Returns are accepted for {count} days after payment.', {count: POS_RETURN_DAYS})
    return ''
  }

  // Where the refund of a return goes: the original order's methods, less
  // what earlier returns of that order already refunded to each.
  function refundPlan(current) {
    const original = orderByNumber(current.returnOf)
    const refunded = returnsOf(original).flatMap(entry => entry.sale.refunds || [])
    return refundSplit(Math.max(0, -totalsOf(current).total), original.sale.payments, refunded)
  }

  function openReturnDialog(number) {
    const original = orderByNumber(number)
    if (!original || returnBlocked(original)) return
    const current = order()
    const editing = current?.returnOf === number && current.status === 'open' ? current : null
    const returned = editing?.returned || []
    state.dialog = {
      kind: 'return',
      number,
      qty: Object.fromEntries(returned.map(line => [line.key, line.qty])),
      damaged: Object.fromEntries(returned.map(line => [line.key, !line.restock])),
      reason: editing?.returnReason.reason || '',
      note: editing?.returnReason.note || '',
    }
    renderDialog()
  }

  const returnReady = () => {
    const dialog = state.dialog
    return Object.values(dialog.qty).some(qty => qty > 0) && Boolean(dialog.reason) && (dialog.reason !== 'other' || Boolean(dialog.note.trim()))
  }

  // The return becomes an order of its own, on the order screen, where new
  // items can be added for an exchange. Each returned line keeps its refund,
  // worked out from what the customer paid for it.
  function confirmReturn() {
    if (!returnReady()) return
    const dialog = state.dialog
    const original = orderByNumber(dialog.number)
    const shares = lineShares(original.lines, original.sale.totals)
    const returned = original.lines.flatMap((line, index) => {
      const qty = dialog.qty[line.key] || 0
      if (!qty) return []
      const refund = refundAmount(shares[index], line.qty, returnedQty(original, line.key), qty)
      return [{key: line.key, itemId: line.itemId, color: line.color, size: line.size, addons: [...line.addons], qty, refund, restock: !dialog.damaged[line.key]}]
    })
    let current = order()
    if (!(current?.returnOf === original.number && current.status === 'open')) {
      dropEmptyOrder()
      startOrder(original.type)
      current = order()
      current.customer = original.customer
      current.returnOf = original.number
    }
    current.returned = returned
    current.returnReason = {reason: dialog.reason, note: dialog.note.trim()}
    closeDialog()
    state.screen = 'order'
    render({focus: 'pay'})
  }

  // Nothing moved yet, so a return in progress is simply dropped.
  function cancelReturn() {
    const current = order()
    orders.splice(orders.indexOf(current), 1)
    const original = orderByNumber(current.returnOf)
    Object.assign(state, {orderNumber: original.number, sale: original.sale, payment: null, screen: 'done'})
    toast({tone: 'info', title: 'Return cancelled'})
    render({focus: 'return-start'})
  }

  /* ---------- order state ---------- */

  function startOrder(type, table = '') {
    const created = {
      pointId: state.pointId,
      number: nextNumber++,
      time: Date.now(),
      type,
      customer: POS_CUSTOMERS[0],
      table,
      guests: '2',
      status: 'open',
      lines: [],
      discount: {type: 'percent', value: 0},
      sale: null,
      canceled: null,
    }
    orders.push(created)
    Object.assign(state, {orderNumber: created.number, screen: 'order', payment: null, sale: null, tableError: false, scanError: '', category: 'all', query: ''})
  }

  // An order nobody added an item to is not kept when the cashier leaves it.
  // If it seated a booking, the booking goes back on its table. A return
  // the cashier leaves before it is complete is not kept either.
  function dropEmptyOrder() {
    const current = order()
    if (current && current.status === 'open' && (!current.lines.length || current.returnOf)) {
      orders.splice(orders.indexOf(current), 1)
      if (current.booking && !current.lines.length) tablePlan.find(table => table.id === current.booking.table).reservation = current.booking.reservation
    }
    if (!order()) state.orderNumber = null
  }

  // Where a new order starts: the tables of a dine-in point, or straight
  // to the menu for a takeaway or delivery point.
  function goStart() {
    dropEmptyOrder()
    state.moving = null
    state.orderNumber = null
    state.payment = null
    state.sale = null
    const point = currentPoint()
    if (hasTables(point)) state.screen = 'tables'
    else startOrder(point.orderTypes[0])
  }

  function addLine(spec, qty = 1) {
    const current = order()
    const item = itemById(spec.itemId)
    const key = lineKey(spec)
    const existing = current.lines.find(line => line.key === key)
    if (existing) {
      existing.qty += qty
      if (spec.discount) existing.discount = {...spec.discount}
    } else
      current.lines.push({
        ...spec,
        color: spec.color || '',
        addons: [...spec.addons],
        note: spec.note.trim(),
        discount: spec.discount ? {...spec.discount} : null,
        key,
        qty,
        unit: unitPrice(item, spec),
      })
    announce(tr('{item} added', {item: t(item.name)}))
  }

  function chooseItem(id) {
    const item = itemById(id)
    if (!item || item.soldOut || (tracked(item) && !availableOf(item))) return
    if (item.options) openItemDialog({itemId: id})
    else {
      addLine({itemId: id, color: '', size: '', addons: [], note: ''})
      renderWork()
    }
  }

  // A scanned barcode adds its exact colour and size at once, without the
  // options dialog. The search clears so the next scan starts fresh. A code
  // that cannot be added says why under the search, where the cashier looks,
  // instead of an error flag that stays over Pay until it is closed.
  function scanBarcode(code) {
    const match = barcodes.get(code)
    state.query = ''
    state.scanError = ''
    if (!match) {
      state.scanError = tr('No product has the code {code}.', {code})
      return renderWork({focus: searchFocus()})
    }
    const item = itemById(match.itemId)
    const name = [t(item.name), t(colorOf(item, match.color)?.label || ''), match.size].filter(Boolean).join(' · ')
    if (!available(match.itemId, match.color, match.size)) {
      state.scanError = tr('{item} is out of stock.', {item: name})
      return renderWork({focus: searchFocus()})
    }
    addLine({itemId: match.itemId, color: match.color, size: match.size, addons: [], note: ''})
    renderWork({focus: searchFocus()})
  }

  // The prototype's scanner: in-stock barcodes in turn, or an unknown code.
  function simulateScan(unknown) {
    if (state.screen !== 'order' || !retail() || state.dialog) {
      toast({tone: 'info', title: 'Open a retail point’s order screen to scan'})
      return
    }
    if (unknown) return scanBarcode(POS_UNKNOWN_BARCODE)
    const codes = [...barcodes].filter(([, match]) => available(match.itemId, match.color, match.size)).map(([code]) => code)
    if (!codes.length) return scanBarcode(POS_UNKNOWN_BARCODE)
    scanBarcode(codes[scanIndex++ % codes.length])
  }

  // A receipt's barcode is its order number, so scanning it into the Orders
  // search is Enter on that number. The prototype scans the paid orders that
  // can still be returned, in turn.
  function simulateReceiptScan() {
    const receipts =
      retail() && state.screen === 'orders'
        ? pointOrders()
            .filter(entry => entry.status === 'paid' && !returnBlocked(entry))
            .sort((first, second) => second.time - first.time)
        : []
    if (!receipts.length) {
      toast({tone: 'info', title: 'Open a retail point’s orders to scan a receipt'})
      return
    }
    openOrderFromList(receipts[receiptIndex++ % receipts.length].number)
  }

  function removeLine(key) {
    const current = order()
    const index = current.lines.findIndex(line => line.key === key)
    if (index === -1) return
    const [line] = current.lines.splice(index, 1)
    renderWork(touchActive() ? {} : {focus: 'pos-item-search'})
    toast({
      tone: 'info',
      title: 'Item removed',
      body: t(itemById(line.itemId).name),
      action: 'Undo',
      onAction: () => {
        if (order() !== current || current.lines.some(entry => entry.key === line.key)) return
        current.lines.splice(Math.min(index, current.lines.length), 0, line)
        renderWork()
      },
    })
  }

  function changeQuantity(key, delta) {
    const line = order().lines.find(entry => entry.key === key)
    if (!line) return
    if (line.qty + delta <= 0) return removeLine(key)
    if (delta > 0 && available(line.itemId, line.color, line.size) < delta) return
    line.qty += delta
    renderWork()
  }

  function openPoint(id) {
    const point = pointById(id)
    if (!point) return
    if (point.status === 'in-use' || point.status === 'closed') {
      toast({tone: 'info', title: 'This POS point cannot be opened', body: pointRow(point).reason})
      return
    }
    if (point.status === 'available') {
      point.status = 'mine'
      point.cashier = POS_CURRENT_CASHIER
      point.shiftStart = new Date().toTimeString().slice(0, 5)
      toast({tone: 'ok', title: 'Shift started', body: t(point.name)})
    }
    state.pointId = id
    state.orderNumber = null
    goStart()
    render({focus: state.screen === 'order' ? searchFocus() : null})
  }

  function openMenu() {
    const current = order()
    if (current && (current.status === 'open' || current.status === 'hold')) {
      current.status = 'open'
      Object.assign(state, {screen: 'order', payment: null, sale: null})
    } else startOrder(currentPoint().orderTypes[0])
    render({focus: searchFocus()})
  }

  // A table with an order opens that order. A reserved table shows its
  // booking first. A free table starts an order, or seats the current
  // dine-in order that has no table yet.
  function chooseTable(id) {
    if (state.moving) return moveOrderTo(id)
    const table = tablePlan.find(entry => entry.id === id)
    const existing = tableOrder(id)
    if (existing && existing.pointId !== state.pointId) {
      toast({tone: 'info', title: 'This table is open at another POS point', body: id})
      return
    }
    if (existing) {
      dropEmptyOrder()
      existing.status = 'open'
      Object.assign(state, {orderNumber: existing.number, screen: 'order', tableError: false, scanError: ''})
      return render({focus: searchFocus()})
    }
    if (table.reservation) return openReservation(id)
    seatAt(id)
  }

  function seatAt(id, {customer, guests} = {}) {
    let seated = order()
    if (seated && seated.status === 'open' && seated.type === 'dine-in' && !seated.table && seated.lines.length) {
      seated.table = id
      Object.assign(state, {screen: 'order', tableError: false, scanError: ''})
    } else {
      dropEmptyOrder()
      startOrder('dine-in', id)
      seated = order()
    }
    if (customer) Object.assign(seated, {customer, guests})
    render({focus: searchFocus()})
    return seated
  }

  function openOrderFromList(id) {
    const found = orders.find(entry => String(entry.number) === String(id))
    if (!found) return
    dropEmptyOrder()
    state.orderNumber = found.number
    state.payment = null
    if (found.status === 'paid' || found.status === 'canceled' || found.status === 'return') {
      state.sale = found.sale
      state.screen = 'done'
    } else {
      found.status = 'open'
      state.sale = null
      state.screen = 'order'
    }
    render({focus: state.screen === 'order' ? searchFocus() : null})
  }

  function holdOrder() {
    const current = order()
    if (!current.lines.length) return
    current.status = 'hold'
    toast({tone: 'ok', title: 'Order held', body: tr('Order #{number}', {number: current.number})})
    goStart()
    render()
  }

  function resumeOrder(number) {
    const resumed = orders.find(entry => entry.number === number && entry.status === 'hold')
    if (!resumed) return
    const current = order()
    if (current?.status === 'open' && current.lines.length && !current.returnOf) current.status = 'hold'
    dropEmptyOrder()
    resumed.status = 'open'
    state.orderNumber = resumed.number
    closeDialog()
    Object.assign(state, {screen: 'order', payment: null, sale: null, tableError: false, scanError: ''})
    render()
  }

  // Cancelling asks for a reason, as Square does: the order stays listed
  // as cancelled with who, when and why, for cash control.
  function cancelOrder() {
    const current = order()
    if (!current.lines.length) return
    state.dialog = {kind: 'cancel', reason: '', note: ''}
    renderDialog()
  }

  function confirmCancel() {
    const {reason, note} = state.dialog
    if (!cancelReady()) return
    const current = order()
    current.status = 'canceled'
    current.canceled = {time: Date.now(), by: currentPoint().cashier || POS_CURRENT_CASHIER, reason, note: note.trim()}
    closeDialog()
    toast({tone: 'ok', title: 'Order cancelled'})
    goStart()
    render()
  }

  const cancelReady = () => Boolean(state.dialog?.reason) && (state.dialog.reason !== 'other' || Boolean(state.dialog.note.trim()))

  // Moving an order reuses the tables screen: only free tables can be
  // chosen, a reserved one asks first, and the cashier lands back on the
  // order.
  function startMove() {
    const current = order()
    if (!current?.table) return
    state.moving = current.number
    state.floor = tablePlan.find(table => table.id === current.table)?.floor || state.floor
    state.screen = 'tables'
    render({focus: 'move-cancel'})
  }

  function cancelMove() {
    state.moving = null
    state.screen = 'order'
    render({focus: 'move-table'})
  }

  async function moveOrderTo(id) {
    const moving = orders.find(entry => entry.number === state.moving)
    const table = tablePlan.find(entry => entry.id === id)
    if (!moving || !table || tableOrder(id)) return
    if (table.reservation) {
      const ok = await confirm({
        title: 'Table reserved',
        body: tr('{table} is reserved at {time}. Move the order here anyway?', {table: id, time: table.reservation.time}),
        confirmLabel: 'Move here',
      })
      if (!ok) return
    }
    const from = moving.table
    moving.table = id
    Object.assign(state, {moving: null, orderNumber: moving.number, screen: 'order', tableError: false, scanError: ''})
    toast({tone: 'ok', title: tr('Order #{number} moved from {from} to {to}', {number: moving.number, from, to: id})})
    render({focus: 'move-table'})
  }

  /* ---------- reservations ---------- */

  // One booking per table for the day. A new one goes on a table with no
  // order and no booking, chosen in the dialog, so tapping a free table
  // still starts an order at once.
  const reservableTables = () => tablePlan.filter(table => !table.reservation && !tableOrder(table.id))
  const bookingLine = (id, booking) => tr('{table} at {time} for {name}', {table: id, time: booking.time, name: booking.name})

  function nextHalfHour() {
    const date = new Date(Math.ceil(Date.now() / 1800000) * 1800000)
    return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
  }

  function openNewReservation() {
    state.dialog = {kind: 'reserve'}
    renderDialog()
  }

  function saveReservation() {
    const value = id => dialogHost.querySelector(`#${id}`)?.value.trim() || ''
    const tableId = value('pos-res-table')
    const booking = {name: value('pos-res-name'), time: value('pos-res-time'), guests: value('pos-res-guests'), phone: value('pos-res-phone'), note: value('pos-res-note')}
    const checks = [
      ['pos-res-table', tableId ? '' : 'Choose a table.'],
      ['pos-res-time', booking.time ? '' : 'Enter the time.'],
      ['pos-res-name', booking.name ? '' : 'Enter the name of the booking.'],
    ]
    checks.forEach(([id, message]) => setFieldError(dialogHost, id, message))
    const invalid = checks.find(([, message]) => message)
    if (invalid) return dialogHost.querySelector(`#${invalid[0]}`)?.focus()
    const table = tablePlan.find(entry => entry.id === tableId)
    table.reservation = booking
    state.floor = table.floor
    closeDialog()
    toast({tone: 'ok', title: 'Table reserved', body: bookingLine(tableId, booking)})
    renderWork({focus: `table-${tableId}`})
  }

  function openReservation(id) {
    state.dialog = {kind: 'reservation', table: id, confirmCancel: false}
    renderDialog()
  }

  // "Guests arrived" seats the booking's guests and ends the booking;
  // "Seat other guests" keeps it for later.
  function seatReservation(arrived) {
    const table = tablePlan.find(entry => entry.id === state.dialog.table)
    const booking = table.reservation
    closeDialog()
    if (arrived) table.reservation = null
    const seated = seatAt(table.id, arrived ? {customer: booking.name, guests: booking.guests} : {})
    if (arrived && !seated.lines.length) seated.booking = {table: table.id, reservation: booking}
  }

  function cancelReservation() {
    const table = tablePlan.find(entry => entry.id === state.dialog.table)
    const line = bookingLine(table.id, table.reservation)
    table.reservation = null
    closeDialog()
    toast({tone: 'ok', title: 'Reservation cancelled', body: line})
    renderWork({focus: `table-${table.id}`})
  }

  function goToPayment() {
    const current = order()
    if (state.screen !== 'order' || !(current?.lines.length || current?.returned?.length)) return
    if (current.type === 'dine-in' && !current.table) {
      state.tableError = true
      renderWork({focus: 'pos-table'})
      return
    }
    state.payment = {method: 'cash', entry: '', payments: [], error: ''}
    state.screen = 'payment'
    render({focus: 'pos-pay-take'})
  }

  /* ---------- payment ---------- */

  const paymentRemaining = () => remainingAmount(totalsOf(order()).total, state.payment.payments)
  // A return or an even exchange is settled by a refund, not a payment.
  const refunding = () => Boolean(order()?.returnOf) && totalsOf(order()).total <= 0
  const refundBlocked = plan => state.offline && plan.some(entry => entry.method !== 'cash')

  function completeRefund() {
    const plan = refundPlan(order())
    if (refundBlocked(plan)) return
    finishSale(plan)
  }

  function selectMethod(method) {
    if (method !== 'cash' && state.offline) return
    state.payment.method = method
    state.payment.error = ''
    state.payment.entry = method === 'cash' ? '' : String(paymentRemaining())
    renderWork({focus: `pos-method-${method}`})
  }

  function pressKey(key) {
    const payment = state.payment
    payment.error = ''
    if (key === 'back') payment.entry = payment.entry.slice(0, -1)
    else if (key === '.') {
      if (!payment.entry.includes('.')) payment.entry = `${payment.entry || '0'}.`
    } else if (payment.entry.length < 9 && !/\.\d{2}$/.test(payment.entry)) {
      payment.entry = payment.entry === '0' ? key : payment.entry + key
    }
  }

  function quickAmount(value) {
    state.payment.error = ''
    state.payment.entry = value === 'full' ? String(paymentRemaining()) : value
  }

  function takePaymentNow() {
    const payment = state.payment
    const result = takePayment(paymentRemaining(), payment.method, Number(payment.entry))
    if (!result.ok) {
      payment.error = {
        empty: t('Enter an amount first.'),
        over: t('Card and e-wallet payments cannot be more than the remaining amount.'),
        settled: t('This order is already paid.'),
      }[result.reason]
      return
    }
    if (payment.method === 'card' && state.cardDecline) {
      payment.error = t('The card was declined. Try again or choose another method.')
      toast({tone: 'bad', title: 'Card declined'})
      return
    }
    payment.payments.push({method: payment.method, amount: result.applied, tendered: result.tendered, change: result.change})
    payment.entry = ''
    if (paymentRemaining() > 0) {
      announce(tr('{amount} paid. {remaining} remaining.', {amount: money(result.applied), remaining: money(paymentRemaining())}))
      if (payment.method !== 'cash') payment.entry = String(paymentRemaining())
      return
    }
    finishSale()
  }

  // Ends a sale, or a return: payments go into the drawer and cash refunds
  // come out of it; sold items leave the stock and returned ones come back
  // to it unless they are damaged.
  function finishSale(refunds = []) {
    const current = order()
    const point = currentPoint()
    const payments = state.payment.payments
    const cash = payments.filter(entry => entry.method === 'cash')
    const cashOut = paidAmount(refunds.filter(entry => entry.method === 'cash'))
    point.cashBalance = round(point.cashBalance + paidAmount(cash) - cashOut)
    if (state.offline) point.unsynced += 1
    state.sale = {
      order: current,
      totals: totalsOf(current),
      payments,
      refunds,
      change: round(cash.reduce((sum, entry) => sum + entry.change, 0)),
      offline: state.offline,
      time: Date.now(),
      by: point.cashier || POS_CURRENT_CASHIER,
    }
    current.status = current.returnOf ? 'return' : 'paid'
    current.sale = state.sale
    current.lines
      .filter(line => tracked(itemById(line.itemId)))
      .forEach(line => {
        const key = variantKey(line.itemId, line.color, line.size)
        onHand.set(key, Math.max(0, onHand.get(key) - line.qty))
      })
    ;(current.returned || [])
      .filter(line => line.restock && tracked(itemById(line.itemId)))
      .forEach(line => {
        const key = variantKey(line.itemId, line.color, line.size)
        onHand.set(key, (onHand.get(key) || 0) + line.qty)
      })
    state.screen = 'done'
    if (!current.returnOf) toast({tone: 'ok', title: 'Payment complete'})
    else if (refunds.length) toast({tone: 'ok', title: 'Refund complete'})
    else toast({tone: 'ok', title: 'Exchange complete'})
  }

  function setOffline(offline) {
    state.offline = offline
    const point = currentPoint()
    if (!offline && point?.unsynced) {
      toast({tone: 'ok', title: 'Orders synced', body: tr('{count} orders were sent to the server.', {count: point.unsynced})})
      point.unsynced = 0
    }
    if (offline && state.payment && state.payment.method !== 'cash') {
      state.payment.method = 'cash'
      state.payment.entry = ''
    }
    render()
  }

  /* ---------- the item options dialog and the held orders dialog ---------- */

  function openItemDialog({itemId, editKey = null}) {
    const item = itemById(itemId)
    const line = editKey ? order().lines.find(entry => entry.key === editKey) : null
    const colors = item.options?.colors || []
    const color = line?.color || colors.find(entry => item.options.sizes.some(size => available(itemId, entry.id, size.id)))?.id || colors[0]?.id || ''
    state.dialog = {
      kind: 'item',
      itemId,
      editKey,
      color,
      size: line?.size || firstSize(item, color),
      addons: [...(line?.addons || [])],
      note: line?.note || '',
      qty: line?.qty || 1,
      discount: {...(line?.discount || {type: 'percent', value: 0})},
    }
    renderDialog()
  }

  // The first size of a colour that is still in stock, or the first size.
  function firstSize(item, color) {
    const sizes = item.options?.sizes || []
    return (sizes.find(size => available(item.id, color, size.id)) || sizes[0])?.id || ''
  }

  const dialogAvailable = () => {
    const dialog = state.dialog
    return available(dialog.itemId, dialog.color, dialog.size, dialog.editKey)
  }

  function openHeldDialog() {
    if (!pointHeld().length) return
    state.dialog = {kind: 'held'}
    renderDialog()
  }

  function closeDialog() {
    if (!state.dialog) return
    state.dialog = null
    dialogHost.innerHTML = ''
    releaseFocus?.()
  }

  function saveItemDialog() {
    const dialog = state.dialog
    const current = order()
    if (dialog.qty > dialogAvailable()) return
    if (dialog.editKey) current.lines = current.lines.filter(line => line.key !== dialog.editKey)
    const discount = Number(dialog.discount.value) > 0 ? dialog.discount : null
    addLine({itemId: dialog.itemId, color: dialog.color, size: dialog.size, addons: dialog.addons, note: dialog.note, discount}, dialog.qty)
    closeDialog()
    renderWork()
  }

  function dialogPrice() {
    const dialog = state.dialog
    return lineTotal({unit: unitPrice(itemById(dialog.itemId), dialog), qty: dialog.qty, discount: dialog.discount})
  }

  function optionRow({type, name, value, checked, label, extra = '', disabled = false, swatch = ''}) {
    return `<label class="flex min-h-10 cursor-pointer items-center justify-between gap-3 rounded-md border border-line bg-surface px-3 has-[:checked]:border-[var(--accent-line)] has-[:checked]:bg-[var(--accent-soft)] has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-60 has-[:focus-visible]:[box-shadow:0_0_0_3px_var(--accent-soft)] ${TOUCH}">
      <span class="flex items-center gap-2 text-body text-ink"><input type="${type}" name="${name}" value="${esc(value)}"${checked ? ' checked' : ''}${disabled ? ' disabled' : ''} class="size-4 accent-[var(--accent)]">${swatch ? swatchDot(swatch) : ''}${esc(t(label))}</span>
      <span class="text-small text-muted tabular-nums">${extra}</span>
    </label>`
  }

  const swatchDot = color => `<span class="inline-block size-3 flex-none rounded-full border border-line" style="background:${esc(color)}" aria-hidden="true"></span>`

  function stepper({label, value, decrease, increase, min = 1, max = Infinity}) {
    return `<div class="inline-flex items-center gap-1" role="group" aria-label="${esc(label)}">
      <button type="button" class="ibtn border border-line ${TOUCH_ICON}" ${decrease} aria-label="${esc(t('Decrease quantity'))}"${value <= min ? ' disabled' : ''}>${icon('i-minus', 14)}</button>
      <span class="min-w-8 text-center text-body font-semibold tabular-nums" data-pos-stepper-value>${value}</span>
      <button type="button" class="ibtn border border-line ${TOUCH_ICON}" ${increase} aria-label="${esc(t('Increase quantity'))}"${value >= max ? ' disabled' : ''}>${icon('i-plus', 14)}</button>
    </div>`
  }

  function dialogShell({title, subtitle, body, footer, tone = 'default'}) {
    return `<div class="dscrim open fixed inset-0 z-[140] flex items-center justify-center bg-[var(--scrim)] p-4 backdrop-blur-[4px]" data-pos-dialog-scrim>
      <div class="dlg flex w-[min(480px,96vw)] flex-col overflow-hidden rounded-xl" role="dialog" aria-modal="true" aria-labelledby="pos-dialog-title" data-tone="${tone}">
        <div class="dhd flex items-start gap-3">
          <div class="min-w-0"><h3 id="pos-dialog-title">${title}</h3>${subtitle ? `<p class="dhd-subtitle">${subtitle}</p>` : ''}</div>
          <button type="button" class="ibtn ms-auto ${TOUCH_ICON}" data-action="dialog-close" aria-label="${esc(t('Close'))}">${icon('i-x', 15)}</button>
        </div>
        <div class="dlg-inner flex min-h-0 flex-col overflow-auto">
          <div class="dbody grid content-start gap-4 p-4">${body}</div>
          ${footer ? `<div class="dfoot flex flex-wrap items-center gap-2 border-t border-line p-4">${footer}</div>` : ''}
        </div>
      </div>
    </div>`
  }

  function itemDialogMarkup() {
    const dialog = state.dialog
    const item = itemById(dialog.itemId)
    const store = tracked(item)
    const colors = item.options?.colors || []
    const sizes = item.options?.sizes || []
    const addons = item.options?.addons || []
    const left = size => available(item.id, dialog.color, size.id, dialog.editKey)
    const stockText = count => (count ? tr('{count} left', {count}) : t('Out of stock'))
    const colorGroup = colors.length
      ? `<fieldset class="m-0 grid gap-2 border-0 p-0"><legend class="${SECTION_TITLE_CLASS}">${esc(t('Colour'))}</legend>${colors
          .map(color => {
            const count = sizes.reduce((sum, size) => sum + available(item.id, color.id, size.id, dialog.editKey), 0)
            return optionRow({type: 'radio', name: 'pos-color', value: color.id, checked: color.id === dialog.color, label: color.label, swatch: color.swatch, extra: esc(stockText(count))})
          })
          .join('')}</fieldset>`
      : ''
    const sizeGroup = sizes.length
      ? `<fieldset class="m-0 grid gap-2 border-0 p-0 ${store ? 'grid-cols-2' : ''}"><legend class="${SECTION_TITLE_CLASS}">${esc(store ? t('Clothing size', 'Size') : t('Size'))}</legend>${sizes
          .map(size =>
            store
              ? optionRow({type: 'radio', name: 'pos-size', value: size.id, checked: size.id === dialog.size, label: size.label, disabled: !left(size), extra: esc(stockText(left(size)))})
              : optionRow({type: 'radio', name: 'pos-size', value: size.id, checked: size.id === dialog.size, label: size.label, extra: size.delta ? `+${money(size.delta)}` : ''})
          )
          .join('')}</fieldset>`
      : ''
    const addonGroup = addons.length
      ? `<fieldset class="m-0 grid gap-2 border-0 p-0"><legend class="${SECTION_TITLE_CLASS}">${esc(t('Add-ons'))}</legend>${addons
          .map(addon =>
            optionRow({type: 'checkbox', name: 'pos-addon', value: addon.id, checked: dialog.addons.includes(addon.id), label: addon.label, extra: `+${money(addon.price)}`})
          )
          .join('')}</fieldset>`
      : ''
    const discount = `<div class="grid gap-2">
        <span class="${SECTION_TITLE_CLASS} mb-0!">${esc(t('Item discount'))}</span>
        <div class="flex flex-wrap items-end gap-2 [.pos-touch_&_:is(input,button)]:min-h-11">
          ${segmented({label: 'Discount type', views: [['percent', 'Percent'], ['amount', 'Amount']], current: dialog.discount.type, dataAttr: 'data-pos-line-discount-type'})}
          <div class="${FIELD_CLASS} w-32"><label class="sr-only" for="pos-line-discount">${esc(t('Discount value'))}</label><input id="pos-line-discount" type="number" min="0" step="0.01" inputmode="decimal" dir="ltr" value="${dialog.discount.value || ''}" placeholder="0"></div>
        </div>
      </div>`
    const note = store
      ? ''
      : field({id: 'pos-item-note', label: 'Note for the kitchen', control: textarea({id: 'pos-item-note', value: dialog.note, rows: 2, placeholder: t('For example: no onions')})})
    const max = Math.max(1, dialogAvailable())
    const body = `${colorGroup}${sizeGroup}${addonGroup}${note}${discount}
      <div class="flex items-center justify-between gap-3"><span class="${SECTION_TITLE_CLASS} mb-0!">${esc(t('Quantity'))}</span>${stepper({label: t('Quantity'), value: dialog.qty, max, decrease: 'data-action="dialog-qty" data-delta="-1"', increase: 'data-action="dialog-qty" data-delta="1"'})}</div>`
    const footer = `<p class="m-0 text-body text-muted">${esc(t('Item total'))} <strong class="text-heading text-ink tabular-nums" data-pos-dialog-price>${esc(money(dialogPrice()))}</strong></p>
      <span class="ms-auto flex gap-2">
        <button type="button" class="lbtn out ${TOUCH}" data-action="dialog-close">${esc(t('Cancel'))}</button>
        <button type="button" class="lbtn pri ${TOUCH}" data-action="dialog-save"${dialogAvailable() ? '' : ' disabled'}>${esc(t(dialog.editKey ? 'Update item' : 'Add to order'))}</button>
      </span>`
    const subtitle = store
      ? tr('{price}, VAT included', {price: money(item.price)})
      : tr(item.options ? 'From {price}, before VAT' : '{price}, before VAT', {price: money(item.price)})
    return dialogShell({title: esc(t(item.name)), subtitle: esc(subtitle), body, footer})
  }

  function heldDialogMarkup() {
    const rows = pointHeld()
      .map(entry => {
        const totals = totalsOf(entry)
        return `<li class="flex flex-wrap items-center gap-3 border-b border-[var(--line-2)] py-2 last:border-b-0">
          <div class="min-w-0 flex-1">
            <p class="m-0 font-semibold text-ink">${esc(tr('Order #{number}', {number: entry.number}))}</p>
            <p class="m-0 text-small text-muted">${esc(tr('{count} items', {count: totals.count}))} · ${esc(t(POS_ORDER_TYPES.find(type => type.id === entry.type).label))} · ${esc(clock(entry.time))}</p>
          </div>
          <span class="font-semibold tabular-nums">${esc(money(totals.total))}</span>
          <button type="button" class="lbtn out ${TOUCH}" data-action="resume" data-number="${entry.number}">${esc(t('Resume'))}</button>
        </li>`
      })
      .join('')
    return dialogShell({
      title: esc(t('Held orders')),
      subtitle: esc(t('Resuming an order holds the current one if it has items.')),
      body: `<ul class="m-0 list-none p-0">${rows}</ul>`,
    })
  }

  function renderDialog() {
    if (!state.dialog) return
    const markup =
      {
        held: heldDialogMarkup,
        cancel: cancelDialogMarkup,
        reserve: reserveDialogMarkup,
        reservation: reservationDialogMarkup,
        return: returnDialogMarkup,
      }[state.dialog.kind] || itemDialogMarkup
    dialogHost.innerHTML = markup()
    trapFocus?.(dialogHost.querySelector('.dlg'))
  }

  // What comes back: each line that still has units to return, with a
  // stepper up to that count, its refund and a damaged box; then the reason,
  // required, as when cancelling an order.
  function returnDialogMarkup() {
    const dialog = state.dialog
    const original = orderByNumber(dialog.number)
    const shares = lineShares(original.lines, original.sale.totals)
    let refund = 0
    const rows = original.lines
      .map((line, index) => {
        const left = returnableQty(original, line)
        if (left <= 0) return ''
        const qty = dialog.qty[line.key] || 0
        const name = t(itemById(line.itemId).name)
        const key = esc(line.key)
        const amount = refundAmount(shares[index], line.qty, returnedQty(original, line.key), qty)
        refund = round(refund + amount)
        return `<li class="grid gap-2 border-b border-[var(--line-2)] py-3 first:pt-0 last:border-b-0 last:pb-0">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div class="min-w-0">
              <p class="m-0 text-body font-semibold text-ink [overflow-wrap:anywhere]">${esc(name)}</p>
              <p class="m-0 text-small text-muted">${esc([lineDetails(line), tr('{count} can be returned', {count: left})].filter(Boolean).join(' · '))}</p>
            </div>
            ${stepper({label: tr('Quantity of {item}', {item: name}), value: qty, min: 0, max: left, decrease: `data-action="return-qty" data-key="${key}" data-delta="-1"`, increase: `data-action="return-qty" data-key="${key}" data-delta="1"`})}
          </div>
          ${qty ? `<div class="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">${optionRow({type: 'checkbox', name: 'pos-return-damaged', value: line.key, checked: Boolean(dialog.damaged[line.key]), label: 'Damaged, do not restock'})}<span class="text-body font-semibold tabular-nums">${esc(minus(amount))}</span></div>` : ''}
        </li>`
      })
      .join('')
    const other = dialog.reason === 'other'
    const body = `<p class="m-0 text-body text-muted">${esc(t('Choose what comes back. Next you can add new items for an exchange, then refund or take the difference.'))}</p>
      <ul class="m-0 list-none p-0" aria-label="${esc(t('Order items'))}">${rows}</ul>
      <fieldset class="m-0 grid gap-2 border-0 p-0"><legend class="${SECTION_TITLE_CLASS}">${esc(t('Reason'))} <span aria-hidden="true" class="text-[color:var(--danger)]">*</span></legend>${POS_RETURN_REASONS.map(reason =>
        optionRow({type: 'radio', name: 'pos-return-reason', value: reason.id, checked: reason.id === dialog.reason, label: reason.label})
      ).join('')}</fieldset>
      ${field({id: 'pos-return-note', label: 'Note', required: other, control: textarea({id: 'pos-return-note', value: dialog.note, rows: 2, placeholder: t(other ? 'Say why the items are returned' : 'Optional')})})}`
    const footer = `<p class="m-0 text-body text-muted">${esc(t('Refund'))} <strong class="text-heading text-ink tabular-nums">${esc(money(refund))}</strong></p>
      <span class="ms-auto flex gap-2">
        <button type="button" class="lbtn out ${TOUCH}" data-action="dialog-close">${esc(t('Cancel'))}</button>
        <button type="button" class="lbtn pri ${TOUCH}" id="pos-return-confirm" data-action="return-confirm"${returnReady() ? '' : ' disabled'}>${esc(t('Continue'))}</button>
      </span>`
    return dialogShell({
      title: esc(t('Return items')),
      subtitle: esc(`${tr('Order #{number}', {number: original.number})} · ${paidAgo(daysSincePaid(original))}`),
      body,
      footer,
    })
  }

  // A stepper re-renders the dialog; focus stays on the pressed button, or
  // moves to the other one when the pressed one reached its limit.
  function changeReturnQty(key, delta) {
    const original = orderByNumber(state.dialog.number)
    const line = original.lines.find(entry => entry.key === key)
    const qty = Math.max(0, Math.min(returnableQty(original, line), (state.dialog.qty[key] || 0) + delta))
    state.dialog.qty[key] = qty
    if (!qty) delete state.dialog.damaged[key]
    renderDialog()
    const button = selectorDelta => dialogHost.querySelector(`[data-action="return-qty"][data-key="${CSS.escape(key)}"][data-delta="${selectorDelta}"]`)
    const pressed = button(delta)
    ;(pressed && !pressed.disabled ? pressed : button(-delta))?.focus()
  }

  function cancelDialogMarkup() {
    const dialog = state.dialog
    const current = order()
    const other = dialog.reason === 'other'
    const body = `<p class="m-0 text-body text-muted">${esc(t('The order stays in the orders list as cancelled, with your name, the time and the reason.'))}</p>
      <fieldset class="m-0 grid gap-2 border-0 p-0"><legend class="${SECTION_TITLE_CLASS}">${esc(t('Reason'))} <span aria-hidden="true" class="text-[color:var(--danger)]">*</span></legend>${POS_CANCEL_REASONS.map(reason =>
        optionRow({type: 'radio', name: 'pos-cancel-reason', value: reason.id, checked: reason.id === dialog.reason, label: reason.label})
      ).join('')}</fieldset>
      ${field({id: 'pos-cancel-note', label: 'Note', required: other, control: textarea({id: 'pos-cancel-note', value: dialog.note, rows: 2, placeholder: t(other ? 'Say why the order is cancelled' : 'Optional')})})}`
    const footer = `<span class="ms-auto flex gap-2">
        <button type="button" class="lbtn out ${TOUCH}" data-action="dialog-close">${esc(t('Keep order'))}</button>
        <button type="button" class="lbtn pri ${TOUCH}" id="pos-cancel-confirm" data-action="cancel-confirm"${cancelReady() ? '' : ' disabled'}>${esc(t('Cancel order'))}</button>
      </span>`
    return dialogShell({
      title: esc(t('Cancel this order?')),
      subtitle: esc(`${tr('Order #{number}', {number: current.number})} · ${money(totalsOf(current).total)}`),
      body,
      footer,
      tone: 'danger',
    })
  }

  function reserveDialogMarkup() {
    const tables = [
      ['', 'Choose a table'],
      ...reservableTables().map(table => [
        table.id,
        `${table.id} · ${t(POS_FLOORS.find(floor => floor.id === table.floor).label)} · ${tr('{count} seats', {count: table.seats})}`,
      ]),
    ]
    const body = `<div class="grid gap-3 [.pos-touch_&_:is(input,select)]:min-h-11">
        ${field({id: 'pos-res-table', label: 'Table', required: true, control: selectInput({id: 'pos-res-table', options: tables})})}
        <div class="grid grid-cols-2 gap-3">
          ${field({id: 'pos-res-time', label: 'Time', required: true, control: textInput({id: 'pos-res-time', type: 'time', value: nextHalfHour(), required: true, extra: {dir: 'ltr'}})})}
          ${field({id: 'pos-res-guests', label: 'Guests', required: true, control: selectInput({id: 'pos-res-guests', value: '2', options: GUESTS.map(count => [count, count])})})}
        </div>
        ${field({id: 'pos-res-name', label: 'Name', required: true, control: textInput({id: 'pos-res-name', required: true, extra: {autocomplete: 'off'}})})}
        ${field({id: 'pos-res-phone', label: 'Phone', control: textInput({id: 'pos-res-phone', type: 'tel', placeholder: t('Optional'), extra: {autocomplete: 'off', dir: 'ltr'}})})}
        ${field({id: 'pos-res-note', label: 'Note', control: textarea({id: 'pos-res-note', rows: 2, placeholder: t('Optional')})})}
      </div>`
    const footer = `<span class="ms-auto flex gap-2">
        <button type="button" class="lbtn out ${TOUCH}" data-action="dialog-close">${esc(t('Cancel'))}</button>
        <button type="button" class="lbtn pri ${TOUCH}" data-action="reserve-save">${esc(t('Save reservation'))}</button>
      </span>`
    return dialogShell({title: esc(t('New reservation')), subtitle: esc(t('One booking per table for today.')), body, footer})
  }

  function reservationDialogMarkup() {
    const dialog = state.dialog
    const table = tablePlan.find(entry => entry.id === dialog.table)
    const booking = table.reservation
    if (dialog.confirmCancel)
      return dialogShell({
        title: esc(t('Cancel this reservation?')),
        subtitle: esc(bookingLine(table.id, booking)),
        body: `<p class="m-0 text-body text-muted">${esc(t('The table becomes free for other guests.'))}</p>`,
        footer: `<span class="ms-auto flex flex-wrap gap-2">
            <button type="button" class="lbtn out ${TOUCH}" data-action="reservation-keep">${esc(t('Keep reservation'))}</button>
            <button type="button" class="lbtn pri ${TOUCH}" data-action="reservation-cancel-confirm">${esc(t('Cancel reservation'))}</button>
          </span>`,
        tone: 'danger',
      })
    const facts = [
      ['Name', booking.name],
      ['Time', booking.time],
      ['Guests', booking.guests],
      ['Phone', booking.phone],
      ['Note', booking.note],
    ].filter(([, value]) => value)
    const body = `<dl class="m-0 grid grid-cols-2 gap-x-4 gap-y-2 rounded-lg bg-[var(--line-2)] p-3">${facts
      .map(([label, value]) => `<div class="min-w-0${label === 'Note' ? ' col-span-2' : ''}"><dt class="text-small text-muted">${esc(t(label))}</dt><dd class="m-0 text-body font-semibold text-ink [overflow-wrap:anywhere]">${label === 'Phone' ? `<span dir="ltr">${esc(value)}</span>` : esc(value)}</dd></div>`)
      .join('')}</dl>`
    const footer = `<button type="button" class="lbtn out danger ${TOUCH}" data-action="reservation-cancel">${icon('i-x', 14)}${esc(t('Cancel reservation'))}</button>
      <span class="ms-auto flex flex-wrap gap-2">
        <button type="button" class="lbtn out ${TOUCH}" data-action="reservation-seat">${esc(t('Seat other guests'))}</button>
        <button type="button" class="lbtn pri ${TOUCH}" data-action="reservation-arrived">${esc(t('Guests arrived'))}</button>
      </span>`
    return dialogShell({
      title: esc(tr('Table {table}', {table: table.id})),
      subtitle: esc(tr('Reserved at {time}', {time: booking.time})),
      body,
      footer,
    })
  }

  function syncDialogTotals() {
    const price = dialogHost.querySelector('[data-pos-dialog-price]')
    if (price) price.textContent = money(dialogPrice())
    const value = dialogHost.querySelector('[data-pos-stepper-value]')
    if (value) value.textContent = state.dialog.qty
    const decrease = dialogHost.querySelector('[data-action="dialog-qty"][data-delta="-1"]')
    if (decrease) decrease.disabled = state.dialog.qty <= 1
    const increase = dialogHost.querySelector('[data-action="dialog-qty"][data-delta="1"]')
    if (increase) increase.disabled = state.dialog.qty >= dialogAvailable()
  }

  /* ---------- top strip ---------- */

  function stripMarkup() {
    const point = currentPoint()
    const selling = state.screen !== 'points' && pointById(state.pointId)
    const section = (label, value) =>
      `<div class="flex min-w-0 flex-col"><span class="text-caption text-muted">${esc(t(label))}</span><span class="truncate text-body font-semibold text-ink">${value}</span></div>`
    const heldCount = selling ? pointHeld().length : 0
    const waiting = point?.unsynced || 0
    const connection = state.offline
      ? `<span class="inline-flex flex-wrap items-center gap-1.5"><span class="badge warn">${esc(t('Offline'))}</span><span class="text-small font-normal text-muted">${esc(waiting ? tr('{count} orders waiting to sync', {count: waiting}) : t('Cash only'))}</span></span>`
      : `<span class="badge ok">${esc(t('Online'))}</span>`
    const fullscreenLabel = t(state.fullscreen ? 'Exit full screen' : 'Full screen')
    return `<div class="flex flex-wrap items-center gap-x-5 gap-y-2 ${PANEL} px-3 py-2">
      ${selling ? `<button type="button" class="lbtn out ${TOUCH}" data-action="points" data-fk="points">${BACK_ICON}${esc(t('POS points'))}</button>${section('POS point', esc(t(selling.name)))}` : ''}
      ${section('Cashier', esc(POS_CURRENT_CASHIER))}
      ${section('Shift', point?.shiftStart ? esc(tr('Since {time}', {time: point.shiftStart})) : '—')}
      ${selling ? `<button type="button" class="lbtn out ${TOUCH}" data-action="held" data-fk="held"${heldCount ? '' : ' disabled'}>${icon('i-clock', 14)}${esc(t('Held orders'))}<span class="badge ${heldCount ? 'fix' : 'gray'}">${heldCount}</span></button>` : ''}
      <div class="flex min-w-0 flex-col" role="status"><span class="text-caption text-muted">${esc(t('Connection'))}</span>${connection}</div>
      <span class="ms-auto flex flex-wrap items-center gap-3">
        ${state.touchDevice ? switchInput({id: 'pos-touch-switch', label: 'Touch mode', checked: state.touchMode}) : ''}
        <button type="button" class="lbtn out ${TOUCH}" data-action="fullscreen" data-fk="fullscreen" aria-pressed="${state.fullscreen}">${icon(state.fullscreen ? 'i-collapse' : 'i-expand', 14)}${esc(fullscreenLabel)}</button>
      </span>
    </div>`
  }

  /* ---------- POS points ---------- */

  function pointRow(point) {
    const status = POS_POINT_STATUSES[point.status]
    const offline = point.offline || (state.offline && point.status === 'mine')
    const orderTypes = point.orderTypes.map(id => ({id, label: t(POS_ORDER_TYPES.find(type => type.id === id).label)}))
    return {
      ...point,
      name: t(point.name),
      branchLabel: t(POS_BRANCHES.find(branch => branch.id === point.branch).label),
      statusLabel: t(status.label),
      orderTypes,
      orderTypesLabel: orderTypes.map(type => type.label).join(', '),
      lastClosing: formatDate(point.lastClosing),
      cashBalanceLabel: money(point.cashBalance),
      offline,
      offlineLabel: point.unsynced ? tr('Offline · {count} to sync', {count: point.unsynced}) : t('Offline'),
      reason:
        point.status === 'in-use'
          ? tr('{name} is selling here', {name: point.cashier})
          : point.status === 'closed'
            ? t('Closed by a manager')
            : '',
    }
  }

  function pointsHeadMarkup() {
    const mine = points.find(point => point.status === 'mine')
    const resume = mine
      ? `<section class="flex flex-wrap items-center gap-3 rounded-lg border border-[var(--accent-line)] bg-[var(--accent-soft)] p-3" aria-labelledby="pos-continue-title">
          <span class="grid size-10 flex-none place-items-center rounded-full bg-surface text-accent">${icon('i-clock', 18)}</span>
          <div class="min-w-0 flex-1">
            <h2 class="m-0 text-body font-semibold text-ink" id="pos-continue-title">${esc(tr('Continue at {point}', {point: t(mine.name)}))}</h2>
            <p class="m-0 text-small text-muted">${esc(t(POS_BRANCHES.find(branch => branch.id === mine.branch).label))} · ${esc(tr('Your shift since {time}', {time: mine.shiftStart}))}</p>
          </div>
          <button type="button" class="lbtn pri ${TOUCH}" data-action="open-point" data-id="${esc(mine.id)}" data-fk="continue">${esc(t('Continue selling'))}</button>
        </section>`
      : ''
    const branches = [['all', 'All branches'], ...POS_BRANCHES.map(branch => [branch.id, branch.label])]
    return `<div>
        <nav class="crumbs" aria-label="Breadcrumb"><a href="/" data-home-link>${esc(t('Home'))}</a><span class="sep">›</span><span>${esc(t('POS System Management'))}</span><span class="sep">›</span><span aria-current="page">${esc(t('Point of Sale'))}</span></nav>
        <h1 class="mt-2 text-page-title font-semibold text-ink">${esc(t('Where are you selling from?'))}</h1>
        <p class="text-body text-muted">${esc(t('Choose the POS point for this shift. Points in another cashier’s shift or closed cannot be opened.'))}</p>
      </div>
      ${resume}
      <div class="overflow-x-auto [&_button]:whitespace-nowrap [.pos-touch_&_button]:min-h-11">${segmented({label: 'Branch', views: branches, current: state.branch, dataAttr: 'data-pos-branches'})}</div>`
  }

  function syncList() {
    if (!listInstance) return
    listInstance.setRows(points.filter(point => state.branch === 'all' || point.branch === state.branch).map(pointRow))
    listInstance.activate({root: canvas, footer: listFooter})
  }

  /* ---------- sections of a point: tables, menu, orders ---------- */

  function sectionsMarkup() {
    const views = [
      ...(hasTables(currentPoint()) ? [['tables', 'Tables', 'i-grid']] : []),
      retail() ? ['order', 'Products', 'i-archive'] : ['order', 'Menu', 'i-bowl'],
      ['orders', 'Orders', 'i-list'],
    ]
    return `<div class="[&_button]:whitespace-nowrap [.pos-touch_&_button]:min-h-11">${segmented({label: 'POS sections', views, current: state.screen, dataAttr: 'data-pos-sections'})}</div>`
  }

  function tableTile(table) {
    const open = tableOrder(table.id)
    const status = open ? 'occupied' : table.reservation ? 'reserved' : 'free'
    const own = Boolean(state.moving) && open?.number === state.moving
    const statusLabel = t(own ? 'This order' : {free: 'Free', occupied: 'Occupied', reserved: 'Reserved'}[status])
    const seatsLabel = tr('{count} seats', {count: table.seats})
    const detail = open
      ? `${tr('Order #{number}', {number: open.number})} · ${money(totalsOf(open).total)}`
      : table.reservation
        ? `${tr('Reserved at {time}', {time: table.reservation.time})} · ${table.reservation.name}`
        : ''
    return {
      ...table,
      status,
      statusLabel,
      seatsLabel,
      detail,
      disabled: Boolean(state.moving) && status === 'occupied',
      ariaLabel: [table.id, statusLabel, seatsLabel, detail].filter(Boolean).join(', '),
    }
  }

  function tablesScreenMarkup() {
    const tiles = tablePlan.filter(table => table.floor === state.floor).map(tableTile)
    const count = status => tiles.filter(tile => tile.status === status).length
    const floor = POS_FLOORS.find(entry => entry.id === state.floor)
    const otherTypes = currentPoint().orderTypes.filter(type => type !== 'dine-in')
    const moving = state.moving && orders.find(entry => entry.number === state.moving)
    const notice = moving
      ? sectionMessage({body: tr('Choose a free table for order #{number}. It is at {table} now.', {number: moving.number, table: moving.table}), iconName: 'i-location'})
      : ''
    const action = moving
      ? `<button type="button" class="lbtn out ${TOUCH}" data-action="move-cancel" data-fk="move-cancel">${icon('i-x', 14)}${esc(t('Cancel move'))}</button>`
      : `${
          otherTypes.length
            ? `<button type="button" class="lbtn out ${TOUCH}" data-action="no-table" data-type="${otherTypes[0]}" data-fk="no-table">${icon(ORDER_TYPE_ICON[otherTypes[0]], 14)}${esc(t(POS_ORDER_TYPES.find(type => type.id === otherTypes[0]).label))}</button>`
            : ''
        }<button type="button" class="lbtn out ${TOUCH}" data-action="reserve-new" data-fk="reserve-new"${reservableTables().length ? '' : ' disabled'}>${icon('i-cal', 14)}${esc(t('New reservation'))}</button>`
    return tablesMarkup({
      view: tablesView(),
      floorTabs: POS_FLOORS.map(entry => [entry.id, entry.label]),
      floor: state.floor,
      legend: [
        {status: 'free', text: tr('Free: {count}', {count: count('free')})},
        {status: 'occupied', text: tr('Occupied: {count}', {count: count('occupied')})},
        {status: 'reserved', text: tr('Reserved: {count}', {count: count('reserved')})},
      ],
      tiles,
      labels: {title: moving ? tr('Move order #{number}', {number: moving.number}) : t('Tables'), plan: tr('Tables on {floor}', {floor: t(floor.label)})},
      action,
      notice,
    })
  }

  function orderRow(entry) {
    const totals = totalsOf(entry)
    const returning = Boolean(entry.returnOf)
    const label = returning
      ? tr(entry.lines.length ? 'Exchange #{number} for order #{original}' : 'Return #{number} for order #{original}', {number: entry.number, original: entry.returnOf})
      : tr('Order #{number}', {number: entry.number})
    const returned = returnState(entry)
    return {
      id: String(entry.number),
      number: label,
      numberLabel: label,
      type: entry.type,
      typeLabel: t(POS_ORDER_TYPES.find(type => type.id === entry.type).label),
      place: entry.type === 'dine-in' ? (entry.table ? tr('Table {table}', {table: entry.table}) : t('No table yet')) : t(entry.customer),
      items: totals.count + (entry.returned || []).reduce((sum, line) => sum + line.qty, 0),
      total: signed(totals.total),
      time: clock(entry.time),
      status: entry.status,
      statusLabel: t(returning && entry.lines.length ? 'Exchange' : POS_ORDER_STATUSES[entry.status].label),
      returnState: returned,
      returnStateLabel: returned ? t(POS_RETURN_STATES[returned].label) : '',
      cashier: entry.sale?.by || currentPoint().cashier || POS_CURRENT_CASHIER,
    }
  }

  function ordersHeadMarkup() {
    return `<h2 class="m-0 text-heading font-semibold text-ink">${esc(t('Orders'))}</h2>
      <button type="button" class="lbtn pri ${TOUCH}" data-action="new-order" data-fk="orders-new">${icon('i-plus', 14)}${esc(t('New order'))}</button>`
  }

  function syncOrders() {
    if (!ordersListInstance) return
    const rows = pointOrders()
      .filter(entry => entry.lines.length || entry.returned?.length)
      .sort((first, second) => second.time - first.time)
      .map(orderRow)
    ordersListInstance.setRows(rows)
    ordersListInstance.activate({root: ordersCanvas, footer: ordersFooter})
  }

  /* ---------- order screen ---------- */

  function visibleItems() {
    const query = state.query.trim().toLowerCase()
    return catalog().filter(item => {
      if (state.category === 'favorite' && !item.favorite) return false
      if (!['all', 'favorite'].includes(state.category) && item.category !== state.category) return false
      return !query || item.name.toLowerCase().includes(query) || t(item.name).toLowerCase().includes(query)
    })
  }

  const categoryCount = id =>
    id === 'all' ? catalog().length : id === 'favorite' ? catalog().filter(item => item.favorite).length : catalog().filter(item => item.category === id).length

  function categoriesMarkup() {
    return categories().map(
      category => `<button type="button" class="${PICK_CLASS} flex-none px-3 py-2 md:min-h-16 md:flex-col md:items-start md:justify-center md:gap-1 ${TOUCH}" data-action="category" data-id="${category.id}" data-fk="category-${category.id}" aria-pressed="${state.category === category.id}">
        ${category.icon ? icon(category.icon, 16) : ''}<span>${esc(t(category.label))}</span><span class="text-small font-normal text-muted">${categoryCount(category.id)}</span>
      </button>`
    ).join('')
  }

  const qtyInOrder = id => order().lines.filter(line => line.itemId === id).reduce((sum, line) => sum + line.qty, 0)
  const unavailable = item => item.soldOut || (tracked(item) && !availableOf(item))

  function itemTag(item) {
    if (item.soldOut) return `<span class="badge gray">${esc(t('Sold out'))}</span>`
    if (tracked(item)) {
      const left = availableOf(item)
      if (!left) return `<span class="badge gray">${esc(t('Out of stock'))}</span>`
      return left <= LOW_STOCK ? `<span class="badge warn">${esc(tr('Low stock: {count}', {count: left}))}</span>` : ''
    }
    if (item.options) return `<span class="badge gray">${esc(t('Options'))}</span>`
    return ''
  }

  function itemPrice(item) {
    return item.options && !tracked(item) ? tr('From {price}', {price: money(item.price)}) : money(item.price)
  }

  // A product's colours as dots, with their names for screen readers.
  function swatches(item) {
    const colors = item.options?.colors || []
    if (!colors.length) return ''
    return `<span class="inline-flex items-center gap-1">${colors.map(color => swatchDot(color.swatch)).join('')}<span class="sr-only">${esc(colors.map(color => t(color.label)).join(', '))}</span></span>`
  }

  function itemTile(item) {
    const count = qtyInOrder(item.id)
    return `<li class="min-w-0"><button type="button" id="pos-item-${item.id}" class="flex h-full min-h-24 w-full flex-col justify-between gap-2 rounded-lg border p-3 text-start hover:border-[var(--accent-line)] disabled:cursor-not-allowed disabled:opacity-60 ${FOCUS_RING} [.pos-touch_&]:min-h-28 ${count ? 'border-[var(--accent-line)] bg-[var(--accent-soft)]' : 'border-line bg-surface'}" data-action="item" data-id="${item.id}"${unavailable(item) ? ' disabled' : ''}>
      <span class="flex items-start justify-between gap-2"><span class="grid gap-1"><span class="text-body font-semibold text-ink [overflow-wrap:anywhere]">${esc(t(item.name))}</span>${swatches(item)}</span>${count ? `<span class="badge fix flex-none">×${count}</span>` : ''}</span>
      <span class="flex flex-wrap items-center justify-between gap-1.5"><span class="text-body text-ink tabular-nums">${esc(itemPrice(item))}</span>${itemTag(item)}</span>
    </button></li>`
  }

  function itemRow(item) {
    const count = qtyInOrder(item.id)
    const category = categories().find(entry => entry.id === item.category)
    return `<li><button type="button" id="pos-item-${item.id}" class="flex min-h-10 w-full items-center gap-3 rounded-md px-2 text-start hover:bg-[var(--line-2)] disabled:cursor-not-allowed disabled:opacity-60 ${FOCUS_RING} ${TOUCH}" data-action="item" data-id="${item.id}"${unavailable(item) ? ' disabled' : ''}>
      <span class="flex min-w-0 flex-1 items-center gap-2"><span class="truncate text-body font-medium text-ink">${esc(t(item.name))}</span>${swatches(item)}</span>
      ${itemTag(item)}
      <span class="hidden w-28 truncate text-small text-muted sm:block">${esc(t(category.label))}</span>
      <span class="w-32 text-end text-body tabular-nums">${esc(itemPrice(item))}</span>
      <span class="w-10 text-end">${count ? `<span class="badge fix">×${count}</span>` : ''}</span>
    </button></li>`
  }

  function itemsMarkup() {
    const items = visibleItems()
    if (!items.length)
      return emptyState({iconName: 'i-search', title: 'No items match', body: 'Try another name or choose All.'})
    return touchActive()
      ? `<ul class="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-2 p-0" aria-label="${esc(t('Items'))}">${items.map(itemTile).join('')}</ul>`
      : `<ul class="m-0 grid list-none gap-0.5 p-0" aria-label="${esc(t('Items'))}">${items.map(itemRow).join('')}</ul>`
  }

  function lineDetails(line) {
    const item = itemById(line.itemId)
    const color = colorOf(item, line.color)
    const size = item.options?.sizes?.find(option => option.id === line.size)
    const addons = line.addons.map(id => item.options.addons.find(option => option.id === id).label)
    return [color?.label, size?.label, ...addons].filter(Boolean).map(label => t(label)).join(' · ')
  }

  // "Discount 10%: −EGP 50.00", or nothing for a line without one.
  function lineDiscountText(line) {
    if (!line.discount) return ''
    const off = discountAmount(round(line.unit * line.qty), line.discount)
    if (!off) return ''
    const label = line.discount.type === 'percent' ? tr('Discount {rate}', {rate: `${line.discount.value}%`}) : t('Discount')
    return `${label}: ${minus(off)}`
  }

  function lineMarkup(line) {
    const item = itemById(line.itemId)
    const name = t(item.name)
    const key = esc(line.key)
    const details = lineDetails(line)
    const discount = lineDiscountText(line)
    const atLimit = available(line.itemId, line.color, line.size) <= 0
    return `<li class="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-2 border-b border-[var(--line-2)] px-3 py-2">
      <div class="inline-flex items-center gap-0.5" role="group" aria-label="${esc(tr('Quantity of {item}', {item: name}))}">
        <button type="button" class="ibtn ${TOUCH_ICON}" data-action="qty" data-key="${key}" data-delta="-1" data-fk="dec-${key}" aria-label="${esc(t('Decrease quantity'))}">${icon('i-minus', 14)}</button>
        <span class="min-w-6 text-center text-body font-semibold tabular-nums">${line.qty}</span>
        <button type="button" class="ibtn ${TOUCH_ICON}" data-action="qty" data-key="${key}" data-delta="1" data-fk="inc-${key}" aria-label="${esc(t('Increase quantity'))}"${atLimit ? ` disabled title="${esc(t('No more in stock'))}"` : ''}>${icon('i-plus', 14)}</button>
      </div>
      <div class="min-w-0 pt-1">
        <p class="m-0 text-body font-semibold text-ink [overflow-wrap:anywhere]">${esc(name)}</p>
        ${details ? `<p class="m-0 text-small text-muted">${esc(details)}</p>` : ''}
        ${line.note ? `<p class="m-0 text-small text-muted">${esc(tr('Note: {note}', {note: line.note}))}</p>` : ''}
        ${discount ? `<p class="m-0 text-small text-[var(--st-post-ink)] tabular-nums">${esc(discount)}</p>` : ''}
        <button type="button" class="mt-0.5 border-0 bg-transparent p-0 text-small font-medium text-accent hover:underline ${FOCUS_RING} ${TOUCH}" data-action="edit-line" data-key="${key}" data-fk="edit-${key}" aria-label="${esc(tr('Edit {item}', {item: name}))}">${esc(t('Edit item'))}</button>
      </div>
      <div class="flex flex-col items-end gap-0.5">
        <span class="pt-1 text-body font-semibold tabular-nums">${esc(money(lineTotal(line)))}</span>
        <button type="button" class="ibtn danger ${TOUCH_ICON}" data-action="remove" data-key="${key}" aria-label="${esc(tr('Remove {item}', {item: name}))}">${icon('i-trash', 14)}</button>
      </div>
    </li>`
  }

  function totalsMarkup(totals, {size = 'large', vatIncluded = false} = {}) {
    const row = (label, value) =>
      `<div class="flex items-center justify-between gap-3"><dt class="text-body text-muted">${esc(label)}</dt><dd class="m-0 text-body tabular-nums text-ink">${esc(value)}</dd></div>`
    const owed = totals.total < 0
    return `<dl class="m-0 grid gap-1">
      ${totals.returned ? row(t('Returned items'), minus(totals.returned)) : ''}
      ${!totals.returned || totals.subtotal ? row(t(totals.returned ? 'New items' : 'Subtotal'), money(totals.subtotal)) : ''}
      ${totals.discount ? row(t('Discount'), minus(totals.discount)) : ''}
      ${row(vatLabel(vatIncluded), signed(totals.vat))}
      <div class="mt-1 flex items-center justify-between gap-3 border-t border-line pt-2"><dt class="text-heading font-semibold text-ink">${esc(t(owed ? 'Refund due' : 'Total'))}</dt><dd class="m-0 ${size === 'large' ? 'text-page-title' : 'text-heading'} font-semibold tabular-nums text-ink">${esc(money(Math.abs(totals.total)))}</dd></div>
    </dl>`
  }

  // A returned line of a return or an exchange: read-only, with its refund
  // as a negative amount and whether it goes back to stock.
  function returnedLineMarkup(line) {
    const details = lineDetails(line)
    return `<li class="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-2 border-b border-[var(--line-2)] px-3 py-2">
      <span class="min-w-8 pt-1 text-center text-body font-semibold tabular-nums">${line.qty}×</span>
      <div class="min-w-0 pt-1">
        <p class="m-0 flex flex-wrap items-center gap-1.5 text-body font-semibold text-ink [overflow-wrap:anywhere]">${esc(t(itemById(line.itemId).name))}<span class="badge gray">${esc(t('Returned'))}</span></p>
        ${details ? `<p class="m-0 text-small text-muted">${esc(details)}</p>` : ''}
        <p class="m-0 text-small text-muted">${esc(t(line.restock ? 'Back to stock' : 'Damaged, not restocked'))}</p>
      </div>
      <span class="pt-1 text-body font-semibold tabular-nums">${esc(minus(line.refund))}</span>
    </li>`
  }

  // The Pay button of an exchange says what happens: pay the difference,
  // refund it, or complete an even exchange.
  function payLabel(current, totals) {
    if (!current.lines.length && !current.returned?.length) return t('Pay')
    if (current.returnOf && totals.total < 0) return tr('Refund {amount}', {amount: money(-totals.total)})
    if (current.returnOf && totals.total === 0) return t('Complete exchange')
    return tr('Pay {total}', {total: money(totals.total)})
  }

  function returnHeaderMarkup(current) {
    const reason = POS_RETURN_REASONS.find(entry => entry.id === current.returnReason.reason)
    return `<div class="grid gap-2 rounded-lg bg-[var(--line-2)] p-3">
      <p class="m-0 inline-flex items-center gap-1.5 text-body font-semibold text-ink">${icon('i-undo', 14)}${esc(tr('Return for order #{number}', {number: current.returnOf}))}</p>
      <p class="m-0 text-small text-muted">${esc(tr('Reason: {reason}', {reason: reason.id === 'other' ? current.returnReason.note : t(reason.label)}))} · ${esc(t('Add items to make it an exchange.'))}</p>
      <button type="button" class="lbtn out justify-center ${TOUCH}" data-action="return-edit" data-fk="return-edit">${esc(t('Change returned items'))}</button>
    </div>`
  }

  function orderHeaderMarkup(current, point) {
    const types = point.orderTypes.map(id => {
      const type = POS_ORDER_TYPES.find(entry => entry.id === id)
      return [type.id, type.label, ORDER_TYPE_ICON[type.id]]
    })
    const dineIn = current.type === 'dine-in'
    const tables = [
      ['', 'Choose a table'],
      ...tablePlan.filter(table => table.id === current.table || !tableOrder(table.id)).map(table => [table.id, table.id]),
    ]
    const customers = POS_CUSTOMERS.includes(current.customer) ? POS_CUSTOMERS : [...POS_CUSTOMERS, current.customer]
    return `<div class="grid gap-3 border-b border-line p-3">
      <div class="flex flex-wrap items-baseline justify-between gap-2">
        <h2 class="m-0 text-heading font-semibold text-ink" id="pos-order-title">${esc(current.returnOf ? returnTitle(current) : tr('Order #{number}', {number: current.number}))}</h2>
        <span class="text-small text-muted">${esc(clock(current.time))}</span>
      </div>
      ${current.returnOf ? returnHeaderMarkup(current) : ''}
      ${types.length > 1 ? `<div class="[&>div]:flex [&_button]:flex-1 [&_button]:justify-center [.pos-touch_&_button]:min-h-11">${segmented({label: 'Order type', views: types, current: current.type, dataAttr: 'data-pos-order-type'})}</div>` : `<p class="m-0 inline-flex items-center gap-1.5 text-body text-ink">${icon(types[0][2], 14)}${esc(t(types[0][1]))}</p>`}
      <div class="grid gap-3 [.pos-touch_&_select]:h-11">
        ${field({id: 'pos-customer', label: 'Customer', control: selectInput({id: 'pos-customer', value: current.customer, options: customers.map(name => [name, name])})})}
        ${
          dineIn
            ? `<div class="grid grid-cols-2 gap-3">
                ${field({id: 'pos-table', label: 'Table', required: true, control: selectInput({id: 'pos-table', value: current.table, options: tables})})}
                ${field({id: 'pos-guests', label: 'Guests', control: selectInput({id: 'pos-guests', value: current.guests, options: GUESTS.map(count => [count, String(count)])})})}
              </div>`
            : ''
        }
        ${dineIn && current.table && current.lines.length ? `<button type="button" class="lbtn out justify-center ${TOUCH}" data-action="move-table" data-fk="move-table">${icon('i-location', 14)}${esc(t('Move to another table'))}</button>` : ''}
      </div>
    </div>`
  }

  function orderMarkup() {
    const point = currentPoint()
    const current = order()
    const totals = totalsOf(current)
    const returning = Boolean(current.returnOf)
    const empty = !current.lines.length && !current.returned?.length
    const keyboardHints = touchActive()
      ? ''
      : `<p class="m-0 flex flex-wrap gap-x-4 gap-y-1 text-small text-muted"><span><kbd class="rounded border border-line bg-[var(--line-2)] px-1.5 font-mono text-caption">F2</kbd> ${esc(t(retail() ? 'Find a product or scan a barcode' : 'Find an item'))}</span><span><kbd class="rounded border border-line bg-[var(--line-2)] px-1.5 font-mono text-caption">Enter</kbd> ${esc(t('Add the first match'))}</span><span><kbd class="rounded border border-line bg-[var(--line-2)] px-1.5 font-mono text-caption">F12</kbd> ${esc(t('Pay'))}</span></p>`
    const emptyBody = retail()
      ? touchActive()
        ? 'Tap a product or scan its barcode.'
        : 'Scan a barcode, or find a product with F2 and press Enter.'
      : touchActive()
        ? 'Tap an item to add it to the order.'
        : 'Find an item with F2, then press Enter.'
    const lines = empty
      ? emptyState({iconName: retail() ? 'i-archive' : 'i-bowl', title: 'No items yet', body: emptyBody})
      : `<ul class="m-0 list-none p-0" aria-label="${esc(t('Order items'))}">${(current.returned || []).map(returnedLineMarkup).join('')}${current.lines.map(lineMarkup).join('')}</ul>`
    return `<div class="grid flex-1 items-start gap-3 md:grid-cols-[minmax(0,1fr)_minmax(300px,360px)] md:items-stretch xl:grid-cols-[minmax(0,1fr)_400px]">
      <section class="${PANEL} flex min-w-0 flex-col gap-3 p-3" aria-labelledby="pos-menu-title">
        <h2 class="sr-only" id="pos-menu-title">${esc(t(retail() ? 'Products' : 'Menu'))}</h2>
        <div class="grid gap-2 [&_label]:max-w-none [.pos-touch_&_label]:min-h-11">${searchBox({id: 'pos-item-search', label: retail() ? 'Search products or scan a barcode' : 'Search items', value: state.query})}<p class="${ERROR_CLASS} m-0" id="pos-item-search-error" hidden></p>${keyboardHints}</div>
        <div class="grid min-w-0 gap-3 md:grid-cols-[120px_minmax(0,1fr)] md:items-start">
          <nav class="flex min-w-0 gap-2 overflow-x-auto pb-1 md:sticky md:top-[calc(var(--pos-strip-h,0px)_+_var(--ds-space-100))] md:flex-col md:overflow-visible md:pb-0" aria-label="${esc(t('Categories'))}">${categoriesMarkup()}</nav>
          <div class="min-w-0" data-pos-items>${itemsMarkup()}</div>
        </div>
      </section>
      <aside class="${PANEL} flex min-w-0 flex-col" id="pos-order-panel" aria-labelledby="pos-order-title">
        ${orderHeaderMarkup(current, point)}
        <div class="flex-1">${lines}</div>
        <div class="sticky bottom-0 grid gap-3 rounded-b-lg border-t border-line bg-surface p-3">
          ${totalsMarkup(totals, {vatIncluded: vatIncludedFor(current)})}
          <button type="button" class="lbtn pri min-h-12 w-full justify-center text-heading" id="pos-pay" data-action="pay" data-fk="pay"${empty ? ' disabled' : ''}>${esc(payLabel(current, totals))}${touchActive() ? '' : ' <kbd class="ms-2 rounded border border-[var(--accent-line)] px-1.5 font-mono text-caption">F12</kbd>'}</button>
          ${
            returning
              ? `<button type="button" class="lbtn out danger justify-center ${TOUCH}" data-action="cancel-return" data-fk="cancel-return">${icon('i-x', 14)}${esc(t('Cancel return'))}</button>`
              : `<div class="grid grid-cols-2 gap-2">
                  <button type="button" class="lbtn out justify-center ${TOUCH}" data-action="hold" data-fk="hold"${empty ? ' disabled' : ''}>${icon('i-clock', 14)}${esc(t('Hold'))}</button>
                  <button type="button" class="lbtn out danger justify-center ${TOUCH}" data-action="cancel-order" data-fk="cancel-order"${empty ? ' disabled' : ''}>${icon('i-x', 14)}${esc(t('Cancel order'))}</button>
                </div>`
          }
        </div>
      </aside>
      <div class="sticky bottom-0 flex items-center gap-3 rounded-lg border border-line bg-surface p-3 [box-shadow:var(--shadow-1)] md:hidden" data-pos-paybar>
        <a href="#pos-order-panel" class="min-w-0 flex-1 text-body text-accent">${esc(tr('{count} items', {count: totals.count}))} · <strong class="tabular-nums">${esc(signed(totals.total))}</strong></a>
        <button type="button" class="lbtn pri min-h-11 justify-center" data-action="pay"${empty ? ' disabled' : ''}>${esc(returning && totals.total < 0 ? t('Refund') : returning && totals.total === 0 ? t('Complete exchange') : t('Pay'))}</button>
      </div>
    </div>`
  }

  /* ---------- payment and the paid summary ---------- */

  function billMarkup(current, {editable}) {
    const totals = totalsOf(current)
    const type = POS_ORDER_TYPES.find(entry => entry.id === current.type)
    const facts = [
      ...(current.returnOf ? [[t('Original order'), tr('Order #{number}', {number: current.returnOf})]] : []),
      [t('Order type'), t(type.label)],
      ...(current.type === 'dine-in' ? [[t('Table'), current.table], [t('Guests'), current.guests]] : []),
      [t('Customer'), t(current.customer)],
    ]
    const payments = state.payment?.payments || state.sale?.payments || []
    const refunds = current.sale?.refunds || []
    const discount = current.discount
    const discountControl = editable && !current.returnOf
      ? `<div class="grid gap-2">
          <span class="${SECTION_TITLE_CLASS} mb-0!">${esc(t('Order discount'))}</span>
          <div class="flex flex-wrap items-end gap-2 [.pos-touch_&_:is(input,button)]:min-h-11">
            ${segmented({label: 'Discount type', views: [['percent', 'Percent'], ['amount', 'Amount']], current: discount.type, dataAttr: 'data-pos-discount-type'})}
            <div class="${FIELD_CLASS} w-32"><label class="sr-only" for="pos-discount">${esc(t('Discount value'))}</label><input id="pos-discount" type="number" min="0" step="0.01" inputmode="decimal" value="${discount.value || ''}" placeholder="0"${payments.length ? ' disabled' : ''}></div>
          </div>
          ${payments.length ? `<p class="m-0 text-small text-muted">${esc(t('The discount is locked after the first payment.'))}</p>` : ''}
        </div>`
      : ''
    const methodList = (title, entries, amountOf) =>
      entries.length
        ? `<div class="grid gap-1 border-t border-line pt-3"><span class="${SECTION_TITLE_CLASS} mb-1!">${esc(t(title))}</span>${entries
            .map(
              entry =>
                `<div class="flex items-center justify-between gap-3 text-body"><span class="inline-flex items-center gap-1.5">${icon(METHODS.find(method => method.id === entry.method).icon, 14)}${esc(t(METHODS.find(method => method.id === entry.method).label))}</span><span class="tabular-nums">${esc(amountOf(entry.amount))}</span></div>`
            )
            .join('')}</div>`
        : ''
    const returnedNote = line => {
      const count = current.status === 'paid' ? returnedQty(current, line.key) : 0
      return count ? `<span class="block text-small text-muted">${esc(tr('{count} returned', {count}))}</span>` : ''
    }
    return `<section class="${PANEL} grid content-start gap-4 p-4" aria-labelledby="pos-bill-title">
      <div class="flex flex-wrap items-baseline justify-between gap-2">
        <h2 class="m-0 text-heading font-semibold text-ink" id="pos-bill-title">${esc(current.returnOf ? returnTitle(current) : tr('Order #{number}', {number: current.number}))}</h2>
        <span class="text-small text-muted">${esc(clock(current.time))}</span>
      </div>
      <dl class="m-0 grid grid-cols-2 gap-x-4 gap-y-2 rounded-lg bg-[var(--line-2)] p-3 sm:grid-cols-4">${facts
        .map(([label, value]) => `<div class="min-w-0"><dt class="text-small text-muted">${esc(label)}</dt><dd class="m-0 truncate text-body font-semibold text-ink">${esc(value)}</dd></div>`)
        .join('')}</dl>
      <ul class="m-0 grid list-none gap-2 p-0" aria-label="${esc(t('Order items'))}">${(current.returned || [])
        .map(line => {
          const details = lineDetails(line)
          return `<li class="grid grid-cols-[auto_minmax(0,1fr)_auto] gap-2 text-body"><span class="font-semibold tabular-nums">${line.qty}×</span><span class="min-w-0"><span class="flex flex-wrap items-center gap-1.5 text-ink [overflow-wrap:anywhere]">${esc(t(itemById(line.itemId).name))}<span class="badge gray">${esc(t('Returned'))}</span></span>${details ? `<span class="block text-small text-muted">${esc(details)}</span>` : ''}<span class="block text-small text-muted">${esc(t(line.restock ? 'Back to stock' : 'Damaged, not restocked'))}</span></span><span class="tabular-nums">${esc(minus(line.refund))}</span></li>`
        })
        .join('')}${current.lines
        .map(line => {
          const details = lineDetails(line)
          const discount = lineDiscountText(line)
          return `<li class="grid grid-cols-[auto_minmax(0,1fr)_auto] gap-2 text-body"><span class="font-semibold tabular-nums">${line.qty}×</span><span class="min-w-0"><span class="block text-ink [overflow-wrap:anywhere]">${esc(t(itemById(line.itemId).name))}</span>${details ? `<span class="block text-small text-muted">${esc(details)}</span>` : ''}${line.note ? `<span class="block text-small text-muted">${esc(tr('Note: {note}', {note: line.note}))}</span>` : ''}${discount ? `<span class="block text-small text-[var(--st-post-ink)] tabular-nums">${esc(discount)}</span>` : ''}${returnedNote(line)}</span><span class="tabular-nums">${esc(money(lineTotal(line)))}</span></li>`
        })
        .join('')}</ul>
      ${discountControl}
      <div class="border-t border-line pt-3 [--tw-border-style:dashed]">${totalsMarkup(totals, {size: 'medium', vatIncluded: vatIncludedFor(current)})}</div>
      ${methodList('Payments', payments, money)}
      ${methodList('Refunds', refunds, minus)}
    </section>`
  }

  function paymentMarkup() {
    if (refunding()) return refundMarkup()
    const current = order()
    const payment = state.payment
    const remaining = paymentRemaining()
    const entered = Number(payment.entry) || 0
    const change = payment.method === 'cash' && entered > remaining ? round(entered - remaining) : 0
    const settles = entered >= remaining && entered > 0
    const methods = METHODS.map(method => {
      const blocked = method.id !== 'cash' && state.offline
      return `<button type="button" class="${PICK_CLASS} min-h-12 flex-col justify-center px-2 py-2 text-center" id="pos-method-${method.id}" data-action="method" data-id="${method.id}" aria-pressed="${payment.method === method.id}"${blocked ? ' disabled aria-describedby="pos-offline-reason"' : ''}>${icon(method.icon, 18)}<span>${esc(t(method.label))}</span></button>`
    }).join('')
    const keypad = KEYPAD.map(key =>
      key === 'back'
        ? `<button type="button" class="lbtn out min-h-12 justify-center" data-action="key" data-key="back" data-fk="key-back" aria-label="${esc(t('Delete digit'))}">⌫</button>`
        : `<button type="button" class="lbtn out min-h-12 justify-center text-heading tabular-nums" data-action="key" data-key="${key}" data-fk="key-${key}">${key}</button>`
    ).join('')
    const quick = QUICK_CASH.map(
      value =>
        `<button type="button" class="lbtn out min-h-12 justify-center tabular-nums" data-action="quick" data-value="${value}" data-fk="quick-${value}">${esc(value === 'full' ? t('Full') : value)}</button>`
    ).join('')
    return `<div class="grid items-start gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      ${billMarkup(current, {editable: true})}
      <section class="${PANEL} grid content-start gap-4 p-4" aria-labelledby="pos-payment-title">
        <div class="flex flex-wrap items-end justify-between gap-3">
          <h2 class="m-0 text-heading font-semibold text-ink" id="pos-payment-title">${esc(t('Payment'))}</h2>
          <div class="text-end" role="status"><span class="block text-small text-muted">${esc(t(payment.payments.length ? 'Remaining' : 'Amount due'))}</span><span class="text-page-title font-semibold tabular-nums text-ink">${esc(money(remaining))}</span></div>
        </div>
        <div class="grid gap-2">
          <div class="grid grid-cols-3 gap-2" role="group" aria-label="${esc(t('Payment method'))}">${methods}</div>
          ${state.offline ? `<p class="m-0 text-small text-muted" id="pos-offline-reason">${esc(t('Card and e-wallet need a connection. Take cash while offline.'))}</p>` : ''}
        </div>
        <div class="grid gap-1 rounded-lg bg-[var(--line-2)] p-3">
          <span class="text-small text-muted">${esc(t(payment.method === 'cash' ? 'Cash received' : 'Amount to charge'))}</span>
          <output class="text-page-title font-semibold tabular-nums text-ink" for="pos-pay-take" aria-live="polite">${esc(money(entered))}</output>
          ${change ? `<span class="text-heading font-semibold text-[var(--st-post-ink)]">${esc(tr('Change {amount}', {amount: money(change)}))}</span>` : `<span class="text-small text-muted">${esc(t(payment.method === 'cash' ? 'Enter less than the amount due to split the payment.' : 'Lower the amount to split the payment.'))}</span>`}
        </div>
        ${payment.error ? `<p class="m-0 rounded-md bg-[var(--danger-soft-bg)] p-2 text-body text-[color:var(--danger)]" role="alert">${esc(payment.error)}</p>` : ''}
        <div class="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
          <div class="grid grid-cols-3 gap-2" dir="ltr" role="group" aria-label="${esc(t('Keypad'))}">${keypad}</div>
          ${payment.method === 'cash' ? `<div class="grid w-20 content-start gap-2" role="group" aria-label="${esc(t('Quick amounts'))}">${quick}</div>` : ''}
        </div>
        <div class="flex gap-2">
          <button type="button" class="lbtn out min-h-12 justify-center" data-action="back-order" data-fk="back-order"${payment.payments.length ? ` disabled title="${esc(t('Payments were taken. Finish or remove them first.'))}"` : ''}>${BACK_ICON}${esc(t('Back to order'))}</button>
          <button type="button" class="lbtn pri min-h-12 flex-1 justify-center text-heading" id="pos-pay-take" data-action="take" data-fk="pos-pay-take"${entered > 0 ? '' : ' disabled'}>${esc(settles ? t('Complete sale') : tr('Take {amount}', {amount: money(entered)}))}</button>
        </div>
      </section>
    </div>`
  }

  function doneMarkup() {
    const current = order()
    if (current?.status === 'canceled') return canceledMarkup(current)
    const sale = state.sale
    if (sale.order.returnOf) return returnDoneMarkup(sale)
    const returned = returnState(sale.order)
    return `<div class="grid items-start gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      ${billMarkup(sale.order, {editable: false})}
      <section class="${PANEL} grid content-start gap-4 p-4" aria-labelledby="pos-done-title">
        <div class="grid justify-items-center gap-2 py-4 text-center">
          <span class="grid size-12 place-items-center rounded-full bg-[var(--st-post-bg)] text-[var(--st-post-ink)]">${icon('i-check', 22)}</span>
          <h2 class="m-0 text-heading font-semibold text-ink" id="pos-done-title">${esc(t('Payment complete'))}</h2>
          <p class="m-0 text-page-title font-semibold tabular-nums text-ink">${esc(money(sale.totals.total))}</p>
          ${returned ? `<span class="badge ${POS_RETURN_STATES[returned].tone}">${esc(t(POS_RETURN_STATES[returned].label))}</span>` : ''}
          ${sale.change ? `<p class="m-0 rounded-lg bg-[var(--st-post-bg)] px-4 py-2 text-heading font-semibold text-[var(--st-post-ink)]">${esc(tr('Change {amount}', {amount: money(sale.change)}))}</p>` : ''}
          ${sale.offline ? `<p class="m-0 text-small text-muted">${esc(t('Saved on this device. It will sync when the connection is back.'))}</p>` : ''}
        </div>
        ${returnActionMarkup(sale.order)}
        <div class="flex gap-2">
          <button type="button" class="lbtn out min-h-12 justify-center" data-action="print" data-fk="print">${icon('i-print', 14)}${esc(t('Print receipt'))}</button>
          <button type="button" class="lbtn pri min-h-12 flex-1 justify-center text-heading" id="pos-new-order" data-action="new-order" data-fk="pos-new-order">${esc(t('New order'))}</button>
        </div>
      </section>
    </div>`
  }

  // Return items sits on the bill of a paid retail order. When the order
  // cannot be returned the button stays, disabled, with the reason beside it.
  function returnActionMarkup(entry) {
    if (pointById(entry.pointId)?.business !== 'retail') return ''
    const blocked = returnBlocked(entry)
    const days = daysSincePaid(entry)
    const left = POS_RETURN_DAYS - days
    const note = blocked || (left ? tr('{count} days left to return items.', {count: left}) : t('Today is the last day to return items.'))
    return `<div class="grid gap-1.5 border-t border-line pt-3">
      <button type="button" class="lbtn out min-h-12 justify-center" data-action="return-start" data-fk="return-start" aria-describedby="pos-return-window"${blocked ? ' disabled' : ''}>${icon('i-undo', 14)}${esc(t('Return items'))}</button>
      <p class="m-0 text-small text-muted" id="pos-return-window">${esc(`${paidAgo(days)}. ${note}`)}</p>
    </div>`
  }

  const METHOD_REFUND_NOTE = {cash: 'Give it from the drawer', card: 'Back to the card it was paid with', wallet: 'Back to the e-wallet it was paid with'}

  // The refund of a return or an exchange that costs less than what came
  // back: no keypad, the money goes back the way it was paid.
  function refundMarkup() {
    const current = order()
    const due = Math.max(0, -totalsOf(current).total)
    const plan = refundPlan(current)
    const blocked = refundBlocked(plan)
    const rows = plan
      .map(entry => {
        const method = METHODS.find(option => option.id === entry.method)
        return `<li class="flex items-center justify-between gap-3 rounded-lg border border-line p-3">
          <span class="grid min-w-0"><span class="inline-flex items-center gap-1.5 text-body font-semibold text-ink">${icon(method.icon, 16)}${esc(t(method.label))}</span><span class="text-small text-muted">${esc(t(METHOD_REFUND_NOTE[entry.method]))}</span></span>
          <span class="text-heading font-semibold tabular-nums text-ink">${esc(money(entry.amount))}</span>
        </li>`
      })
      .join('')
    return `<div class="grid items-start gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      ${billMarkup(current, {editable: false})}
      <section class="${PANEL} grid content-start gap-4 p-4" aria-labelledby="pos-payment-title">
        <div class="flex flex-wrap items-end justify-between gap-3">
          <h2 class="m-0 text-heading font-semibold text-ink" id="pos-payment-title">${esc(t('Refund'))}</h2>
          <div class="text-end" role="status"><span class="block text-small text-muted">${esc(t('Refund due'))}</span><span class="text-page-title font-semibold tabular-nums text-ink">${esc(money(due))}</span></div>
        </div>
        ${
          due
            ? `<div class="grid gap-2"><span class="${SECTION_TITLE_CLASS} mb-0!">${esc(t('Refund to'))}</span><ul class="m-0 grid list-none gap-2 p-0">${rows}</ul><p class="m-0 text-small text-muted">${esc(t('Refunds go back the way the order was paid: card and e-wallet first, then cash.'))}</p></div>`
            : `<p class="m-0 text-body text-muted">${esc(t('No money changes hands: the new items cost what the returned ones did.'))}</p>`
        }
        ${blocked ? `<p class="m-0 rounded-md bg-[var(--danger-soft-bg)] p-2 text-body text-[color:var(--danger)]" id="pos-offline-reason">${esc(t('A card or e-wallet refund needs a connection. Refund when you are back online.'))}</p>` : ''}
        <div class="flex gap-2">
          <button type="button" class="lbtn out min-h-12 justify-center" data-action="back-order" data-fk="back-order">${BACK_ICON}${esc(t('Back to order'))}</button>
          <button type="button" class="lbtn pri min-h-12 flex-1 justify-center text-heading" id="pos-pay-take" data-action="refund" data-fk="pos-pay-take"${blocked ? ' disabled aria-describedby="pos-offline-reason"' : ''}>${esc(due ? tr('Refund {amount}', {amount: money(due)}) : t('Complete exchange'))}</button>
        </div>
      </section>
    </div>`
  }

  // A completed return or exchange: what was refunded or paid, the cash to
  // hand over, who did it and when, and why.
  function returnDoneMarkup(sale) {
    const current = sale.order
    const refunded = paidAmount(sale.refunds)
    const cashBack = paidAmount(sale.refunds.filter(entry => entry.method === 'cash'))
    const paid = paidAmount(sale.payments)
    const reason = POS_RETURN_REASONS.find(entry => entry.id === current.returnReason.reason)
    const title = current.lines.length ? 'Exchange complete' : 'Refund complete'
    const amount = refunded ? tr('Refunded {amount}', {amount: money(refunded)}) : paid ? tr('Paid {amount}', {amount: money(paid)}) : t('No money changed hands')
    return `<div class="grid items-start gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      ${billMarkup(current, {editable: false})}
      <section class="${PANEL} grid content-start gap-4 p-4" aria-labelledby="pos-done-title">
        <div class="grid justify-items-center gap-2 py-4 text-center">
          <span class="grid size-12 place-items-center rounded-full bg-[var(--st-post-bg)] text-[var(--st-post-ink)]">${icon('i-check', 22)}</span>
          <h2 class="m-0 text-heading font-semibold text-ink" id="pos-done-title">${esc(t(title))}</h2>
          <p class="m-0 text-page-title font-semibold tabular-nums text-ink">${esc(amount)}</p>
          ${cashBack ? `<p class="m-0 rounded-lg bg-[var(--st-post-bg)] px-4 py-2 text-heading font-semibold text-[var(--st-post-ink)]">${esc(tr('Give {amount} in cash', {amount: money(cashBack)}))}</p>` : ''}
          ${sale.change ? `<p class="m-0 rounded-lg bg-[var(--st-post-bg)] px-4 py-2 text-heading font-semibold text-[var(--st-post-ink)]">${esc(tr('Change {amount}', {amount: money(sale.change)}))}</p>` : ''}
          <p class="m-0 text-body text-muted">${esc(tr('Return for order #{number}', {number: current.returnOf}))} · ${esc(tr('{time} by {name}', {time: clock(sale.time), name: sale.by}))}</p>
          ${sale.offline ? `<p class="m-0 text-small text-muted">${esc(t('Saved on this device. It will sync when the connection is back.'))}</p>` : ''}
        </div>
        <dl class="m-0 grid gap-1 rounded-lg border border-line p-3">
          <dt class="text-small text-muted">${esc(t('Reason'))}</dt>
          <dd class="m-0 text-body font-semibold text-ink">${esc(t(reason.label))}</dd>
          ${current.returnReason.note ? `<dd class="m-0 text-body text-ink">${esc(current.returnReason.note)}</dd>` : ''}
        </dl>
        <div class="flex gap-2">
          <button type="button" class="lbtn out min-h-12 justify-center" data-action="print" data-fk="print">${icon('i-print', 14)}${esc(t('Print receipt'))}</button>
          <button type="button" class="lbtn pri min-h-12 flex-1 justify-center text-heading" id="pos-new-order" data-action="new-order" data-fk="pos-new-order">${esc(t('New order'))}</button>
        </div>
      </section>
    </div>`
  }

  function canceledMarkup(current) {
    const reason = POS_CANCEL_REASONS.find(entry => entry.id === current.canceled.reason)
    return `<div class="grid items-start gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      ${billMarkup(current, {editable: false})}
      <section class="${PANEL} grid content-start gap-4 p-4" aria-labelledby="pos-done-title">
        <div class="grid justify-items-center gap-2 py-4 text-center">
          <span class="grid size-12 place-items-center rounded-full bg-[var(--danger-soft-bg)] text-[color:var(--danger)]">${icon('i-x', 22)}</span>
          <h2 class="m-0 text-heading font-semibold text-ink" id="pos-done-title">${esc(t('Order cancelled'))}</h2>
          <p class="m-0 text-body text-muted">${esc(tr('Cancelled at {time} by {name}', {time: clock(current.canceled.time), name: current.canceled.by}))}</p>
        </div>
        <dl class="m-0 grid gap-1 rounded-lg border border-line p-3">
          <dt class="text-small text-muted">${esc(t('Reason'))}</dt>
          <dd class="m-0 text-body font-semibold text-ink">${esc(t(reason?.label || 'Other'))}</dd>
          ${current.canceled.note ? `<dd class="m-0 text-body text-ink">${esc(current.canceled.note)}</dd>` : ''}
        </dl>
        <button type="button" class="lbtn pri min-h-12 w-full justify-center text-heading" id="pos-new-order" data-action="new-order" data-fk="pos-new-order">${esc(t('New order'))}</button>
      </section>
    </div>`
  }

  /* ---------- rendering ---------- */

  function focusKeyOf(element) {
    if (!element || !root.contains(element)) return null
    const keyed = element.closest('[data-fk]')
    if (keyed) return `[data-fk="${CSS.escape(keyed.dataset.fk)}"]`
    return element.id ? `#${CSS.escape(element.id)}` : null
  }

  function restoreFocus(selector, fallback) {
    if (state.dialog) return
    const target =
      (fallback && root.querySelector(`#${CSS.escape(fallback)}, [data-fk="${CSS.escape(fallback)}"]`)) ||
      (selector && root.querySelector(selector))
    if (target && !target.disabled) target.focus()
  }

  function renderWork({focus} = {}) {
    if (!mounted || state.screen === 'points' || state.screen === 'orders') return
    const previous = focusKeyOf(document.activeElement)
    work.innerHTML =
      state.screen === 'tables'
        ? tablesScreenMarkup()
        : state.screen === 'payment'
          ? paymentMarkup()
          : state.screen === 'done'
            ? doneMarkup()
            : orderMarkup()
    if (state.screen === 'order' && state.tableError) {
      setFieldError(work, 'pos-table', 'Choose a table before payment.')
      work.querySelector('#pos-table-error')?.setAttribute('role', 'alert')
    }
    if (state.screen === 'order' && state.scanError) {
      setFieldError(work, 'pos-item-search', state.scanError)
      work.querySelector('#pos-item-search-error')?.setAttribute('role', 'alert')
    }
    restoreFocus(previous, state.screen === 'done' ? 'pos-new-order' : focus)
  }

  function render({focus} = {}) {
    if (!mounted) return
    const previous = focusKeyOf(document.activeElement)
    root.classList.toggle('pos-touch', touchActive())
    root.classList.toggle('pos-fullscreen', state.fullscreen)
    strip.innerHTML = stripMarkup()
    const onPoints = state.screen === 'points'
    const onOrders = state.screen === 'orders'
    const sectioned = ['tables', 'order', 'orders', 'done'].includes(state.screen)
    sectionsNav.hidden = !sectioned
    sectionsNav.innerHTML = sectioned ? sectionsMarkup() : ''
    pointsRegion.hidden = !onPoints
    ordersRegion.hidden = !onOrders
    work.hidden = onPoints || onOrders
    if (onPoints) {
      ordersListInstance?.deactivate()
      pointsHead.innerHTML = pointsHeadMarkup()
      syncList()
      restoreFocus(previous, focus)
    } else if (onOrders) {
      listInstance?.deactivate()
      ordersHead.innerHTML = ordersHeadMarkup()
      syncOrders()
      restoreFocus(previous, focus)
    } else {
      listInstance?.deactivate()
      ordersListInstance?.deactivate()
      renderWork({focus})
      if (!focus) restoreFocus(previous)
    }
    if (state.dialog && !dialogHost.firstElementChild) renderDialog()
  }

  /* ---------- events ---------- */

  function onClick(event) {
    if (event.target.matches('[data-pos-dialog-scrim]')) return closeDialog()
    const segment = event.target.closest(
      '[data-pos-branches] button, [data-pos-order-type] button, [data-pos-discount-type] button, [data-pos-line-discount-type] button, [data-pos-sections] button, [data-pos-floor] button, [data-pos-table-view] button'
    )
    if (segment) {
      const group = segment.parentElement
      const refocus = attr => root.querySelector(`[${attr}] button[data-value="${CSS.escape(segment.dataset.value)}"]`)?.focus()
      if (group.hasAttribute('data-pos-line-discount-type')) {
        state.dialog.discount.type = segment.dataset.value
        renderDialog()
        dialogHost.querySelector(`[data-pos-line-discount-type] button[data-value="${CSS.escape(segment.dataset.value)}"]`)?.focus()
      } else if (group.hasAttribute('data-pos-sections')) {
        const section = segment.dataset.value
        state.moving = null
        if (section === 'order') return openMenu()
        dropEmptyOrder()
        state.payment = null
        state.screen = section
        render({focus: null})
        refocus('data-pos-sections')
      } else if (group.hasAttribute('data-pos-floor')) {
        state.floor = segment.dataset.value
        renderWork()
        refocus('data-pos-floor')
      } else if (group.hasAttribute('data-pos-table-view')) {
        state.tablesView = segment.dataset.value
        renderWork()
        refocus('data-pos-table-view')
      } else if (group.hasAttribute('data-pos-branches')) {
        state.branch = segment.dataset.value
        render({focus: null})
        root.querySelector(`[data-pos-branches] button[data-value="${CSS.escape(state.branch)}"]`)?.focus()
      } else if (group.hasAttribute('data-pos-order-type')) {
        order().type = segment.dataset.value
        state.tableError = false
        renderWork()
        root.querySelector(`[data-pos-order-type] button[data-value="${CSS.escape(order().type)}"]`)?.focus()
      } else if (!state.payment?.payments.length) {
        order().discount.type = segment.dataset.value
        renderWork()
        root.querySelector(`[data-pos-discount-type] button[data-value="${CSS.escape(order().discount.type)}"]`)?.focus()
      }
      return
    }
    const control = event.target.closest('[data-action]')
    if (!control || control.disabled) return
    const {action, id, key, delta, value, number} = control.dataset
    if (action === 'dialog-close') return closeDialog()
    if (action === 'dialog-save') return saveItemDialog()
    if (action === 'cancel-confirm') return confirmCancel()
    if (action === 'return-confirm') return confirmReturn()
    if (action === 'return-qty') return changeReturnQty(key, Number(delta))
    if (action === 'reserve-new') return openNewReservation()
    if (action === 'reserve-save') return saveReservation()
    if (action === 'reservation-arrived') return seatReservation(true)
    if (action === 'reservation-seat') return seatReservation(false)
    if (action === 'reservation-cancel-confirm') return cancelReservation()
    if (action === 'reservation-cancel' || action === 'reservation-keep') {
      state.dialog.confirmCancel = action === 'reservation-cancel'
      return renderDialog()
    }
    if (action === 'dialog-qty') {
      state.dialog.qty = Math.max(1, Math.min(dialogAvailable(), state.dialog.qty + Number(delta)))
      return syncDialogTotals()
    }
    if (action === 'resume') return resumeOrder(Number(number))
    if (action === 'open-point') return openPoint(id)
    if (action === 'points') {
      dropEmptyOrder()
      state.moving = null
      state.screen = 'points'
      return render({focus: 'continue'})
    }
    if (action === 'fullscreen') {
      state.fullscreen = !state.fullscreen
      return render({focus: 'fullscreen'})
    }
    if (action === 'held') return openHeldDialog()
    if (action === 'category') {
      state.category = id
      return renderWork()
    }
    if (action === 'item') return chooseItem(id)
    if (action === 'table') return chooseTable(id)
    if (action === 'no-table') {
      dropEmptyOrder()
      startOrder(control.dataset.type)
      return render({focus: searchFocus()})
    }
    if (action === 'qty') return changeQuantity(key, Number(delta))
    if (action === 'remove') return removeLine(key)
    if (action === 'edit-line') return openItemDialog({itemId: order().lines.find(line => line.key === key).itemId, editKey: key})
    if (action === 'pay') return goToPayment()
    if (action === 'hold') return holdOrder()
    if (action === 'cancel-order') return cancelOrder()
    if (action === 'cancel-return') return cancelReturn()
    if (action === 'return-start') return openReturnDialog(order().number)
    if (action === 'return-edit') return openReturnDialog(order().returnOf)
    if (action === 'move-table') return startMove()
    if (action === 'move-cancel') return cancelMove()
    if (action === 'method') return selectMethod(id)
    if (action === 'key') pressKey(key)
    else if (action === 'quick') quickAmount(value)
    else if (action === 'take') takePaymentNow()
    else if (action === 'refund') completeRefund()
    else if (action === 'back-order') {
      state.screen = 'order'
      state.payment = null
      return render({focus: 'pay'})
    } else if (action === 'new-order') {
      goStart()
      return render({focus: state.screen === 'order' ? searchFocus() : null})
    }
    else if (action === 'print') return toast({tone: 'info', title: 'Receipt sent to the printer'})
    else return
    render()
  }

  function onChange(event) {
    const target = event.target
    if (target.id === 'pos-touch-switch') return setTouchMode(target.checked)
    if (state.dialog?.kind === 'cancel') {
      if (target.name !== 'pos-cancel-reason') return
      state.dialog.reason = target.value
      renderDialog()
      dialogHost.querySelector('input[name="pos-cancel-reason"]:checked')?.focus()
      return
    }
    if (state.dialog?.kind === 'return') {
      if (target.name === 'pos-return-reason') {
        state.dialog.reason = target.value
        renderDialog()
        dialogHost.querySelector('input[name="pos-return-reason"]:checked')?.focus()
      } else if (target.name === 'pos-return-damaged') state.dialog.damaged[target.value] = target.checked
      return
    }
    if (state.dialog?.kind === 'reserve') return setFieldError(dialogHost, target.id, '')
    if (state.dialog?.kind === 'item') {
      const dialog = state.dialog
      if (target.name === 'pos-color' || target.name === 'pos-size') {
        // A colour changes which sizes are in stock, so the dialog redraws;
        // the quantity never goes past what is left.
        if (target.name === 'pos-color') {
          dialog.color = target.value
          if (!dialogAvailable()) dialog.size = firstSize(itemById(dialog.itemId), dialog.color)
        } else dialog.size = target.value
        dialog.qty = Math.max(1, Math.min(dialog.qty, dialogAvailable()))
        renderDialog()
        dialogHost.querySelector(`input[name="${target.name}"]:checked`)?.focus()
        return
      }
      if (target.name === 'pos-addon')
        state.dialog.addons = target.checked
          ? [...state.dialog.addons, target.value]
          : state.dialog.addons.filter(addon => addon !== target.value)
      syncDialogTotals()
      return
    }
    const current = order()
    if (!current) return
    if (target.id === 'pos-customer') current.customer = target.value
    else if (target.id === 'pos-guests') current.guests = target.value
    else if (target.id === 'pos-table') {
      const from = current.table
      current.table = target.value
      state.tableError = state.tableError && !target.value
      if (from && target.value && current.lines.length)
        toast({tone: 'ok', title: tr('Order #{number} moved from {from} to {to}', {number: current.number, from, to: target.value})})
      renderWork()
    } else if (target.id === 'pos-discount') {
      current.discount.value = Math.max(0, Number(target.value) || 0)
      if (state.payment) state.payment.entry = state.payment.method === 'cash' ? state.payment.entry : String(paymentRemaining())
      renderWork()
    }
  }

  function onInput(event) {
    if (state.dialog?.kind === 'reserve') return setFieldError(dialogHost, event.target.id, '')
    if (event.target.id === 'pos-item-note' && state.dialog) state.dialog.note = event.target.value
    if (event.target.id === 'pos-line-discount' && state.dialog?.kind === 'item') {
      state.dialog.discount.value = Math.max(0, Number(event.target.value) || 0)
      return syncDialogTotals()
    }
    if (event.target.id === 'pos-cancel-note' && state.dialog?.kind === 'cancel') {
      state.dialog.note = event.target.value
      const confirmButton = dialogHost.querySelector('#pos-cancel-confirm')
      if (confirmButton) confirmButton.disabled = !cancelReady()
      return
    }
    if (event.target.id === 'pos-return-note' && state.dialog?.kind === 'return') {
      state.dialog.note = event.target.value
      const confirmButton = dialogHost.querySelector('#pos-return-confirm')
      if (confirmButton) confirmButton.disabled = !returnReady()
      return
    }
    if (event.target.id !== 'pos-item-search') return
    state.query = event.target.value
    if (state.scanError) {
      state.scanError = ''
      setFieldError(root, 'pos-item-search', '')
    }
    const items = root.querySelector('[data-pos-items]')
    if (items) items.innerHTML = itemsMarkup()
  }

  function onKeydown(event) {
    if (state.dialog?.kind === 'reserve' && event.key === 'Enter' && event.target.matches?.('input')) {
      event.preventDefault()
      return saveReservation()
    }
    if (!mounted || state.dialog || document.querySelector('#collab-confirm.open')) return
    if (event.target.closest?.('.dscrim, [role="dialog"]') && !root.contains(event.target)) return
    const typing = event.target.matches?.('input, textarea, select')
    if (state.screen === 'tables' && state.moving && event.key === 'Escape') {
      event.preventDefault()
      return cancelMove()
    }
    if (state.screen === 'orders' && event.key === 'Enter' && event.target.matches?.('[data-list-search]')) {
      const found = pointOrders().find(entry => String(entry.number) === event.target.value.trim().replace(/^#/, ''))
      if (!found) return
      event.preventDefault()
      return openOrderFromList(found.number)
    }
    if (state.screen === 'order') {
      if (event.key === 'F2') {
        event.preventDefault()
        root.querySelector('#pos-item-search')?.focus()
      } else if (event.key === 'F12') {
        event.preventDefault()
        goToPayment()
      } else if (event.key === 'Enter' && event.target.id === 'pos-item-search') {
        event.preventDefault()
        const code = event.target.value.trim()
        if (retail() && /^\d{8,}$/.test(code)) return scanBarcode(code)
        const first = visibleItems().find(item => !unavailable(item))
        if (!first) return
        chooseItem(first.id)
        if (!state.dialog) root.querySelector('#pos-item-search')?.select()
      }
      return
    }
    if (state.screen !== 'payment' || typing) return
    if (refunding()) {
      if (event.key === 'Escape') {
        event.preventDefault()
        state.screen = 'order'
        state.payment = null
        return render({focus: 'pay'})
      }
      if (event.key === 'F12' || (event.key === 'Enter' && !event.target.matches('button'))) {
        event.preventDefault()
        completeRefund()
        render({focus: 'pos-pay-take'})
      }
      return
    }
    if (/^[0-9]$/.test(event.key) || event.key === '.') pressKey(event.key)
    else if (event.key === 'Backspace') pressKey('back')
    else if (event.key === 'Enter' && !event.target.matches('button')) takePaymentNow()
    else if (event.key === 'F12') takePaymentNow()
    else if (event.key === 'Escape' && !state.payment.payments.length) {
      state.screen = 'order'
      state.payment = null
      event.preventDefault()
      return render({focus: 'pay'})
    } else return
    event.preventDefault()
    render({focus: 'pos-pay-take'})
  }

  function setTouchMode(on) {
    state.touchMode = on
    const control = document.getElementById('pos-touch-mode')
    if (control && control.checked !== on) {
      control.checked = on
      control.dispatchEvent(new Event('change', {bubbles: true}))
    }
    render({focus: 'pos-touch-switch'})
  }

  function readControls() {
    const checked = (id, fallback) => document.getElementById(id)?.checked ?? fallback
    state.touchDevice = checked('pos-touch-device', true)
    state.touchMode = checked('pos-touch-mode', true)
    state.offline = checked('pos-offline', false)
    state.cardDecline = checked('pos-card-decline', false)
  }

  const onOpenPoint = event => openPoint(event.detail.id)
  const onOpenOrder = event => openOrderFromList(event.detail.id)
  root.addEventListener('click', onClick)
  root.addEventListener('change', onChange)
  root.addEventListener('input', onInput)
  document.addEventListener('pos:open-point', onOpenPoint)
  document.addEventListener('pos:open-order', onOpenOrder)
  narrow.addEventListener('change', () => {
    if (state.screen === 'tables' && state.tablesView === null) renderWork()
  })
  document.getElementById('pos-touch-device')?.addEventListener('change', event => {
    state.touchDevice = event.target.checked
    render()
  })
  document.getElementById('pos-touch-mode')?.addEventListener('change', event => {
    if (state.touchMode === event.target.checked) return
    state.touchMode = event.target.checked
    render()
  })
  document.getElementById('pos-offline')?.addEventListener('change', event => setOffline(event.target.checked))
  document.getElementById('pos-card-decline')?.addEventListener('change', event => {
    state.cardDecline = event.target.checked
  })
  document.getElementById('pos-scan-item')?.addEventListener('click', () => mounted && simulateScan(false))
  document.getElementById('pos-scan-unknown')?.addEventListener('click', () => mounted && simulateScan(true))
  document.getElementById('pos-scan-receipt')?.addEventListener('click', () => mounted && simulateReceiptScan())

  return {
    id: 'pos',
    get roots() {
      return mounted ? [root] : []
    },
    activate() {
      readControls()
      const pageContent = document.querySelector('.page-content')
      if (!root.isConnected) pageContent.append(root)
      root.hidden = false
      mounted = true
      keyAbort = new AbortController()
      document.addEventListener('keydown', onKeydown, {signal: keyAbort.signal})
      stripSize.observe(strip)
      render()
      unsubscribeLocale ??= locale.subscribe(() => render())
    },
    deactivate() {
      unsubscribeLocale?.()
      unsubscribeLocale = null
      keyAbort?.abort()
      keyAbort = null
      stripSize.disconnect()
      closeDialog()
      listInstance?.deactivate()
      ordersListInstance?.deactivate()
      state.fullscreen = false
      root.classList.remove('pos-fullscreen')
      mounted = false
      root.remove()
    },
    dispose() {
      this.deactivate()
      document.removeEventListener('pos:open-point', onOpenPoint)
      document.removeEventListener('pos:open-order', onOpenOrder)
    },
  }
}
