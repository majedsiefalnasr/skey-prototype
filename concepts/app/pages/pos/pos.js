// Point of Sale for a restaurant or a store. One header row (back, point,
// cashier and shift, connection, held orders, Lock and a More menu with
// Close shift, Full screen and Settings) sits over the POS points (the
// shared data-list, cards by default). Inside a point, underline tabs
// move between its tables (floor plan or grid), its order menu and its
// orders (the shared data-list). Payment ends on the paid bill.
// A retail point sells products in colours and sizes with stock counts,
// reads barcodes in the item search and has no tables.
// A paid retail order can be returned for 14 days: Return items on its bill
// opens a dialog of what comes back, then an order where the returned
// items are negative lines and new items can be added (an exchange). It
// ends on a payment for the difference or a refund to the methods the
// order was paid with, and is listed as its own record.
// A shift starts with a count of the drawer and ends with a blind count:
// unpaid orders are paid, cancelled or handed to the next shift first, the
// confirmed count is locked, and an accountant clears it later. A point
// that is missing a setup says so and blocks only what it affects.
// The app's input mode (core/input-mode) decides how a person works here:
// touch gets 44px controls and money keypads; mouse and keyboard gets typed
// amount fields and unit price and VAT per line while paying. Keyboard use
// is always on: F2 finds an item, Enter adds it, F12 pays.
// The page never adds a scrollport of its own: `.page-content` scrolls,
// the category column sticks to the top and the order total and Pay
// stick to the bottom. On a phone only the pay bar sticks, and it holds
// the one Pay.
import {paymentWave} from './payment-wave.js'
import {normalizeBarcode} from '../../core/barcode-scanner.js'
import {animateKanbanDropRefusal} from '../../core/item-motion.js'
import {
  POS_BRANCHES,
  POS_CANCEL_REASONS,
  POS_CASH_REASONS,
  POS_CATEGORIES,
  POS_CURRENT_CASHIER,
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
  textarea,
  textInput,
} from '../../components/collab/fields.js'
import {bindSearchSelect, searchSelect} from '../../components/collab/search-select.js'
import {bindContextMenu} from '../../components/context-menu/context-menu.js'
import {manageMenu, pageHead} from '../../components/page-head.js'
import {createConfirm} from '../../components/collab/panel.js'
import {DATA_LIST_CONFIG} from '../../components/data-list/columns.js'
import {DATA_MENU_POPOVER_CLASS, DATA_MENU_SUMMARY_CLASS} from '../../components/data-list/menu-classes.js'
import {belowQuery} from '../../core/breakpoints.js'
import {intlLocale} from '../../core/locale.js'
import {syncScrollFade} from '../../core/scroll.js'
import {nextTab} from '../../core/tabs.js'
import {
  cleanAmount,
  creditRestore,
  discountAmount,
  exchangeTotals,
  lineShares,
  lineTotal,
  lineVat,
  orderTotals,
  paidAmount,
  refundAmount,
  refundSplit,
  remainingAmount,
  round,
  takePayment,
  typeAmount,
  unitPrice,
} from './order-math.js'
import {optionLabels} from './item-options.js'
import {tablesMarkup} from './tables.js'
import {RESERVED_WINDOW_MIN, bookingPhase, minutesUntil} from './table-state.js'
import {createTableCanvas} from './table-canvas.js'
import {createImagePreview, dataRecordInitials} from '../customers/images.js'
import {readItemDetailImages, readItemImages} from './menu-preferences.js'
import {TOUCH, TOUCH_ICON, createDialogShell, keypadMarkup, redrawDialogIn} from './dialog-shell.js'
import {createShiftViews, waitingLabel} from './shift-views.js'
import {createMoneyViews} from './money-views.js'
import {createMessageFade} from '../../core/state-fade.js'
import {coverShell} from './full-screen.js'
import {addCustomer, customerOf, findByMobile, getCustomer, getCustomers, syncCustomers, validMobile} from './customer-store.js'
import {
  CREDIT_CODE_LENGTH,
  cleanCreditCode,
  deferRefund,
  getCreditReceipt,
  getCreditReceipts,
  getDeferredRefund,
  issueCreditReceipt,
  restoreCreditReceipt,
  spendCreditReceipt,
} from './refunds-store.js'
import {
  activeShift,
  closeShift,
  confirmCount,
  expectedCash,
  getShifts,
  lastClosedShift,
  lastCount,
  moveCash,
  openShift,
  openShiftOf,
  pointReadiness,
  recordCash,
  NON_CASH_METHODS,
  syncShifts,
} from './shift-store.js'
import {
  getOrders,
  getTablePlan,
  getOrderByNumber,
  getOrdersByPoint,
  createOrder,
  updateOrder,
  setOrderStatus,
  addLineToOrder,
  removeLineFromOrder,
  completeOrder,
  sendToKitchen as sendToKitchenStore,
  unsentUnits,
  recordVoid,
  holdOrder as holdOrderStore,
  resumeOrder as resumeOrderStore,
  cancelOrder as cancelOrderStore,
  dropOrder,
  getNextNumber,
  setNextNumber,
  getPendingOrders,
  transferOrders,
  receiveTransfers,
  lineKey as storeLineKey,
  onOrdersChange,
} from './orders-store.js'

const ALL_ITEMS = [...POS_ITEMS, ...POS_RETAIL_ITEMS]
const lineKey = storeLineKey
const variantKey = (itemId, color = '', size = '') => `${itemId}|${color}|${size}`
const LOW_STOCK = 3

const METHODS = [
  {id: 'cash', label: 'Cash', icon: 'i-cash'},
  {id: 'card', label: 'Card', icon: 'i-card'},
  {id: 'wallet', label: 'E-wallet', icon: 'i-wallet'},
  {id: 'credit', label: 'Credit receipt', icon: 'i-doc'},
]
// The methods a payment machine takes: removing one asks the cashier whether
// the machine cancelled it.
const MACHINE_METHODS = ['card', 'wallet']
const QUICK_CASH = ['full', '50', '100', '200', '500']
const ORDER_TYPE_ICON = {'dine-in': 'i-bowl', takeaway: 'i-archive', delivery: 'i-location', 'in-store': 'i-home'}
const GUESTS = Array.from({length: 12}, (_, index) => String(index + 1))

const PANEL = 'rounded-lg border border-line bg-surface'
const FOCUS_RING =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)]'
const PICK_CLASS = `flex items-center gap-2 rounded-lg border border-line bg-surface text-start text-body font-medium text-ink hover:bg-[var(--line-2)] aria-pressed:border-[var(--accent-line)] aria-pressed:bg-[var(--accent-soft)] aria-pressed:text-accent-selected-ink disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS_RING}`
const BACK_ICON = '<svg width="14" height="14" aria-hidden="true" class="rtl:-scale-x-100"><use href="#i-prev"/></svg>'
const CONFIRMATION_MS = 4000
const ROOT_CLASS =
  'pos-view flex min-h-0 flex-1 flex-col gap-3 pt-4 pb-4 [&.pos-fullscreen]:fixed [&.pos-fullscreen]:inset-0 [&.pos-fullscreen]:z-[110] [&.pos-fullscreen]:overflow-auto [&.pos-fullscreen]:bg-[var(--bg)] [&.pos-fullscreen]:p-3 md:pt-0 md:[&.pos-fullscreen]:pt-0'

export function createPos({t, locale, inputMode, completionWave, formatCurrency, formatDate = value => value, toast: showToast, trapFocus, releaseFocus, listInstance, ordersListInstance, navigate, onLock, offerPin = then => then(), showMoveBlocked, tour}) {
  const confirm = createConfirm()
  const root = document.createElement('div')
  root.className = ROOT_CLASS
  // The sticky strip bleeds through the page's side padding, which changes
  // with the layout and the density, so it reads the real value.
  if ('ResizeObserver' in window) {
    new ResizeObserver(() => {
      const box = getComputedStyle(root.classList.contains('pos-fullscreen') ? root : (root.parentElement ?? root))
      root.style.setProperty('--pos-pad', box.paddingInlineStart)
    }).observe(root)
  }
  // A message never covers the screen's main action (the sticky Pay bar on
  // a narrow screen, Take or Refund, New order): the flag group lifts above
  // whichever of them is shown when the flag is placed.
  const mainAction = () => [...root.querySelectorAll('[data-pos-paybar], #pos-pay-take, #pos-new-order')].find(node => node.offsetWidth)
  const toast = options => showToast({avoid: mainAction, ...(options.tone === 'ok' ? {ms: CONFIRMATION_MS} : {}), ...options})
  root.innerHTML = `
    <p class="sr-only" aria-live="polite" data-pos-live></p>
    <header class="md:sticky md:top-0 md:z-[5] md:-mx-[var(--pos-pad,1rem)] md:bg-surface md:px-[var(--pos-pad,1rem)] md:pt-4 md:[.pos-fullscreen>&]:bg-[var(--bg)] md:[.pos-fullscreen>&]:pt-3" data-pos-strip></header>
    <section class="flex flex-col gap-3" data-pos-points>
      <div class="grid gap-4" data-pos-points-head></div>
      <div class="canvas" id="pos-list-canvas"></div>
      <div class="fnav fnav-list" id="pos-list-fnav"></div>
    </section>
    <section class="flex flex-col gap-3" id="pos-panel-orders" data-pos-orders hidden>
      <div class="canvas" id="pos-orders-canvas"></div>
      <div class="fnav fnav-list" id="pos-orders-fnav"></div>
    </section>
    <div class="flex min-h-0 flex-1 flex-col" id="pos-panel-work" data-pos-work hidden></div>
    <div data-pos-dialog></div>`
  const strip = root.querySelector('[data-pos-strip]')
  const pointsRegion = root.querySelector('[data-pos-points]')
  const pointsHead = root.querySelector('[data-pos-points-head]')
  const canvas = root.querySelector('#pos-list-canvas')
  const listFooter = root.querySelector('#pos-list-fnav')
  const ordersRegion = root.querySelector('[data-pos-orders]')
  const ordersCanvas = root.querySelector('#pos-orders-canvas')
  const ordersFooter = root.querySelector('#pos-orders-fnav')
  const work = root.querySelector('[data-pos-work]')
  const dialogHost = root.querySelector('[data-pos-dialog]')
  const live = root.querySelector('[data-pos-live]')

  const points = POS_POINTS.map(point => ({...point}))
  const orders = getOrders()
  const tablePlan = getTablePlan()
  const onHand = new Map(POS_RETAIL_ITEMS.flatMap(item => posVariants(item).map(variant => [variantKey(item.id, variant.color, variant.size), variant.stock])))
  const barcodes = new Map(POS_RETAIL_ITEMS.flatMap(item => posVariants(item).map(variant => [variant.barcode, {itemId: item.id, color: variant.color, size: variant.size}])))
  let scanIndex = 0
  let receiptIndex = 0
  let creditIndex = 0
  const state = {
    screen: 'points',
    pointId: null,
    orderNumber: null,
    floor: 'first',
    tablesView: 'plan',
    category: 'all',
    query: '',
    offline: false,
    cardDecline: false,
    cashDenied: false,
    fullscreen: false,
    rove: {items: '', categories: ''},
    tableError: false,
    scanError: '',
    payment: null,
    sale: null,
    dialog: null,
    moving: null,
    notice: null,
  }
  let pendingCompletion = null
  let mounted = false
  let unsubscribeLocale = null
  let keyAbort = null
  const stripSize = new ResizeObserver(() => root.style.setProperty('--pos-strip-h', `${strip.offsetHeight}px`))
  const fadeSize = new ResizeObserver(entries => entries.forEach(entry => syncScrollFade(entry.target)))
  // A control that takes focus scrolls clear of the bar stuck to the bottom
  // of the screen (WCAG 2.4.11); shell.css reads the bar's height.
  const syncEndBar = () => {
    const bar = [...work.querySelectorAll('[data-pos-end-bar]')].find(node => node.offsetHeight && getComputedStyle(node).position === 'sticky')
    if (bar) root.style.setProperty('--pos-end-bar', `calc(${bar.offsetHeight}px + var(--ds-space-100))`)
    else root.style.removeProperty('--pos-end-bar')
  }
  const endBarSize = new ResizeObserver(syncEndBar)
  const narrow = window.matchMedia(belowQuery('sm'))
  const POS_DIALOG_POPOVER_CLASS = DATA_MENU_POPOVER_CLASS.replace('z-[120]', 'z-[140]')
  const onPhoneLayoutChange = () => {
    if (state.screen === 'tables') renderWork()
    if (state.dialog?.kind === 'table' || state.dialog?.kind === 'reservation') renderDialog({preserveFocus: true})
  }
  const dialogMore = (actions, className) =>
    narrow.matches
      ? `<details class="data-menu pos-dialog-more ${className} relative inline-flex"><summary class="${DATA_MENU_SUMMARY_CLASS}" aria-label="${esc(t('More actions'))}" title="${esc(t('More actions'))}">${icon('i-dots')}</summary><div class="${POS_DIALOG_POPOVER_CLASS}" role="group">${actions}</div></details>`
      : actions
  // The hover zoom of the customers' photos, for the menu's item photos. One
  // preview at a time, made while this page is active (the popover is shared).
  let imagePreview = null
  const closeImagePreview = () => imagePreview?.close()
  // The floor plan pans and zooms inside its frame; one view is kept across redraws.
  const tableCanvas = createTableCanvas(work)
  const fadePayError = createMessageFade()

  const esc = value => escapeHtml(String(value ?? ''))
  const tr = (key, values = {}) =>
    Object.entries(values).reduce((text, [name, value]) => text.replaceAll(`{${name}}`, String(value)), t(key))
  const trCount = (one, other, count) => tr(count === 1 ? one : other, {count})
  const money = value => formatCurrency(value)
  // Intl writes the sign with a direction mark, so it stays beside the
  // digits in Arabic; the minus sign itself is the typographic one.
  const minus = value => money(-value).replace('-', '−')
  const signed = value => (value < 0 ? minus(-value) : money(value))
  const touchActive = () => inputMode.touch
  const itemById = id => ALL_ITEMS.find(item => item.id === id)
  const pointById = id => points.find(point => point.id === id)
  const currentPoint = () => pointById(state.pointId) || points.find(point => point.status === 'mine')
  const retail = () => currentPoint()?.business === 'retail'
  const catalog = () => (retail() ? POS_RETAIL_ITEMS : POS_ITEMS)
  const categories = () => (retail() ? POS_RETAIL_CATEGORIES : POS_CATEGORIES)
  const vatIncludedFor = current => POS_PRICES_INCLUDE_VAT[pointById(current.pointId)?.business || 'restaurant']
  const order = () => getOrderByNumber(state.orderNumber)
  // An exchange's total is its new items less the refund for what came back.
  const totalsOf = current => {
    const totals = orderTotals(current.lines, {discount: current.discount, vatRate: POS_VAT_RATE, vatIncluded: vatIncludedFor(current)})
    if (!current.returned?.length) return totals
    return exchangeTotals(totals, current.returned.reduce((sum, line) => sum + line.refund, 0), POS_VAT_RATE)
  }
  const pointOrders = () => getOrdersByPoint(state.pointId)
  const pointHeld = () => pointOrders().filter(entry => entry.status === 'hold')
  const hasTables = point => point.orderTypes.includes('dine-in')
  const tableOrder = id =>
    getOrders().find(entry => entry.type === 'dine-in' && entry.table === id && (entry.status === 'open' || entry.status === 'hold'))
  const searchFocus = () => (touchActive() ? null : 'pos-item-search')
  const clock = time =>
    new Date(time).toLocaleTimeString(intlLocale(locale.getLocale?.()), {hour: '2-digit', minute: '2-digit'})
  const shiftClock = hhmm => {
    const [hours, minutes] = hhmm.split(':').map(Number)
    return clock(new Date().setHours(hours, minutes, 0, 0))
  }
  const isoDay = time => new Date(time).toLocaleDateString('en-CA')
  const dialogShell = createDialogShell(t)
  const shiftViews = createShiftViews({t, tr, esc, money, dialogShell, touch: touchActive})
  const moneyViews = createMoneyViews({t, tr, esc, money, dialogShell, optionRow, touch: touchActive})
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
  const announce = message => {
    live.textContent = ''
    requestAnimationFrame(() => (live.textContent = message))
  }

  /* ---------- returns ---------- */

  // Completed returns of a paid order, and how many of a line came back.
  const orderByNumber = number => getOrderByNumber(number)
  const returnsOf = original => getOrders().filter(entry => entry.returnOf === original.number && entry.status === 'return')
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
  // what earlier returns of that order already gave back to each. Money put
  // back on a credit receipt goes to the receipt it came from.
  function refundPlan(current) {
    const original = orderByNumber(current.returnOf)
    const refunded = returnsOf(original).flatMap(entry => (entry.sale.refunds || []).flatMap(refund => refund.covers || refund))
    return refundSplit(Math.max(0, -totalsOf(current).total), original.sale.payments, refunded).flatMap(line =>
      line.method === 'credit' ? creditRestore(line.amount, original.sale.payments, refunded) : line
    )
  }

  // The plan as the cashier chose to give it back. A new credit receipt
  // remembers the methods it stands for, so a later return counts them.
  function chosenRefunds(current, {as, cash, reason, note}) {
    const plan = refundPlan(current)
    if (!plan.length) return []
    if (as === 'credit') return [{method: 'credit', amount: paidAmount(plan), issued: true, covers: plan}]
    return plan.map(line => (line.method === 'cash' && cash === 'later' ? {...line, deferred: {reason, note: note.trim()}} : line))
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
      current.customerId = original.customerId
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
    const created = createOrder({
      pointId: state.pointId,
      type,
      table,
      guests: '2',
    })
    const [walkIn] = getCustomers()
    created.customer = walkIn.name
    created.customerId = walkIn.id
    created.discount = {type: 'percent', value: 0}
    created.sale = null
    created.canceled = null
    Object.assign(state, {orderNumber: created.number, screen: 'order', payment: null, sale: null, tableError: false, scanError: '', category: 'all', query: ''})
  }

  // An order nobody added an item to is not kept when the cashier leaves it.
  // If it seated a booking, the booking goes back on its table. A return
  // the cashier leaves before it is complete is not kept either. An order
  // whose every sent item was cancelled is not dropped: it is cancelled, so
  // the kitchen is told and it stays listed with who and why.
  function dropEmptyOrder() {
    const current = order()
    if (current && current.status === 'open' && !current.returnOf && !current.lines.length && current.voids?.length) {
      const last = current.voids.at(-1)
      cancelOrderStore(current.number, last.reason, last.note, last.by)
      state.orderNumber = null
      return
    }
    if (current && current.status === 'open' && (!current.lines.length || current.returnOf)) {
      dropOrder(current.number)
      if (current.booking && !current.lines.length) tablePlan.find(table => table.id === current.booking.table).reservation = current.booking.reservation
    }
    if (!order()) state.orderNumber = null
  }

  // Leaving the screen, as by the sidebar, with an order whose sent items
  // were all cancelled cancels it too. The cashier comes back to the points.
  function leaveEmptiedOrder() {
    const current = order()
    if (!current || current.status !== 'open' || current.returnOf || current.lines.length || !current.voids?.length) return
    dropEmptyOrder()
    Object.assign(state, {screen: 'points', moving: null, payment: null, sale: null})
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

  const startFocus = () => (state.screen === 'order' ? searchFocus() : 'reserve-new')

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
        sent: 0,
      })
    state.addedLine = key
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
  let scanSession = null
  const restorePaymentScanSnapshot = () => {
    if (scanSession?.payment !== state.payment) return
    state.payment.entry = scanSession.amount
    state.payment.fresh = scanSession.fresh
    const amountInput = root.querySelector('#pos-pay-amount')
    if (amountInput) amountInput.value = scanSession.amount
    if (!refunding()) syncEntry()
  }
  function handleBarcodeCandidate(event) {
    if (!scanSession) scanSession = {
      payment: state.payment,
      amount: state.payment?.entry,
      fresh: state.payment?.fresh,
      creditCode: state.payment?.credit?.code ?? '',
      target: event.target,
      events: [],
    }
    if (scanSession.target === event.target) scanSession.events.push(event)
  }
  function handleBarcodeCandidateAbort() {
    const candidate = scanSession
    scanSession = null
    if (!candidate || candidate.target !== document.activeElement) return
    const text = candidate.events.map(event => event.key).join('')
    if (!text) return
    if (candidate.target.matches?.('input, textarea')) {
      // On a fresh payment amount, the first digit replaces the whole pre-filled value.
      if (candidate.target.id === 'pos-pay-amount' && candidate.payment === state.payment && state.payment?.fresh && /^[0-9٠-٩.٫]/.test(text)) {
        candidate.target.value = text
        candidate.target.dispatchEvent(new Event('input', {bubbles: true}))
        return
      }
      try {
        const start = candidate.target.selectionStart ?? candidate.target.value.length
        const end = candidate.target.selectionEnd ?? start
        candidate.target.setRangeText(text, start, end, 'end')
      } catch {
        candidate.target.value += text
      }
      candidate.target.dispatchEvent(new Event('input', {bubbles: true}))
      return
    }
    for (const event of candidate.events) {
      const replay = new KeyboardEvent('keydown', {
        bubbles: true,
        cancelable: true,
        key: event.key,
        code: event.code,
        shiftKey: event.shiftKey,
        ctrlKey: event.ctrlKey,
        altKey: event.altKey,
        metaKey: event.metaKey,
      })
      Object.defineProperty(replay, '__barcodeReplay', {value: true})
      candidate.target.dispatchEvent(replay)
    }
  }
  function handleBarcodeScan(code) {
    if (!mounted || tour?.isActive() || state.dialog || document.querySelector('#collab-confirm.open')) {
      scanSession = null
      return
    }
    if (state.screen === 'order' && retail()) {
      scanSession = null
      scanBarcode(code)
      return
    }
    if (state.screen === 'payment' && state.payment?.credit && getCreditReceipt(code)) {
      scanSession = null
      setCreditCode(code)
      checkCredit()
      render({focus: paymentFocus()})
      return
    }
    if (state.screen === 'payment' && state.payment) {
      if (state.payment.credit && scanSession?.payment === state.payment) {
        state.payment.credit.code = scanSession.creditCode
        state.payment.credit.found = null
        state.payment.credit.error = ''
      }
      restorePaymentScanSnapshot()
      scanSession = null
      state.payment.error = t('Finish payment or return to the order before scanning a barcode.')
      render({focus: paymentFocus()})
    }
  }


  function scanBarcode(code) {
    const normalized = normalizeBarcode(code)
    const match = barcodes.get(normalized)
    state.query = ''
    state.scanError = ''
    if (!match) {
      state.scanError = tr('No product has the code {code}.', {code: normalized})
      return renderWork({focus: searchFocus()})
    }
    const item = itemById(match.itemId)
    const name = [t(item.name), ...optionLabels(t, item, {color: match.color, size: match.size})].join(' · ')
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
    if (current.lines[index].sent > 0) return askVoid(key, 0)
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

  // A line the kitchen already has cannot just disappear: lowering it below
  // what was sent asks why, and the kitchen is told.
  function askVoid(key, to) {
    state.dialog = {kind: 'void', key, to, reason: '', note: ''}
    renderDialog()
  }

  const voidReady = () => Boolean(state.dialog?.reason) && (state.dialog.reason !== 'other' || Boolean(state.dialog.note.trim()))

  function confirmVoid() {
    if (!voidReady()) return
    const {key, to, reason, note} = state.dialog
    const current = order()
    const index = current.lines.findIndex(line => line.key === key)
    if (index === -1) return closeDialog()
    const line = current.lines[index]
    recordVoid(current.number, {
      itemId: line.itemId,
      qty: line.sent - to,
      reason,
      note: note.trim(),
      by: currentPoint().cashier || POS_CURRENT_CASHIER,
      time: Date.now(),
    })
    if (to === 0) current.lines.splice(index, 1)
    else Object.assign(line, {qty: to, sent: Math.min(line.sent, to)})
    closeDialog()
    toast({tone: 'ok', title: 'Item cancelled', body: t(itemById(line.itemId).name)})
    renderWork(touchActive() ? {} : {focus: 'pos-item-search'})
  }

  // Only what is new goes to the kitchen. A dine-in order needs its table
  // first, so the food has somewhere to go.
  function sendKitchen() {
    const current = order()
    if (state.screen !== 'order' || !current || retail() || current.returnOf || !unsentUnits(current)) return
    if (current.type === 'dine-in' && !current.table) {
      state.tableError = true
      return renderWork({focus: 'pos-table'})
    }
    const units = sendToKitchenStore(current.number)
    toast({tone: 'ok', title: 'Sent to the kitchen', body: `${tr('Order #{number}', {number: current.number})} · ${trCount('{count} item', '{count} items', units)}`})
    renderWork(touchActive() ? {} : {focus: 'pos-item-search'})
  }

  function changeQuantity(key, delta) {
    const line = order().lines.find(entry => entry.key === key)
    if (!line) return
    if (line.qty + delta <= 0) return removeLine(key)
    if (delta < 0 && line.qty + delta < (line.sent || 0)) return askVoid(key, line.qty + delta)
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
    if (point.status === 'mine') return activeShift(id)?.closing ? openCloseDialog(id) : enterPoint(id)
    const readiness = pointReadiness(point)
    if (!readiness.canOpen) {
      toast({tone: 'bad', title: 'This POS point cannot be opened', body: readiness.issues.map(issue => `${t(issue.label)} ${t(issue.fix)}`).join(' ')})
      return
    }
    const counted = point.openingCount
    const own = openShiftOf(POS_CURRENT_CASHIER)
    if (own) return offerToClose(own)
    offerPin(() => {
      if (!mounted || state.dialog) return
      state.dialog = {kind: 'open-shift', pointId: id, step: counted === undefined ? 'count' : 'result', entry: counted === undefined ? '' : String(counted), note: ''}
      renderDialog()
    })
  }

  function enterPoint(id) {
    state.pointId = id
    state.orderNumber = null
    goStart()
    render({focus: startFocus()})
  }

  /* ---------- shifts ---------- */

  const previousCount = point => lastCount(point.id, point.lastCount)
  // A cashier holds one open shift, so starting at another point offers to
  // close it.
  async function offerToClose(shift) {
    const closing = Boolean(shift.closing)
    const ok = await confirm({
      title: 'You already have an open shift',
      body: tr(closing ? 'Finish closing your shift at {point} before you start another.' : 'Close your shift at {point} before you start another.', {point: t(pointById(shift.pointId).name)}),
      confirmLabel: closing ? 'Finish closing' : 'Close shift',
    })
    if (ok && mounted && !state.dialog) openCloseDialog(shift.pointId)
  }
  const countingDialog = () => ['open-shift', 'close-shift'].includes(state.dialog?.kind) && state.dialog.step === 'count'
  const transferText = entry => {
    const transfer = entry.transfers?.at(-1)
    return transfer ? tr('Transferred by {name} at {time}', {name: transfer.by, time: clock(transfer.time)}) : ''
  }

  function unpaidRow(entry) {
    const status = POS_ORDER_STATUSES[entry.status]
    const place = entry.type === 'dine-in' ? (entry.table ? tr('Table {table}', {table: entry.table}) : t('No table yet')) : t(entry.customer)
    return {
      number: entry.number,
      title: tr('Order #{number}', {number: entry.number}),
      status: t(status.label),
      tone: status.tone,
      detail: [t(POS_ORDER_TYPES.find(type => type.id === entry.type).label), place, clock(entry.time)].join(' · '),
      transfer: transferText(entry),
      total: money(totalsOf(entry).total),
    }
  }

  // A confirmed opening count that differs from the last closing one needs a
  // note; a matching one starts the shift at once.
  function confirmOpening() {
    const dialog = state.dialog
    if (dialog.entry === '') return
    const point = pointById(dialog.pointId)
    const counted = Number(dialog.entry)
    if (!round(counted - previousCount(point))) return startShift()
    point.openingCount = counted
    dialog.step = 'result'
    renderDialog()
  }

  function startShift() {
    const {pointId, entry, note} = state.dialog
    const point = pointById(pointId)
    const opened = openShift({pointId, cashier: POS_CURRENT_CASHIER, counted: Number(entry), previous: previousCount(point), note, offline: state.offline})
    if (!opened) return
    delete point.openingCount
    Object.assign(point, {status: 'mine', cashier: POS_CURRENT_CASHIER, shiftStart: new Date().toTimeString().slice(0, 5)})
    state.notice = null
    closeDialog()
    toast({tone: 'ok', title: 'Shift started', body: t(point.name)})
    const received = receiveTransfers(pointId)
    enterPoint(pointId)
    if (!received.length) return
    state.dialog = {kind: 'handover', numbers: received.map(entry => entry.number)}
    renderDialog()
  }

  const paymentsTaken = () => state.screen === 'payment' && state.payment.payments.length > 0
  const warnPaymentsTaken = () => toast({tone: 'bad', title: 'Payments were taken. Finish or remove them first.'})

  function openCloseDialog(pointId) {
    if (paymentsTaken()) return warnPaymentsTaken()
    const shift = activeShift(pointId)
    if (!shift) return
    const current = order()
    if (!shift.closing && current?.pointId === pointId && current.status === 'open' && current.returnOf) {
      toast({tone: 'bad', title: 'Finish or cancel the return first', body: 'Then close the shift.'})
      return
    }
    const step = shift.closing ? 'result' : getPendingOrders(pointId).length ? 'orders' : 'count'
    state.dialog = {kind: 'close-shift', pointId, step, entry: '', note: '', transfer: []}
    renderDialog()
  }

  function shiftStep(step, changes = {}) {
    Object.assign(state.dialog, {step}, changes)
    renderDialog()
  }

  // Confirming locks the count, hands the unpaid orders over and stops
  // selling at the point, so what the drawer should hold no longer moves.
  function confirmClosingCount() {
    const dialog = state.dialog
    const point = pointById(dialog.pointId)
    dropEmptyOrder()
    if (!confirmCount(point.id, {counted: Number(dialog.entry), offline: state.offline, transferred: dialog.transfer})) return
    transferOrders(dialog.transfer, {by: point.cashier})
    Object.assign(state, {screen: 'points', orderNumber: null, payment: null, sale: null, moving: null})
    dialog.step = 'result'
    render()
    renderDialog()
  }

  function finishClose() {
    const {pointId, note} = state.dialog
    const closed = closeShift(pointId, {note})
    if (!closed) return
    Object.assign(pointById(pointId), {status: 'available', cashier: '', shiftStart: ''})
    if (state.pointId === pointId) state.pointId = null
    state.notice = {pointId, counted: closed.closing.counted, transferred: closed.transferred.length}
    state.screen = 'points'
    closeDialog()
    render({focus: 'dismiss-notice'})
  }

  function openUnpaidOrder(number) {
    const pointId = state.dialog.pointId || state.pointId
    closeDialog()
    if (state.pointId !== pointId) Object.assign(state, {pointId, orderNumber: null})
    openOrderFromList(number)
  }

  function pressShiftKey(key) {
    setCount(typeAmount(state.dialog.entry, key))
  }

  function setCount(entry) {
    state.dialog.entry = entry
    const amount = dialogHost.querySelector('[data-shift-amount]')
    if (!amount.matches('input')) amount.textContent = entry === '' ? '—' : money(Number(entry))
    else if (amount.value !== entry) amount.value = entry
    dialogHost.querySelector('[data-action="shift-open-confirm"], [data-action="shift-review"]').disabled = entry === ''
  }

  // Closing a shift dialog part way changes what the point's card offers.
  function dismissDialog() {
    const dialog = state.dialog
    closeDialog()
    if (!['open-shift', 'close-shift'].includes(dialog?.kind) || state.screen !== 'points') return
    render()
    const closeButton = dialog.kind === 'close-shift' && root.querySelector(`[data-action="close-shift"][data-id="${CSS.escape(dialog.pointId)}"]`)
    ;(closeButton || root.querySelector(`.lbtn[data-list-open-record="${CSS.escape(dialog.pointId)}"]`))?.focus()
  }

  function openMenu() {
    const current = order()
    if (current && (current.status === 'open' || current.status === 'hold')) {
      current.status = 'open'
      Object.assign(state, {screen: 'order', payment: null, sale: null})
    } else startOrder(currentPoint().orderTypes[0])
    render({focus: searchFocus()})
  }

  function selectSection(section) {
    state.moving = null
    if (section === 'order') return openMenu()
    dropEmptyOrder()
    state.payment = null
    state.screen = section
    render({focus: null})
  }

  // A table with an order, or one waiting to be cleaned, shows its details
  // first, and a reserved table shows its booking. A free table starts an
  // order, or seats the current dine-in order that has no table yet.
  function chooseTable(id) {
    if (state.moving) return moveOrderTo(id)
    const table = tablePlan.find(entry => entry.id === id)
    if (tableOrder(id) || table.needsCleaning) {
      state.dialog = {kind: 'table', table: id}
      return renderDialog()
    }
    if (table.reservation && bookingPhase(table.reservation.time) !== 'later') return openReservation(id)
    seatAt(id)
  }

  function openTableOrder() {
    const existing = tableOrder(state.dialog.table)
    closeDialog()
    dropEmptyOrder()
    existing.status = 'open'
    Object.assign(state, {orderNumber: existing.number, screen: 'order', tableError: false, scanError: ''})
    render({focus: searchFocus()})
  }

  // Cancelling a move started here comes back to the tables, not to the order.
  function moveTableOrder() {
    const {number} = tableOrder(state.dialog.table)
    closeDialog()
    dropEmptyOrder()
    const back = {orderNumber: state.orderNumber}
    state.orderNumber = number
    startMove(back)
  }

  // A table that needs cleaning is marked clean first; the next tap seats guests.
  function markClean(id) {
    tablePlan.find(entry => entry.id === id).needsCleaning = false
    toast({tone: 'ok', title: tr('{table} is clean', {table: id})})
    renderWork({focus: `table-${id}`})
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
    if (customer) Object.assign(seated, {customer, customerId: undefined, guests})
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

  // The bill for the table is printed before the guests pay. The tables screen
  // shows it until an item is added or removed.
  function printBill(current = order()) {
    if (!current?.lines.length) return
    current.billPrintedTotal = totalsOf(current).total
    toast({tone: 'info', title: tr('Bill sent to the printer for {table}', {table: current.table})})
    if (state.dialog?.kind !== 'table') return state.screen === 'tables' ? renderWork({focus: `table-${current.table}`}) : render({focus: 'print-bill'})
    renderWork()
    renderDialog()
    dialogHost.querySelector(narrow.matches ? '.pos-dialog-more > summary' : '[data-action="table-print"]')?.focus()
  }

  function holdOrder() {
    const current = order()
    if (!current.lines.length) return
    holdOrderStore(current.number)
    toast({tone: 'ok', title: 'Order held', body: tr('Order #{number}', {number: current.number})})
    goStart()
    render({focus: startFocus()})
  }

  function resumeOrder(number) {
    const resumed = getOrders().find(entry => entry.number === number && entry.status === 'hold')
    if (!resumed) return
    const current = order()
    if (current?.status === 'open' && current.lines.length && !current.returnOf) holdOrderStore(current.number)
    dropEmptyOrder()
    resumeOrderStore(resumed.number)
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

  // The board's cancel dialog names its order; the order screen's is the current one.
  const cancelTarget = () => (state.dialog.number ? getOrderByNumber(state.dialog.number) : order())

  function confirmCancel() {
    const {reason, note, number} = state.dialog
    if (!cancelReady()) return
    const current = cancelTarget()
    cancelOrderStore(current.number, reason, note.trim(), currentPoint().cashier || POS_CURRENT_CASHIER)
    closeDialog()
    toast({tone: 'ok', title: 'Order cancelled'})
    if (number) return leaveOnBoard(number)
    goStart()
    render({focus: startFocus()})
  }

  const cancelReady = () => Boolean(state.dialog?.reason) && (state.dialog.reason !== 'other' || Boolean(state.dialog.note.trim()))

  /* ---------- board moves ---------- */

  // Why a board card cannot move to a status, or '' when it can.
  function moveRefusal(entry, to) {
    if (entry.returnOf && entry.status === 'open' && to !== 'paid') return t('Finish or cancel this return on its screen first.')
    if (entry.status === 'canceled') return t('A cancelled order cannot be reopened.')
    if (entry.status === 'return') return t('A completed return cannot be changed.')
    if (entry.status === 'paid') {
      if (to !== 'return') return t('A paid order cannot change status.')
      return pointById(entry.pointId)?.business === 'retail' ? returnBlocked(entry) : t('Returns are only taken at a retail point.')
    }
    if (to === 'return') return t('Only a paid order can be returned.')
    if (to === 'paid' && entry.type === 'dine-in' && !entry.table) return t('Choose a table for this order before payment.')
    return ''
  }

  // A move runs what the matching button runs. The status changes only when
  // that step is confirmed, so closing it leaves the card where it was.
  function moveOrder(number, to) {
    const entry = getOrderByNumber(number)
    if (!entry || entry.status === to) return
    const reason = moveRefusal(entry, to)
    if (reason) return refuseMove(entry, to, reason)
    if (to === 'return') return openReturnDialog(number)
    if (to === 'paid') return payFromBoard(entry)
    if (to === 'canceled') {
      state.dialog = {kind: 'cancel', reason: '', note: '', number}
      return renderDialog()
    }
    if (to === 'hold') {
      holdOrderStore(number)
      toast({tone: 'ok', title: 'Order held', body: tr('Order #{number}', {number})})
      return leaveOnBoard(number)
    }
    resumeOrderStore(number)
    toast({tone: 'ok', title: 'Order resumed', body: tr('Order #{number}', {number})})
    render()
  }

  // A held or cancelled order is no longer the one the Order tab opens.
  function leaveOnBoard(number) {
    if (state.orderNumber === number) state.orderNumber = null
    render()
  }

  function refuseMove(entry, to, reason) {
    animateKanbanDropRefusal(root, entry.number, to)
    const columns = DATA_LIST_CONFIG.posOrders.filters.filter(filter => filter.key !== 'all')
    const label = key => t(columns.find(column => column.key === key).label)
    showMoveBlocked({
      body: tr('Order #{number} is {from} and cannot move to {to}. {reason}', {number: entry.number, from: label(entry.status), to: label(to), reason}),
      allowed: columns
        .filter(column => column.key !== entry.status && !moveRefusal(entry, column.key))
        .map(column => ({tone: column.tone, label: t(column.label)})),
    })
  }

  // Payment sends unsent items to the kitchen, which cannot be taken back, so
  // the cashier agrees to that first.
  async function payFromBoard(entry) {
    const unsent = retail() ? 0 : unsentUnits(entry)
    if (unsent) {
      const ok = await confirm({
        title: 'Send items to the kitchen?',
        body: tr('New items not yet sent: {count}. They go to the kitchen when you continue to payment.', {count: unsent}),
        confirmLabel: 'Continue to payment',
      })
      if (!ok || !mounted || state.screen !== 'orders') return
    }
    const board = {orderNumber: state.orderNumber, held: entry.status === 'hold'}
    entry.status = 'open'
    Object.assign(state, {orderNumber: entry.number, screen: 'order', sale: null, tableError: false, scanError: ''})
    goToPayment(board)
  }

  // Leaving payment goes back to where it was opened from. The order keeps its
  // status, so leaving a payment opened from the board cancels the move.
  function backFromPayment() {
    const {board} = state.payment
    state.payment = null
    if (!board) {
      state.screen = 'order'
      return render({focus: 'pay'})
    }
    if (board.held) order().status = 'hold'
    Object.assign(state, {screen: 'orders', orderNumber: board.orderNumber})
    render()
  }

  // Moving an order reuses the tables screen: only free tables can be
  // chosen, a reserved one asks first, and the cashier lands back on the
  // order.
  function startMove(back = null) {
    const current = order()
    if (!current?.table) return
    state.moveBack = back
    state.moving = current.number
    state.floor = tablePlan.find(table => table.id === current.table)?.floor || state.floor
    state.screen = 'tables'
    render({focus: 'move-cancel'})
  }

  function cancelMove() {
    if (state.moveBack) {
      const from = orders.find(entry => entry.number === state.moving)?.table
      Object.assign(state, {moving: null, orderNumber: state.moveBack.orderNumber, moveBack: null})
      return render({focus: `table-${from}`})
    }
    state.moving = null
    state.screen = 'order'
    render({focus: 'move-table'})
  }

  async function moveOrderTo(id) {
    const moving = orders.find(entry => entry.number === state.moving)
    const table = tablePlan.find(entry => entry.id === id)
    if (!moving || !table || tableOrder(id) || table.needsCleaning) return
    if (table.reservation && bookingPhase(table.reservation.time) !== 'later') {
      const ok = await confirm({
        title: 'Table reserved',
        body: tr('{table} is reserved at {time}. Move the order here anyway?', {table: id, time: table.reservation.time}),
        confirmLabel: 'Move here',
      })
      if (!ok) return
    }
    const from = moving.table
    moving.table = id
    moving.status = 'open'
    // A move started on a table stays on the tables.
    const back = state.moveBack
    Object.assign(state, back ? {orderNumber: back.orderNumber, moveBack: null} : {orderNumber: moving.number, screen: 'order'}, {moving: null, tableError: false, scanError: ''})
    toast({tone: 'ok', title: tr('Order #{number} moved from {from} to {to}', {number: moving.number, from, to: id})})
    render({focus: back ? `table-${id}` : 'move-table'})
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
  function seatReservation(arrived, id = state.dialog.table) {
    const table = tablePlan.find(entry => entry.id === id)
    const booking = table.reservation
    closeDialog()
    if (arrived) table.reservation = null
    const seated = seatAt(table.id, arrived ? {customer: booking.name, guests: booking.guests} : {})
    if (arrived && !seated.lines.length) seated.booking = {table: table.id, reservation: booking}
  }

  // The Reservations screen hands over to the tables of a dine-in point: the
  // one the cashier is selling at, else their own. A payment already taken
  // keeps the cashier on it.
  function enterTables() {
    if (paymentsTaken()) {
      render()
      warnPaymentsTaken()
      return false
    }
    const point = [currentPoint(), ...points].find(entry => entry?.status === 'mine' && hasTables(entry) && !activeShift(entry.id)?.closing)
    dropEmptyOrder()
    if (!point) {
      Object.assign(state, {screen: 'points', orderNumber: null, payment: null, sale: null, moving: null})
      render()
      toast({tone: 'bad', title: 'No open shift at a dine-in point', body: 'Start a shift at a dine-in point, then try again.'})
      return false
    }
    if (state.pointId !== point.id) state.orderNumber = null
    Object.assign(state, {pointId: point.id, screen: 'tables', moving: null, payment: null, sale: null})
    return true
  }

  function showTables() {
    if (enterTables()) render({focus: 'reserve-new'})
  }

  // The booked guests get an order of their own, never one the cashier had
  // open without a table.
  function seatArrivingGuests(id) {
    if (!enterTables()) return
    state.orderNumber = null
    state.floor = tablePlan.find(entry => entry.id === id).floor
    seatReservation(true, id)
  }

  function cancelReservation() {
    const table = tablePlan.find(entry => entry.id === state.dialog.table)
    const line = bookingLine(table.id, table.reservation)
    table.reservation = null
    closeDialog()
    toast({tone: 'ok', title: 'Reservation cancelled', body: line})
    renderWork({focus: `table-${table.id}`})
  }

  function goToPayment(board = null) {
    const current = order()
    if (state.screen !== 'order' || !(current?.lines.length || current?.returned?.length)) return
    if (current.type === 'dine-in' && !current.table) {
      state.tableError = true
      renderWork({focus: 'pos-table'})
      return
    }
    if (!retail() && !current.returnOf) sendToKitchenStore(current.number)
    state.payment = {board, method: 'cash', entry: '', fresh: false, payments: [], error: '', credit: null, refund: {as: 'original', cash: 'now', reason: '', note: ''}}
    prefillAmount()
    state.screen = 'payment'
    render({focus: paymentFocus()})
  }

  /* ---------- payment ---------- */

  // Touch lands on Take; a keyboard lands in the amount, or in the code of a
  // credit receipt until it is checked.
  const paymentFocus = () => {
    if (refunding()) return 'pos-pay-take'
    if (state.payment?.method !== 'credit') return touchActive() ? 'pos-pay-take' : 'pos-pay-amount'
    return touchActive() || state.payment.credit.found ? 'pos-pay-take' : 'pos-credit-code'
  }
  const paymentRemaining = () => remainingAmount(totalsOf(order()).total, state.payment.payments)
  // The amount starts at all that is still due. While it is fresh, the first
  // digit replaces it.
  const prefillAmount = () => {
    const due = paymentRemaining()
    Object.assign(state.payment, {entry: Number.isInteger(due) ? String(due) : due.toFixed(2), fresh: true})
  }
  // A return or an even exchange is settled by a refund, not a payment.
  const refunding = () => Boolean(order()?.returnOf) && totalsOf(order()).total <= 0
  // Offline, money cannot go back to a card, a wallet or an earlier credit
  // receipt. Cash and a new receipt can still be given.
  const refundBlocked = lines => state.offline && lines.some(entry => entry.method !== 'cash' && !entry.issued)
  const refundReady = (lines, {reason, note}) =>
    !lines.some(entry => entry.deferred) || (Boolean(reason) && (reason !== 'other' || Boolean(note.trim())))

  function completeRefund() {
    const {refund} = state.payment
    const lines = chosenRefunds(order(), refund)
    if (refundBlocked(lines) || !refundReady(lines, refund)) return
    finishSale(lines)
  }

  // Why a method cannot take money: a missing setup, or no connection.
  const setupBlocks = () => pointReadiness(pointById(order().pointId)).blockedMethods
  const methodBlocked = method => (method !== 'cash' && state.offline) || Boolean(setupBlocks()[method])

  function selectMethod(method) {
    if (methodBlocked(method)) return
    state.payment.method = method
    state.payment.error = ''
    state.payment.credit = method === 'credit' ? {code: '', found: null, error: ''} : null
    prefillAmount()
    renderWork({focus: touchActive() ? `pos-method-${method}` : paymentFocus()})
  }

  /* ---------- paying with a credit receipt ---------- */

  // What a receipt still holds, less what this payment already took from it.
  const creditLeft = code =>
    round((getCreditReceipt(code)?.balance || 0) - paidAmount(state.payment.payments.filter(entry => entry.code === code)))

  const setCreditCode = code => Object.assign(state.payment.credit, {code: cleanCreditCode(code), found: null, error: ''})

  const pressCreditKey = key => setCreditCode(key === 'back' ? state.payment.credit.code.slice(0, -1) : state.payment.credit.code + key)

  function clearCredit() {
    setCreditCode('')
    renderWork({focus: touchActive() ? 'pos-method-credit' : 'pos-credit-code'})
  }

  function checkCredit() {
    const credit = state.payment.credit
    if (credit.code.length < CREDIT_CODE_LENGTH) return
    if (!getCreditReceipt(credit.code)) credit.error = tr('No credit receipt has the code {code}.', {code: credit.code})
    else if (!(creditLeft(credit.code) > 0)) credit.error = t('This credit receipt has no money left.')
    else Object.assign(credit, {found: credit.code, error: ''})
  }

  // The first press checks the code and shows its balance; the next uses it.
  function takeCredit() {
    const payment = state.payment
    const {found} = payment.credit
    if (!found) return checkCredit()
    const amount = Math.min(creditLeft(found), paymentRemaining())
    if (methodBlocked('credit') || !(amount > 0)) return
    payment.payments.push({method: 'credit', amount, tendered: amount, change: 0, code: found})
    if (!(paymentRemaining() > 0)) return finishSale()
    announce(tr('{amount} paid. {remaining} remaining.', {amount: money(amount), remaining: money(paymentRemaining())}))
    Object.assign(payment, {method: 'cash', credit: null})
    prefillAmount()
  }

  // The prototype's scanner: receipts with money left, in turn.
  function simulateCreditScan() {
    const receipts = getCreditReceipts().filter(receipt => receipt.balance > 0)
    if (state.screen !== 'payment' || state.dialog || !retail() || refunding() || methodBlocked('credit') || !receipts.length) {
      toast({tone: 'info', title: 'Open a retail point’s payment screen to scan a credit receipt'})
      return
    }
    selectMethod('credit')
    setCreditCode(receipts[creditIndex++ % receipts.length].code)
    checkCredit()
    renderWork({focus: 'pos-pay-take'})
  }

  function pressKey(key) {
    const {entry, fresh} = state.payment
    Object.assign(state.payment, {entry: typeAmount(fresh ? '' : entry, key), fresh: false, error: ''})
  }

  function quickAmount(value) {
    state.payment.error = ''
    if (value === 'full') return prefillAmount()
    Object.assign(state.payment, {entry: value, fresh: true})
  }

  function takePaymentNow() {
    const payment = state.payment
    if (payment.method === 'credit') return takeCredit()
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
    if (paymentRemaining() > 0) {
      announce(tr('{amount} paid. {remaining} remaining.', {amount: money(result.applied), remaining: money(paymentRemaining())}))
      prefillAmount()
      return
    }
    finishSale()
  }

  // A taken payment can be removed before the sale completes. Cash goes back
  // from the drawer, and a credit receipt keeps its money, both with Undo. A
  // card or e-wallet payment leaves only after the cashier says the machine
  // cancelled it, and the order keeps who and when.
  async function removePayment(index) {
    const payment = state.payment
    const current = order()
    const entry = payment.payments[index]
    if (!entry) return
    const machine = MACHINE_METHODS.includes(entry.method)
    if (machine) {
      const ok = await confirm({
        title: 'Was this payment cancelled on the machine?',
        body: tr('Remove the {method} payment of {amount} only if the machine shows it as cancelled. Your name and the time are recorded.', {method: t(METHODS.find(method => method.id === entry.method).label), amount: money(entry.amount)}),
        confirmLabel: 'Yes, remove it',
        cancelLabel: 'Keep payment',
        tone: 'danger',
      })
      if (!ok || state.payment !== payment || !payment.payments.includes(entry)) return
      current.removedPayments = [...(current.removedPayments || []), {method: entry.method, amount: entry.amount, by: currentPoint().cashier, time: Date.now()}]
    }
    const at = payment.payments.indexOf(entry)
    payment.payments.splice(at, 1)
    payment.error = ''
    prefillAmount()
    render({focus: `pos-method-${payment.method}`})
    if (machine) return
    const cash = entry.method === 'cash'
    toast({
      tone: 'info',
      title: cash ? 'Cash payment removed' : 'Credit receipt payment removed',
      body: tr(cash ? 'Give {amount} back from the drawer.' : '{amount} stays on the receipt.', {amount: money(entry.amount)}),
      action: 'Undo',
      onAction: () => {
        if (state.payment !== payment || state.screen !== 'payment' || paymentRemaining() < entry.amount || (!cash && (methodBlocked('credit') || creditLeft(entry.code) < entry.amount))) {
          toast({tone: 'bad', title: 'The payment was not restored', body: 'Take it again if the order still needs it.'})
          return
        }
        payment.payments.splice(Math.min(at, payment.payments.length), 0, entry)
        prefillAmount()
        render()
      },
    })
  }

  // A refund paid later is listed for payment, a new credit receipt gets its
  // code, and money returned to an earlier receipt goes back on it.
  function settleRefunds(current, refunds, {pointId, by, time}) {
    for (const entry of refunds) {
      if (entry.deferred)
        deferRefund({number: current.number, original: current.returnOf, customer: current.customer, pointId, amount: entry.amount, ...entry.deferred, by, time})
      else if (entry.issued) entry.code = issueCreditReceipt({amount: entry.amount, number: current.number, time}).code
      else if (entry.method === 'credit') restoreCreditReceipt(entry.code, entry.amount)
    }
  }

  // Ends a sale, or a return: payments go into the drawer and cash given back
  // comes out of it; sold items leave the stock and returned ones come back
  // to it unless they are damaged.
  function finishSale(refunds = []) {
    const current = order()
    const point = currentPoint()
    const payments = state.payment.payments
    const cash = payments.filter(entry => entry.method === 'cash')
    const cashOut = paidAmount(refunds.filter(entry => entry.method === 'cash' && !entry.deferred))
    const by = point.cashier || POS_CURRENT_CASHIER
    const time = Date.now()
    const methods = Object.fromEntries(
      NON_CASH_METHODS.map(id => [id, round(paidAmount(payments.filter(entry => entry.method === id)) - paidAmount(refunds.filter(entry => entry.method === id && !entry.deferred && !entry.issued)))])
    )
    recordCash(point.id, {received: paidAmount(cash), refunded: cashOut, offline: state.offline, methods})
    if (state.offline) point.unsynced += 1
    settleRefunds(current, refunds, {pointId: point.id, by, time})
    payments.filter(entry => entry.method === 'credit').forEach(entry => spendCreditReceipt(entry.code, entry.amount))
    state.sale = {
      order: current,
      totals: totalsOf(current),
      payments,
      refunds,
      change: round(cash.reduce((sum, entry) => sum + entry.change, 0)),
      offline: state.offline,
      time,
      by,
    }
    completeOrder(current.number, state.sale)
    // A paid table is not free until it has been cleaned.
    const paidTable = current.type === 'dine-in' && !current.returnOf && tablePlan.find(entry => entry.id === current.table)
    if (paidTable) paidTable.needsCleaning = true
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
    // The done screen says a payment completed; only screen readers need more.
    if (!current.returnOf) {
      pendingCompletion = state.sale
      announce(t('Payment complete'))
    }
    else toast({tone: 'ok', title: returnDoneTitle(current, refunds)})
  }

  // "Return saved" when the customer left with nothing yet.
  function returnDoneTitle(current, refunds) {
    if (current.lines.length || !refunds.length) return 'Exchange complete'
    return refunds.every(entry => entry.deferred) ? 'Return saved' : 'Refund complete'
  }

  function setOffline(offline) {
    state.offline = offline
    const point = currentPoint()
    const sent = []
    if (!offline && point?.unsynced) {
      sent.push(trCount('{count} order', '{count} orders', point.unsynced))
      point.unsynced = 0
    }
    const synced = offline ? 0 : syncShifts()
    if (synced) sent.push(trCount('{count} shift', '{count} shifts', synced))
    const added = offline ? 0 : syncCustomers()
    if (added) sent.push(trCount('{count} customer', '{count} customers', added))
    if (sent.length) toast({tone: 'ok', title: 'Synced with the server', body: sent.join(' · ')})
    if (offline && state.payment && state.payment.method !== 'cash') {
      Object.assign(state.payment, {method: 'cash', credit: null})
      prefillAmount()
    }
    render()
    if (['close-shift', 'open-shift', 'cash', 'customer'].includes(state.dialog?.kind)) renderDialog()
  }

  /* ---------- cash in and out of the drawer ---------- */

  function openCashDialog() {
    const shift = openShiftOf(POS_CURRENT_CASHIER)
    if (!shift || shift.closing || state.cashDenied) return
    state.dialog = {kind: 'cash', pointId: shift.pointId, type: 'in', entry: '', reason: '', note: ''}
    renderDialog()
    dialogHost.querySelector('[data-cash-amount], #pos-cash-amount').focus()
  }

  const cashReady = () => {
    const {entry, reason, note} = state.dialog
    return Number(entry) > 0 && Boolean(reason) && (reason !== 'other' || Boolean(note.trim()))
  }
  const syncCashSave = () => (dialogHost.querySelector('#pos-cash-save').disabled = !cashReady())

  function setCashEntry(entry) {
    state.dialog.entry = entry
    const amount = dialogHost.querySelector('[data-cash-amount], #pos-cash-amount')
    if (!amount.matches('input')) amount.textContent = entry === '' ? '—' : money(Number(entry))
    else if (amount.value !== entry) amount.value = entry
    syncCashSave()
  }

  const pressCashKey = key => setCashEntry(typeAmount(state.dialog.entry, key))

  function saveCash() {
    if (!cashReady() || state.cashDenied) return
    const {pointId, type, entry, reason, note} = state.dialog
    const movement = moveCash(pointId, {type, amount: Number(entry), reason, note, by: POS_CURRENT_CASHIER, offline: state.offline})
    if (!movement) return
    closeDialog()
    render({focus: 'more'})
    const why = reason === 'other' ? movement.note : t(POS_CASH_REASONS[type].find(option => option.id === reason).label)
    toast({tone: 'ok', title: type === 'in' ? 'Cash added to the drawer' : 'Cash taken out of the drawer', body: `${money(movement.amount)} · ${why}`})
  }

  // Prototype only: ends the cashier's shift as if the count matched, so
  // another point can be opened without walking through the close.
  function endShiftWithoutCount() {
    const shift = openShiftOf(POS_CURRENT_CASHIER)
    if (!shift) {
      toast({tone: 'info', title: 'You have no open shift'})
      return
    }
    closeDialog()
    const point = pointById(shift.pointId)
    if (order()?.pointId === point.id) dropEmptyOrder()
    if (!shift.closing) {
      const pending = getPendingOrders(point.id).map(entry => entry.number)
      confirmCount(point.id, {counted: Math.max(0, expectedCash(shift)), offline: state.offline, transferred: pending})
      transferOrders(pending, {by: POS_CURRENT_CASHIER})
    }
    closeShift(point.id, {note: shift.closing.difference ? 'Ended from the prototype controls' : ''})
    Object.assign(point, {status: 'available', cashier: '', shiftStart: ''})
    delete point.openingCount
    Object.assign(state, {screen: 'points', pointId: null, orderNumber: null, payment: null, sale: null, moving: null, notice: null})
    render()
    toast({tone: 'ok', title: 'Shift ended', body: t(point.name)})
  }

  /* ---------- customers ---------- */

  function openCustomerDialog() {
    state.dialog = {kind: 'customer', name: '', mobile: ''}
    renderDialog()
    dialogHost.querySelector('#pos-customer-name').focus()
  }

  function pickCustomer(customer) {
    Object.assign(order(), {customer: customer.name, customerId: customer.id})
    closeDialog()
    renderWork({focus: 'pos-customer'})
  }

  // A number already in use is warned about: Enter lands on using that
  // customer, and only the button saves another one.
  function saveCustomer({fromKey = false} = {}) {
    const {name, mobile} = state.dialog
    const checks = [
      ['pos-customer-name', name.trim() ? '' : 'Enter the customer’s name.'],
      ['pos-customer-mobile', validMobile(mobile) ? '' : 'Enter a mobile number of 8 to 15 digits.'],
    ]
    checks.forEach(([id, message]) => setFieldError(dialogHost, id, message))
    const invalid = checks.find(([, message]) => message)
    if (invalid) return dialogHost.querySelector(`#${invalid[0]}`).focus()
    if (fromKey && findByMobile(mobile)) return dialogHost.querySelector('[data-action="customer-use"]').focus()
    const customer = addCustomer({name, mobile, offline: state.offline})
    pickCustomer(customer)
    toast({tone: 'ok', title: 'Customer added', body: customer.name})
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
        <div class="flex flex-wrap items-end gap-2 touch:[&_:is(input,button)]:min-h-11 touch:[&_button]:min-w-11 touch:[&_button]:justify-center">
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
    // The item's photo, large at the top on touch and small beside the title with a mouse.
    // An item without a photo shows none here: an initials banner would add nothing.
    const picture = item.image && itemImagesOn() && readItemDetailImages()
    const hero = picture && touchActive()
      ? `<div class="flex-none overflow-hidden bg-[var(--line-2)] [block-size:180px] max-sm:[block-size:112px]" aria-hidden="true"><img class="block size-full object-cover" src="${esc(item.image)}" alt="" draggable="false"></div>`
      : ''
    const thumb = picture && !touchActive() ? itemPhoto(item, 'size-12 rounded-md') : ''
    return dialogShell({title: esc(t(item.name)), subtitle: esc(subtitle), body, footer, size: 'medium', hero, thumb})
  }

  function heldDialogMarkup() {
    const rows = pointHeld()
      .map(entry => {
        const totals = totalsOf(entry)
        return `<li class="flex flex-wrap items-center gap-3 border-b border-[var(--line-2)] py-2 last:border-b-0">
          <div class="min-w-0 flex-1">
            <p class="m-0 font-semibold text-ink">${esc(tr('Order #{number}', {number: entry.number}))}</p>
            <p class="m-0 text-small text-muted">${esc(trCount('{count} item', '{count} items', totals.count))} · ${esc(t(POS_ORDER_TYPES.find(type => type.id === entry.type).label))} · ${esc(clock(entry.time))}</p>
            ${transferText(entry) ? `<p class="m-0 text-small text-muted">${esc(transferText(entry))}</p>` : ''}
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
      size: 'medium',
    })
  }

  function dialogMarkupFor() {
    return (
      {
        held: heldDialogMarkup,
        cancel: cancelDialogMarkup,
        void: voidDialogMarkup,
        reserve: reserveDialogMarkup,
        reservation: reservationDialogMarkup,
        table: tableDialogMarkup,
        return: returnDialogMarkup,
        'open-shift': () => {
          const point = pointById(state.dialog.pointId)
          return shiftViews.openShiftMarkup(state.dialog, {name: t(point.name), previous: previousCount(point), offline: state.offline})
        },
        'close-shift': () => {
          const {pointId} = state.dialog
          return shiftViews.closeShiftMarkup(state.dialog, {name: t(pointById(pointId).name), shift: activeShift(pointId), rows: getPendingOrders(pointId).map(unpaidRow)})
        },
        handover: () => shiftViews.handoverMarkup(state.dialog.numbers.map(number => unpaidRow(getOrderByNumber(number)))),
        cash: () => moneyViews.cashDialogMarkup(state.dialog, {name: t(pointById(state.dialog.pointId).name), offline: state.offline}),
        customer: () => moneyViews.customerDialogMarkup(state.dialog, {match: findByMobile(state.dialog.mobile), offline: state.offline}),
      }[state.dialog.kind] || itemDialogMarkup
    )
  }

  function renderDialog({preserveFocus = false} = {}) {
    closeImagePreview()
    if (!state.dialog) return
    const old = preserveFocus ? dialogHost.querySelector('.dlg') : null
    const active = old?.contains(document.activeElement) ? document.activeElement : null
    const activeAction = active?.dataset.action
    const activeSummary = active?.matches('summary')
    const markup = dialogMarkupFor()
    dialogHost.innerHTML = markup()
    trapFocus?.(dialogHost.querySelector('.dlg'), old)
    if (state.dialog.kind === 'cash') syncCashSave()
    // A count takes the physical keyboard at once; the review step lands on
    // Count again, so a second Enter never locks a count by accident.
    const start = {count: '[data-shift-amount]', review: '[data-action="shift-recount"]', result: '#pos-shift-note, [data-action="shift-close"]'}[state.dialog.step]
    if (start) dialogHost.querySelector(start)?.focus()
    else if (active) {
      const action = activeSummary ? (state.dialog.kind === 'table' ? 'table-print' : 'reservation-seat') : activeAction
      const target = [...dialogHost.querySelectorAll('[data-action]')].find(node => node.dataset.action === action && !node.closest('details:not([open])') && node.getClientRects().length)
      ;(target || dialogHost.querySelector('.pos-dialog-more > summary') || dialogHost.querySelector('[data-action="dialog-close"]'))?.focus()
    }
  }

  // A language change redraws the open dialog in place: it stays open and
  // keeps its state and the values typed in it.
  function redrawDialog() {
    if (!state.dialog || !dialogHost.querySelector('.dlg')) return
    closeImagePreview()
    redrawDialogIn(dialogHost, dialogMarkupFor()(), trapFocus)
    if (state.dialog.kind === 'cash') syncCashSave()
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
      size: 'medium',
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
    const current = cancelTarget()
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

  function voidDialogMarkup() {
    const dialog = state.dialog
    const line = order().lines.find(entry => entry.key === dialog.key)
    const other = dialog.reason === 'other'
    const body = `<p class="m-0 text-body text-muted">${esc(t('The kitchen already has this item. It is told what was cancelled and why.'))}</p>
      <fieldset class="m-0 grid gap-2 border-0 p-0"><legend class="${SECTION_TITLE_CLASS}">${esc(t('Reason'))} <span aria-hidden="true" class="text-[color:var(--danger)]">*</span></legend>${POS_CANCEL_REASONS.map(reason =>
        optionRow({type: 'radio', name: 'pos-void-reason', value: reason.id, checked: reason.id === dialog.reason, label: reason.label})
      ).join('')}</fieldset>
      ${field({id: 'pos-void-note', label: 'Note', required: other, control: textarea({id: 'pos-void-note', value: dialog.note, rows: 2, placeholder: t(other ? 'Say why the item is cancelled' : 'Optional')})})}`
    const footer = `<span class="ms-auto flex gap-2">
        <button type="button" class="lbtn out ${TOUCH}" data-action="dialog-close">${esc(t('Keep item'))}</button>
        <button type="button" class="lbtn pri ${TOUCH}" id="pos-void-confirm" data-action="void-confirm"${voidReady() ? '' : ' disabled'}>${esc(t('Cancel item'))}</button>
      </span>`
    return dialogShell({
      title: esc(t('Cancel this item?')),
      subtitle: esc(tr('{count}× {item} sent to the kitchen', {count: line.sent - dialog.to, item: t(itemById(line.itemId).name)})),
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
    const body = `<div class="grid gap-3 touch:[&_:is(input,select)]:min-h-11">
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
    return dialogShell({title: esc(t('New reservation')), subtitle: esc(t('One booking per table for today.')), body, footer, size: 'medium'})
  }

  // What is at a table before anything changes: the order of an occupied one,
  // or the cleaning step of a paid one. An order opened at another point is
  // shown without actions.
  function tableDialogMarkup() {
    const table = tablePlan.find(entry => entry.id === state.dialog.table)
    const tile = tableTile(table)
    const current = tableOrder(table.id)
    const title = esc(tr('Table {table}', {table: table.id}))
    if (!current)
      return dialogShell({
        title,
        subtitle: esc(tile.statusLabel),
        body: `<p class="m-0 text-body text-muted">${esc(t('Paid, not cleaned yet'))} · ${esc(tile.seatsLabel)}</p>`,
        footer: `<button type="button" class="lbtn pri ms-auto ${TOUCH}" data-action="table-clean">${icon('i-spark', 14)}${esc(t('Mark as clean'))}</button>`,
      })
    const elsewhere = current.pointId !== state.pointId
    const facts = [
      ['Seats', tile.seatsLabel],
      ['Open for', tr('{count} min', {count: tile.minutes})],
      ['Waiter', current.waiter],
      ['Customer', current.customer && t(current.customer)],
    ].filter(([, value]) => value)
    const marks = [
      tile.unsent ? ['i-warn', tr('{count} not sent to the kitchen', {count: tile.unsent})] : null,
      tile.billPrinted ? ['i-print', t('Bill printed')] : null,
    ].filter(Boolean)
    const lines = current.lines
      .map(line => {
        const details = lineDetails(line)
        return `<li class="grid grid-cols-[auto_minmax(0,1fr)_auto] gap-2 text-body"><span class="font-semibold tabular-nums">${line.qty}×</span><span class="min-w-0"><span class="block text-ink [overflow-wrap:anywhere]">${esc(t(itemById(line.itemId).name))}</span>${details ? `<span class="block text-small text-muted">${esc(details)}</span>` : ''}${line.note ? `<span class="block text-small text-muted">${esc(tr('Note: {note}', {note: line.note}))}</span>` : ''}</span><span class="tabular-nums">${esc(money(lineTotal(line)))}</span></li>`
      })
      .join('')
    const body = `${elsewhere ? sectionMessage({body: t('This table is open at another POS point'), iconName: 'i-info'}) : ''}
      <dl class="m-0 grid grid-cols-2 gap-x-4 gap-y-2 rounded-lg bg-[var(--line-2)] p-3">${facts
        .map(([label, value]) => `<div class="min-w-0"><dt class="text-small text-muted">${esc(t(label))}</dt><dd class="m-0 text-body font-semibold text-ink [overflow-wrap:anywhere]">${esc(value)}</dd></div>`)
        .join('')}</dl>
      ${marks.length ? `<p class="m-0 flex flex-wrap gap-x-4 gap-y-1 text-small text-muted">${marks.map(([iconName, text]) => `<span class="inline-flex items-center gap-1.5">${icon(iconName, 14)}${esc(text)}</span>`).join('')}</p>` : ''}
      ${current.lines.length ? `<ul class="m-0 grid list-none gap-2 p-0" aria-label="${esc(t('Order items'))}">${lines}</ul>` : `<p class="m-0 text-body text-muted">${esc(t('No items yet'))}</p>`}
      <div class="border-t border-line pt-3 [--tw-border-style:dashed]">${totalsMarkup(totalsOf(current), {size: 'medium', vatIncluded: vatIncludedFor(current)})}</div>`
    const moveAction = current.lines.length ? `<button type="button" class="lbtn out ${TOUCH}" data-action="table-move">${icon('i-location', 14)}${esc(t('Move to another table'))}</button>` : ''
    const printAction = current.lines.length ? `<button type="button" class="lbtn out ${TOUCH}" data-action="table-print">${icon('i-print', 14)}${esc(t('Print bill'))}</button>` : ''
    const openAction = `<button type="button" class="lbtn pri ${TOUCH}" data-action="table-open">${esc(t('Open order'))}</button>`
    const footer = elsewhere
      ? `<button type="button" class="lbtn out ms-auto ${TOUCH}" data-action="dialog-close">${esc(t('Close'))}</button>`
      : narrow.matches
        ? `${current.lines.length ? dialogMore(`${moveAction}${printAction}`, 'table-more') : ''}<span class="ms-auto">${openAction}</span>`
        : `${moveAction}<span class="ms-auto flex flex-wrap gap-2">${printAction}${openAction}</span>`
    return dialogShell({title, subtitle: esc(`${tr('Order #{number}', {number: current.number})} · ${tile.statusLabel}`), body, footer, size: 'medium'})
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
    const cancelAction = `<button type="button" class="lbtn out danger ${TOUCH}" data-action="reservation-cancel">${icon('i-x', 14)}${esc(t('Cancel reservation'))}</button>`
    const seatAction = `<button type="button" class="lbtn out ${TOUCH}" data-action="reservation-seat">${esc(t('Seat other guests'))}</button>`
    const arrivedAction = `<button type="button" class="lbtn pri ${TOUCH}" data-action="reservation-arrived">${esc(t('Guests arrived'))}</button>`
    const footer = narrow.matches
      ? `${dialogMore(`${cancelAction}${seatAction}`, 'reservation-more')}<span class="ms-auto">${arrivedAction}</span>`
      : `${cancelAction}<span class="ms-auto flex flex-wrap gap-2">${seatAction}${arrivedAction}</span>`
    return dialogShell({
      title: esc(tr('Table {table}', {table: table.id})),
      subtitle: esc(tr('Reserved at {time}', {time: booking.time})),
      body,
      footer,
      size: 'medium',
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

  function connectionMarkup() {
    const waiting = currentPoint()?.unsynced || 0
    return `<span class="inline-flex min-w-0 flex-wrap items-center gap-x-1.5" role="status"><span class="sr-only">${esc(t('Connection'))}</span>${
      state.offline
        ? `<span class="badge warn">${esc(t('Offline'))}</span><span class="text-small text-muted">${esc(waiting ? trCount('{count} order waiting to sync', '{count} orders waiting to sync', waiting) : t('Cash only'))}</span>`
        : `<span class="badge ok">${esc(t('Online'))}</span>`
    }</span>`
  }

  // The actions of the strip's "More actions" menu. The point chooser has no
  // strip, so its Manage menu carries only what is not tied to a point: Cash
  // in / out and Full screen belong inside a point. In full screen the top bar is
  // covered, so Lock screen is offered here.
  function posMenuMarkup(selling) {
    const shift = currentPoint()?.shiftStart ? tr('Shift since {time}', {time: shiftClock(currentPoint().shiftStart)}) : ''
    const menuItem = (action, iconName, label, extra = '') =>
      `<button type="button" role="menuitem" class="${TOUCH}" data-action="${action}"${extra}>${icon(iconName, 14)}${esc(t(label))}</button>`
    const phoneLocked = inputMode.locked
    const chosenMode = phoneLocked ? 'touch' : inputMode.preference
    const modeItem = (value, text) => {
      const checked = chosenMode === value
      return `<button type="button" role="menuitemradio" class="${TOUCH}" aria-checked="${checked}" data-action="input-mode" data-value="${value}"${phoneLocked && !checked ? ' disabled' : ''}><span class="flex-1">${esc(t(text))}</span>${checked ? icon('i-check', 13) : ''}</button>`
    }
    // Cash in and out belongs to the cashier's open shift. Without the
    // permission the item stays, and says who can give it.
    const ownShift = openShiftOf(POS_CURRENT_CASHIER)
    const cashItem = !selling || !ownShift || ownShift.closing
      ? ''
      : state.cashDenied
        ? `${menuItem('cash', 'i-cash', 'Cash in / out', ' aria-disabled="true" aria-describedby="pos-cash-denied-reason" data-denied')}<p class="m-0 px-2 pb-1 text-small text-muted" id="pos-cash-denied-reason">${esc(t('Needs your branch manager’s permission'))}</p>`
        : menuItem('cash', 'i-cash', 'Cash in / out')
    const choices = `${modeItem('auto', 'Automatic')}${modeItem('touch', 'Touch')}${modeItem('pointer', 'Mouse and keyboard')}
              ${phoneLocked ? `<p class="m-0 px-2 pb-1 text-small text-muted">${esc(t('A phone always uses touch.'))}</p>` : ''}`
    // Manage styles only its direct children, so there the choices are not wrapped.
    const modes = selling
      ? `<hr>
            <div role="group" aria-label="${esc(t('Input mode'))}">
              <div class="glbl" aria-hidden="true">${esc(t('Input mode'))}</div>
              ${choices}
            </div>`
      : `<div class="data-manage-group-label px-2 pt-1.5 pb-1 text-xs font-bold text-muted">${esc(t('Input mode'))}</div>
            ${choices}`
    return `
            ${selling ? `<div class="glbl sm:hidden">${esc(shift ? `${POS_CURRENT_CASHIER} · ${shift}` : POS_CURRENT_CASHIER)}</div>` : ''}
            ${cashItem}
            ${selling && tour?.isEnabled() ? menuItem('tour', 'i-help', 'Take a tour') : ''}
            ${selling && activeShift(selling.id) ? menuItem('close-shift', 'i-signout', 'Close shift', ` data-id="${esc(selling.id)}"`) : ''}
            ${selling ? `<button type="button" role="menuitem" class="${TOUCH} hide-sm-up" data-action="fullscreen">${icon(state.fullscreen ? 'i-collapse' : 'i-expand', 14)}${esc(t(state.fullscreen ? 'Exit full screen' : 'Full screen'))}</button>` : ''}
            ${state.fullscreen ? menuItem('lock', 'i-lock', 'Lock screen') : ''}
            ${menuItem('settings', 'i-gear', 'Settings')}
            ${modes}`
  }

  function stripMarkup() {
    if (state.screen === 'points') return ''
    const point = currentPoint()
    const selling = pointById(state.pointId)
    const shift = point?.shiftStart ? tr('Shift since {time}', {time: shiftClock(point.shiftStart)}) : ''
    const heldCount = pointHeld().length
    const who = `<span class="font-medium text-ink">${esc(POS_CURRENT_CASHIER)}</span>${shift ? ` · ${esc(shift)}` : ''}`
    const label = text => `<span class="max-sm:sr-only">${esc(t(text))}</span>`
    const tabs = ['tables', 'order', 'orders', 'done'].includes(state.screen) ? sectionsMarkup() : ''
    // Laid out like a record header, with no card: the point as the title
    // with its connection, the cashier and shift under it, the actions at
    // the end, and the sections as tabs on their own line.
    return `<div class="flex flex-col">
      <div class="flex items-center gap-3 max-sm:gap-2${tabs ? ' pb-2' : ''}">
      <button type="button" class="lbtn out min-h-8 min-w-8 justify-center ${TOUCH_ICON}" data-action="points" data-fk="points">${BACK_ICON}<span class="sr-only">${esc(t('POS points'))}</span></button>
      <div class="flex min-w-0 flex-1 flex-col">
        <div class="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5"><h1 class="m-0 truncate text-title font-semibold text-ink max-sm:text-heading">${esc(t(selling.name))}</h1>${connectionMarkup()}</div>
        <p class="m-0 truncate text-small text-muted max-sm:hidden">${who}</p>
      </div>
      <span class="flex flex-none items-center gap-2">
        ${state.screen === 'orders' ? manageMenu({t, context: 'posOrders', compact: true}) : ''}
        <button type="button" class="lbtn out ${TOUCH_ICON}" data-action="held" data-fk="held"${heldCount ? '' : ' disabled'}>${icon('i-clock', 14)}${label('Held orders')}<span class="badge ${heldCount ? 'fix' : 'gray'}">${heldCount}</span></button>
        <button type="button" class="ibtn hide-below-sm ${TOUCH_ICON}" data-action="fullscreen" data-fk="fullscreen" aria-label="${esc(t(state.fullscreen ? 'Exit full screen' : 'Full screen'))}">${icon(state.fullscreen ? 'i-collapse' : 'i-expand', 16)}</button>
        <span class="menu relative inline-flex flex-none">
          <button type="button" class="ibtn ${TOUCH_ICON}" aria-haspopup="menu" aria-expanded="false" aria-label="${esc(t('More actions'))}" data-fk="more">${icon('i-dots', 16)}</button>
          <div class="mlist mend" role="menu" aria-label="${esc(t('More actions'))}">
            ${posMenuMarkup(selling)}
          </div>
        </span>
      </span>
      </div>
      ${tabs ? `<div class="border-b border-line md:-mx-[var(--pos-pad,1rem)] md:px-[var(--pos-pad,1rem)]">${tabs}</div>` : ''}
    </div>`
  }

  /* ---------- POS points ---------- */

  function pointRow(point) {
    const status = POS_POINT_STATUSES[point.status]
    const offline = point.offline || (state.offline && point.status === 'mine')
    const orderTypes = point.orderTypes.map(id => ({id, label: t(POS_ORDER_TYPES.find(type => type.id === id).label)}))
    const readiness = pointReadiness(point)
    const blocked = point.status === 'available' && !readiness.canOpen
    const last = lastClosedShift(point.id)
    const waiting = getShifts()
      .filter(shift => shift.pointId === point.id && shift.closedAt && !shift.clearance)
      .sort((first, second) => first.closedAt - second.closedAt)[0]
    const actionLabel = activeShift(point.id)?.closing
      ? 'Finish closing'
      : point.openingCount !== undefined
        ? 'Finish opening'
        : point.status === 'mine'
          ? 'Continue selling'
          : 'Start selling'
    const clearanceLabel = waiting ? waitingLabel(waiting.closedAt, {t, tr}) : ''
    // The card's shift summary: who sells here and since when, or why nobody does.
    const [shiftLabel, shiftNote] =
      point.status === 'mine'
        ? [t('Your shift'), tr('Since {time}', {time: shiftClock(point.shiftStart)})]
        : point.status === 'in-use'
          ? [point.cashier, tr('Selling since {time}', {time: shiftClock(point.shiftStart)})]
          : point.status === 'closed'
            ? [t('Closed'), t('By a manager')]
            : [t('No open shift'), blocked ? t('Setup needed') : clearanceLabel || t('Ready to start')]
    return {
      ...point,
      name: t(point.name),
      branchLabel: t(POS_BRANCHES.find(branch => branch.id === point.branch).label),
      statusLabel: t(blocked ? 'Not ready' : status.label),
      orderTypes,
      orderTypesLabel: orderTypes.map(type => type.label).join(', '),
      lastClosing: formatDate(last ? isoDay(last.closedAt) : point.lastClosing),
      issues: readiness.issues.map(issue => ({label: t(issue.label), fix: t(issue.fix)})),
      setupLabel: readiness.issues.map(issue => t(issue.label)).join(' ') || '—',
      blocked,
      actionLabel: t(actionLabel),
      clearanceLabel,
      shiftLabel,
      shiftNote,
      offline,
      // The row menu: what the card's button and the "Continue at" banner already offer.
      menu: !blocked && (point.status === 'available' || point.status === 'mine')
        ? [
            {command: 'open', icon: 'i-next', label: t(actionLabel)},
            ...(point.status === 'mine' && !activeShift(point.id)?.closing ? [{command: 'close-shift', icon: 'i-signout', label: t('Close shift')}] : []),
          ]
        : [],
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
    const closing = mine && activeShift(mine.id)?.closing
    const closed = state.notice
    const notice = closed
      ? `<section class="flex flex-wrap items-center gap-3 rounded-lg border border-line bg-[var(--success-soft-bg)] p-3" role="status">
          <span class="grid size-10 flex-none place-items-center rounded-full bg-surface text-[var(--success)]">${icon('i-check', 18)}</span>
          <div class="min-w-0 flex-1">
            <h2 class="m-0 text-body font-semibold text-ink">${esc(tr('Shift closed at {point}', {point: t(pointById(closed.pointId).name)}))}</h2>
            <p class="m-0 text-small text-muted">${esc(tr('Counted {amount}. Waiting for an accountant’s clearance.', {amount: money(closed.counted)}))}${closed.transferred ? ` ${esc(tr('Orders going to the next shift: {count}', {count: closed.transferred}))}` : ''}</p>
          </div>
          <button type="button" class="ibtn ${TOUCH_ICON}" data-action="dismiss-notice" data-fk="dismiss-notice" aria-label="${esc(t('Dismiss'))}">${icon('i-x', 15)}</button>
        </section>`
      : ''
    const resume = mine
      ? `<section class="flex flex-wrap items-center gap-3 rounded-lg border border-[var(--accent-line)] bg-[var(--accent-soft)] p-3" aria-labelledby="pos-continue-title">
          <span class="grid size-10 flex-none place-items-center rounded-full bg-surface text-accent">${icon('i-clock', 18)}</span>
          <div class="min-w-0 flex-1">
            <h2 class="m-0 text-body font-semibold text-ink" id="pos-continue-title">${esc(tr(closing ? 'Finish closing {point}' : 'Continue at {point}', {point: t(mine.name)}))}</h2>
            <p class="m-0 text-small text-muted">${esc(t(POS_BRANCHES.find(branch => branch.id === mine.branch).label))} · ${esc(closing ? t('The count is confirmed. Selling is stopped.') : `${tr('Your shift since {time}', {time: shiftClock(mine.shiftStart)})}. ${tr('Close your shift at {point} before you start another.', {point: t(mine.name)})}`)}</p>
          </div>
          <div class="flex flex-wrap gap-3 max-sm:w-full max-sm:[&>button]:flex-1 max-sm:[&>button]:justify-center">
            ${tour?.isEnabled() ? `<button type="button" class="lbtn out ${TOUCH}" data-action="tour" data-fk="tour">${esc(t('Take a tour'))}</button>` : ''}
            ${closing ? '' : `<button type="button" class="lbtn out ${TOUCH}" data-action="close-shift" data-id="${esc(mine.id)}" data-fk="close-mine">${esc(t('Close shift'))}</button>`}
            <button type="button" class="lbtn pri ${TOUCH}" data-action="open-point" data-id="${esc(mine.id)}" data-fk="continue">${esc(t(closing ? 'Finish closing' : 'Continue selling'))}</button>
          </div>
        </section>`
      : ''
    return `${pageHead({
        t,
        section: t('POS System Management'),
        title: t('Point of Sale'),
        context: 'pos',
        menuHtml: posMenuMarkup(null),
        actionsHtml: state.offline ? connectionMarkup() : '',
        note: `${t('Where are you selling from?')} ${t('Choose the POS point for this shift. Points in another cashier’s shift or closed cannot be opened.')}`,
      })}
      ${notice}
      ${resume}`
  }

  function syncList() {
    if (!listInstance) return
    listInstance.setRows(points.map(pointRow))
    listInstance.activate({root: canvas, footer: listFooter})
  }

  /* ---------- sections of a point: tables, menu, orders ---------- */

  const currentTab = () => (state.screen === 'done' ? 'order' : state.screen)

  function sectionsMarkup() {
    const views = [
      ...(hasTables(currentPoint()) ? [['tables', 'Tables']] : []),
      ['order', retail() ? 'Products' : 'Menu'],
      ['orders', 'Orders'],
    ]
    return `<div class="flex gap-0.5 overflow-x-auto" role="tablist" aria-label="${esc(t('POS sections'))}" data-pos-sections>${views
      .map(([value, label]) => {
        const on = value === currentTab()
        return `<button type="button" role="tab" class="${on ? 'on ' : ''}rec-tab whitespace-nowrap ${TOUCH}" id="pos-tab-${value}" data-value="${value}" aria-controls="pos-panel-${value === 'orders' ? 'orders' : 'work'}" aria-selected="${on}" tabindex="${on ? 0 : -1}">${esc(t(label))}</button>`
      })
      .join('')}</div>`
  }

  function labelPanel(region, tab) {
    if (tab) {
      region.setAttribute('role', 'tabpanel')
      region.setAttribute('aria-labelledby', `pos-tab-${tab}`)
    } else {
      region.removeAttribute('role')
      region.removeAttribute('aria-labelledby')
    }
  }

  // A booking marks its table Reserved only from 45 minutes before its time;
  // earlier the table is Free and carries the booking as a note. A table that
  // was paid for is Needs cleaning until someone marks it clean.
  function tableTile(table) {
    const open = tableOrder(table.id)
    const phase = !open && table.reservation ? bookingPhase(table.reservation.time) : ''
    const status = open ? 'occupied' : table.needsCleaning ? 'cleaning' : phase === 'soon' || phase === 'late' ? 'reserved' : 'free'
    const later = status === 'free' && phase === 'later'
    const lateBy = status === 'reserved' && phase === 'late' ? -minutesUntil(table.reservation.time) : 0
    const own = Boolean(state.moving) && open?.number === state.moving
    const statusLabel = t(own ? 'This order' : {free: 'Free', occupied: 'Occupied', reserved: 'Reserved', cleaning: 'Needs cleaning'}[status])
    // Guests against seats: seated on an open order, expected on a booking.
    const guests = Number(open ? open.guests : status === 'reserved' ? table.reservation.guests : 0) || 0
    const seatsLabel = open ? tr('{guests} of {seats} seated', {guests, seats: table.seats}) : tr('{count} seats', {count: table.seats})
    const total = open ? money(totalsOf(open).total) : ''
    const detail = open
      ? `${tr('Order #{number}', {number: open.number})} · ${total}`
      : status === 'reserved'
        ? `${tr('Reserved at {time}', {time: table.reservation.time})} · ${table.reservation.name}`
        : later
          ? `${tr('Booked for {time}', {time: table.reservation.time})} · ${table.reservation.name}`
          : ''
    // Minutes since the order opened; from 30 and from 60 the plan marks them.
    const minutes = open ? Math.max(0, Math.round((Date.now() - open.time) / 60000)) : 0
    const unsent = open ? unsentUnits(open) : 0
    // The bill was printed for this total; adding or removing an item makes it stale.
    const billPrinted = Boolean(open) && open.billPrintedTotal != null && open.billPrintedTotal === totalsOf(open).total
    const waiter = open?.waiter
      ? (words => ({
          name: open.waiter,
          initials: words.slice(0, 2).map(word => word[0]).join('').toUpperCase(),
          // First name and the initial of the last: "Omar Hassan" -> "Omar H."
          short: words.length > 1 ? `${words[0]} ${words[words.length - 1][0]}.` : words[0],
        }))(open.waiter.split(/\s+/))
      : null
    return {
      ...table,
      status,
      statusLabel,
      later,
      lateBy,
      guests,
      seatsLabel,
      capacity: status === 'free' || status === 'cleaning' ? String(table.seats) : `${guests}/${table.seats}`,
      detail,
      number: open?.number ?? null,
      total,
      minutes,
      step: !open ? 0 : minutes >= 60 ? 2 : minutes >= 30 ? 1 : 0,
      unsent,
      billPrinted,
      waiter,
      own,
      disabled: Boolean(state.moving) && (status === 'occupied' || status === 'cleaning'),
      ariaLabel: [
        table.id,
        statusLabel,
        seatsLabel,
        detail,
        open && tr('Open for {count} min', {count: minutes}),
        unsent && tr('{count} not sent to the kitchen', {count: unsent}),
        billPrinted && t('Bill printed'),
        lateBy && tr('Late {count} min', {count: lateBy}),
        waiter && tr('Waiter: {name}', {name: waiter.name}),
      ]
        .filter(Boolean)
        .join(', '),
      labels: {
        minutes: tr('{count} min', {count: minutes}),
        unsent: t('Not sent to the kitchen'),
        billPrinted: t('Bill printed'),
        late: lateBy ? tr('Late {count} min', {count: lateBy}) : '',
        waiter: waiter ? tr('Waiter: {name}', {name: waiter.name}) : '',
      },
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
    const groupReserve = narrow.matches && otherTypes.length > 0
    const reserveAction = `<button type="button" class="lbtn out ${TOUCH}" data-action="reserve-new"${groupReserve ? '' : ' data-fk="reserve-new"'}${reservableTables().length ? '' : ' disabled'}>${icon('i-cal', 14)}${esc(t('New reservation'))}</button>`
    const action = moving
      ? `<button type="button" class="lbtn out ${TOUCH}" data-action="move-cancel" data-fk="move-cancel">${icon('i-x', 14)}${esc(t('Cancel move'))}</button>`
      : `${
          otherTypes.length
            ? `<button type="button" class="lbtn out ${TOUCH}" data-action="no-table" data-type="${otherTypes[0]}" data-fk="no-table">${icon(ORDER_TYPE_ICON[otherTypes[0]], 14)}${esc(t(POS_ORDER_TYPES.find(type => type.id === otherTypes[0]).label))}</button>`
            : ''
        }${groupReserve ? `<details class="data-menu tables-more relative"><summary class="${DATA_MENU_SUMMARY_CLASS}" data-fk="reserve-new" aria-label="${esc(t('More actions'))}" title="${esc(t('More actions'))}">${icon('i-dots')}</summary><div class="${DATA_MENU_POPOVER_CLASS}" role="group">${reserveAction}</div></details>` : reserveAction}`
    return tablesMarkup({
      view: state.tablesView,
      floors: POS_FLOORS.map(entry => [entry.id, `${t(entry.label)} (${tablePlan.filter(table => table.floor === entry.id).length})`]),
      floor: state.floor,
      counts: [
        {status: 'free', text: tr('Free: {count}', {count: count('free')})},
        {status: 'occupied', text: tr('Occupied: {count}', {count: count('occupied')})},
        {status: 'reserved', text: tr('Reserved: {count}', {count: count('reserved')})},
        ...(count('cleaning') ? [{status: 'cleaning', text: tr('Needs cleaning: {count}', {count: count('cleaning')})}] : []),
      ],
      keyStatus: [
        {status: 'free', name: t('Free'), note: t('No open order')},
        {status: 'occupied', name: t('Occupied'), note: t('Has an open order')},
        {status: 'reserved', name: t('Reserved'), note: tr('Booking within {minutes} min', {minutes: RESERVED_WINDOW_MIN})},
        {status: 'cleaning', name: t('Needs cleaning'), note: t('Paid, not cleaned yet')},
      ],
      tiles,
      labels: {
        title: moving ? tr('Move order #{number}', {number: moving.number}) : t('Tables'),
        plan: tr('Tables on {floor}', {floor: t(floor.label)}),
        canvas: t('Floor plan'),
        status: t('Status'),
        floor: t('Floor'),
        seated: t('Seated guest'),
        booked: t('Booked guest'),
        step1: t('Open for 30 min or more'),
        step2: t('Open for 60 min or more'),
        unsent: t('Not sent to the kitchen'),
        billPrinted: t('Bill printed'),
        bookedLater: t('Booked for later'),
        key: {
          tip: t('What the colours and symbols mean'),
          title: t('Colours and symbols'),
          status: t('Status'),
          onTable: t('On the table'),
          time: t('Time'),
        },
        tools: {
          zoomOut: t('Zoom out'),
          zoomIn: t('Zoom in'),
          fit: t('Fit'),
          center: t('Center'),
          fullscreen: t('Full screen'),
        },
      },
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
      placeLabel: t(entry.type === 'dine-in' ? 'Table' : 'Customer'),
      placeValue: entry.type === 'dine-in' ? entry.table || t('No table yet') : t(entry.customer),
      guestsLabel: entry.type === 'dine-in' && entry.guests ? tr('{count} guests', {count: entry.guests}) : '',
      openFor: ['open', 'hold'].includes(entry.status) && !returning ? tr('{count} min', {count: Math.max(0, Math.floor((Date.now() - entry.time) / 60000))}) : '',
      itemsLabel: tr('{count} items', {count: totals.count + (entry.returned || []).reduce((sum, line) => sum + line.qty, 0)}),
      items: totals.count + (entry.returned || []).reduce((sum, line) => sum + line.qty, 0),
      total: signed(totals.total),
      amount: totals.total,
      time: clock(entry.time),
      status: entry.status,
      statusLabel: t(returning && entry.lines.length ? 'Exchange' : POS_ORDER_STATUSES[entry.status].label),
      returnState: returned,
      returnStateLabel: returned ? t(POS_RETURN_STATES[returned].label) : '',
      cashier: entry.sale?.by || currentPoint().cashier || POS_CURRENT_CASHIER,
      // The row menu: the card's own button.
      menu: [{command: 'open', icon: 'i-doc', label: t(entry.status === 'paid' || entry.status === 'return' ? 'View bill' : entry.status === 'canceled' ? 'View order' : 'Open order')}],
    }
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
    const stop = rovingStop('categories', categories().map(category => category.id), state.category)
    // With a pointer, once the menu panel is 30rem wide, the categories are a column beside the items
    // (see orderMarkup): the label takes the room and the count sits at the end.
    return categories().map(
      category => `<button type="button" class="${PICK_CLASS} min-h-11 flex-none px-3${touchActive() ? '' : ' @[30rem]:min-h-9 @[30rem]:w-full'}" data-action="category" data-id="${category.id}" data-fk="category-${category.id}" tabindex="${stop === category.id ? 0 : -1}" aria-pressed="${state.category === category.id}">
        ${category.icon ? icon(category.icon, 16) : ''}<span class="${touchActive() ? '' : '@[30rem]:min-w-0 @[30rem]:flex-1 @[30rem]:truncate'}">${esc(t(category.label))}</span><span class="text-small font-normal text-muted">${categoryCount(category.id)}</span>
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

  // Photos show where the menu has some, and while this device has them on.
  // Items without a photo show their initials, so a row of tiles stays even.
  const itemImagesOn = () => readItemImages() && catalog().some(entry => entry.image)

  // The photo is decoration: the button's name is the item's name, so alt stays
  // empty. With a mouse it zooms on hover, as the customer photos do (the shared
  // preview in pages/customers/images.js); touch shows it large enough already.
  function itemPhoto(item, sizeClass) {
    if (!item.image)
      return `<span class="grid flex-none place-items-center overflow-hidden bg-[var(--line-2)] font-semibold text-muted ${sizeClass}" aria-hidden="true">${esc(dataRecordInitials(t(item.name)))}</span>`
    const zoom = touchActive()
      ? ''
      : ` data-customer-image-preview data-image-hover-only data-customer-image-src="${esc(item.image)}" data-customer-image-alt="${esc(t(item.name))}" data-customer-image-fit="cover" data-customer-image-name="${esc(t(item.name))}" data-customer-image-number="${esc(itemPrice(item))}"`
    return `<span class="block flex-none overflow-hidden bg-[var(--line-2)] ${sizeClass}" aria-hidden="true"${zoom}><img class="block size-full object-cover group-disabled:grayscale" src="${esc(item.image)}" alt="" loading="lazy" draggable="false"></span>`
  }

  // Touch: the photo on top, the name and price under it.
  function itemTile(item, stop) {
    const count = qtyInOrder(item.id)
    const photo = itemImagesOn()
    const price = `<span class="flex flex-wrap items-center justify-between gap-1.5"><span class="text-body text-ink tabular-nums">${esc(itemPrice(item))}</span>${itemTag(item)}</span>`
    const inner = photo
      ? `${itemPhoto(item, 'w-full [aspect-ratio:4/3] text-heading')}${count ? `<span class="badge fix absolute end-2 top-2">×${count}</span>` : ''}
      <span class="grid w-full flex-1 content-between gap-2 p-3"><span class="grid gap-1"><span class="text-body font-semibold text-ink [overflow-wrap:anywhere]">${esc(t(item.name))}</span>${swatches(item)}</span>${price}</span>`
      : `<span class="flex items-start justify-between gap-2"><span class="grid gap-1"><span class="text-body font-semibold text-ink [overflow-wrap:anywhere]">${esc(t(item.name))}</span>${swatches(item)}</span>${count ? `<span class="badge fix flex-none">×${count}</span>` : ''}</span>
      ${price}`
    return `<li class="min-w-0"><button type="button" id="pos-item-${item.id}" class="group relative flex h-full min-h-24 w-full flex-col justify-between gap-2 rounded-lg border ${photo ? 'overflow-hidden p-0' : 'p-3'} text-start hover:border-[var(--accent-line)] disabled:cursor-not-allowed disabled:opacity-60 ${FOCUS_RING} touch:min-h-28 ${count ? 'border-[var(--accent-line)] bg-[var(--accent-soft)]' : 'border-line bg-surface'}" data-action="item" data-id="${item.id}" tabindex="${stop === item.id ? 0 : -1}"${unavailable(item) ? ' disabled' : ''}>
      ${inner}
    </button></li>`
  }

  function itemRow(item, stop) {
    const count = qtyInOrder(item.id)
    const category = categories().find(entry => entry.id === item.category)
    const showCategory = ['all', 'favorite'].includes(state.category)
    const photo = itemImagesOn()
    return `<li class="border-b border-[var(--line-2)] last:border-b-0"><button type="button" id="pos-item-${item.id}" class="group flex ${photo ? 'min-h-10' : 'min-h-8'} w-full items-center gap-3 rounded-md px-2 text-start hover:bg-[var(--line-2)] disabled:cursor-not-allowed disabled:opacity-60 ${FOCUS_RING} ${TOUCH}" data-action="item" data-id="${item.id}" tabindex="${stop === item.id ? 0 : -1}"${unavailable(item) ? ' disabled' : ''}>
      <span class="flex min-w-0 flex-1 items-center gap-2">${photo ? itemPhoto(item, 'size-8 rounded-sm text-small') : ''}<span class="grid min-w-0 justify-items-start gap-0.5"><span class="max-w-full truncate text-body font-medium text-ink">${esc(t(item.name))}</span>${itemTag(item)}</span>${swatches(item)}</span>
      ${showCategory ? `<span class="hidden w-28 flex-none truncate text-small text-muted @[34rem]:block">${esc(t(category.label))}</span>` : ''}
      <span class="min-w-24 flex-none whitespace-nowrap text-end @[34rem]:w-40 text-body tabular-nums">${esc(itemPrice(item))}</span>
      <span class="w-9 flex-none text-end">${count ? `<span class="badge fix">×${count}</span>` : ''}</span>
    </button></li>`
  }

  function itemsMarkup() {
    const items = visibleItems()
    if (!items.length)
      return emptyState({iconName: 'i-search', title: 'No items match', body: 'Try another name or choose All.'})
    const stop = rovingStop('items', items.filter(item => !unavailable(item)).map(item => item.id))
    return touchActive()
      ? `<ul class="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-2 p-0" aria-label="${esc(t('Items'))}" data-pos-roving="items">${items.map(item => itemTile(item, stop)).join('')}</ul>`
      : `<ul class="m-0 grid list-none grid-cols-[minmax(0,1fr)] p-0" aria-label="${esc(t('Items'))}" data-pos-roving="items">${items.map(item => itemRow(item, stop)).join('')}</ul>`
  }

  // The chosen colour, size and add-ons, each as its own label.
  function lineDetailParts(line) {
    return optionLabels(t, itemById(line.itemId), line)
  }

  const lineDetails = line => lineDetailParts(line).join(' · ')

  // "Discount 10%: −EGP 50.00", or nothing for a line without one.
  function lineDiscountText(line) {
    if (!line.discount) return ''
    const off = discountAmount(round(line.unit * line.qty), line.discount)
    if (!off) return ''
    const label = line.discount.type === 'percent' ? tr('Discount {rate}', {rate: `${line.discount.value}%`}) : t('Discount')
    return `${label}: ${minus(off)}`
  }

  const KITCHEN_BADGE = {pending: ['gray', 'Sent'], preparing: ['info', 'Preparing'], ready: ['ok', 'Ready']}

  function lineMarkup(line) {
    const item = itemById(line.itemId)
    const name = t(item.name)
    const key = esc(line.key)
    const discount = lineDiscountText(line)
    // The choices and the discount read as small labels under the name.
    const chips = [...lineDetailParts(line).map(label => `<span class="badge gray">${esc(label)}</span>`), discount ? `<span class="badge ok tabular-nums">${esc(discount)}</span>` : ''].join('')
    const atLimit = available(line.itemId, line.color, line.size) <= 0
    const sent = line.sent || 0
    const [kitchenTone, kitchenLabel] = KITCHEN_BADGE[line.kitchenStatus || 'pending']
    const kitchenMarkup = sent
      ? `<p class="m-0 flex flex-wrap items-center gap-1.5 text-small"><span class="badge ${kitchenTone}">${esc(t(kitchenLabel))}</span>${line.qty > sent ? `<span class="text-[var(--warn-ink)]">${esc(tr('{count} not sent yet', {count: line.qty - sent}))}</span>` : ''}</p>`
      : ''
    const swipeable = touchActive()
    const rows = 'grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-2 px-3 py-2'
    const layer = (name, place, tone, iconName, label) =>
      `<div class="pointer-events-none absolute inset-0 flex items-center gap-2 px-4 text-body font-semibold opacity-0 ${place} ${tone}" aria-hidden="true" data-swipe-layer="${name}">${icon(iconName, 16)}${esc(t(label))}</div>`
    const layers = swipeable
      ? `${sent ? '' : layer('edit', 'justify-start', 'bg-[var(--accent-soft)] text-accent-selected-ink', 'i-edit', 'Edit')}${layer('remove', 'justify-end', 'bg-[var(--danger-soft-bg)] text-[var(--danger)]', 'i-trash', 'Remove')}`
      : ''
    return `<li class="${swipeable ? 'relative overflow-hidden' : rows} border-b border-[var(--line-2)] ${FOCUS_RING}" data-pos-line="${key}" data-fk="line-${key}" tabindex="0" aria-label="${esc(`${name} × ${line.qty}`)}" aria-keyshortcuts="E Delete + -">
      ${layers}${swipeable ? `<div class="relative ${rows} touch-pan-y bg-surface" data-pos-swipe>` : ''}
      <div class="inline-flex items-center gap-0.5" role="group" aria-label="${esc(tr('Quantity of {item}', {item: name}))}">
        <button type="button" class="ibtn ${TOUCH_ICON}" data-action="qty" data-key="${key}" data-delta="-1" data-fk="dec-${key}" aria-label="${esc(t('Decrease quantity'))}">${icon('i-minus', 14)}</button>
        <span class="min-w-6 text-center text-body font-semibold tabular-nums">${line.qty}</span>
        <button type="button" class="ibtn ${TOUCH_ICON}" data-action="qty" data-key="${key}" data-delta="1" data-fk="inc-${key}" aria-label="${esc(t('Increase quantity'))}"${atLimit ? ` disabled title="${esc(t('No more in stock'))}"` : ''}>${icon('i-plus', 14)}</button>
      </div>
      <div class="min-w-0 pt-1">
        <p class="m-0 text-body font-semibold text-ink [overflow-wrap:anywhere]">${esc(name)}</p>
        ${chips ? `<p class="m-0 mt-0.5 flex flex-wrap items-center gap-1">${chips}</p>` : ''}
        ${line.note ? `<p class="m-0 mt-0.5 text-small text-muted">${esc(tr('Note: {note}', {note: line.note}))}</p>` : ''}
        ${kitchenMarkup}
      </div>
      <div class="flex flex-col items-end gap-0.5">
        <span class="pt-1 text-body font-semibold tabular-nums">${esc(money(lineTotal(line)))}</span>
        <span class="inline-flex items-center gap-0.5">
          ${sent ? '' : `<button type="button" class="ibtn ${TOUCH_ICON}" data-action="edit-line" data-key="${key}" data-fk="edit-${key}" aria-label="${esc(tr('Edit {item}', {item: name}))}">${icon('i-edit', 14)}</button>`}
          <button type="button" class="ibtn danger ${TOUCH_ICON}" data-action="remove" data-key="${key}" aria-label="${esc(tr('Remove {item}', {item: name}))}">${icon('i-trash', 14)}</button>
        </span>
      </div>
      ${swipeable ? '</div>' : ''}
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

  function payBarCount(current, totals) {
    const items = trCount('{count} item', '{count} items', totals.count)
    if (!current.returned?.length) return items
    const returned = tr('{count} returned', {count: current.returned.reduce((sum, line) => sum + line.qty, 0)})
    return totals.count ? `${returned} · ${items}` : returned
  }

  function returnHeaderMarkup(current) {
    const reason = POS_RETURN_REASONS.find(entry => entry.id === current.returnReason.reason)
    return `<div class="grid gap-2 rounded-lg bg-[var(--line-2)] p-3">
      <p class="m-0 inline-flex items-center gap-1.5 text-body font-semibold text-ink">${icon('i-undo', 14)}${esc(tr('Return for order #{number}', {number: current.returnOf}))}</p>
      <p class="m-0 text-small text-muted">${esc(tr('Reason: {reason}', {reason: reason.id === 'other' ? current.returnReason.note : t(reason.label)}))} · ${esc(t('Add items to make it an exchange.'))}</p>
      <button type="button" class="lbtn out justify-center ${TOUCH}" data-action="return-edit" data-fk="return-edit">${esc(t('Change returned items'))}</button>
    </div>`
  }

  // The order's header in one line, shown over the lines once the header has
  // scrolled away in a pane that scrolls on its own.
  function pinnedText(current) {
    const type = POS_ORDER_TYPES.find(entry => entry.id === current.type)
    const seat = current.type === 'dine-in' ? [current.table || t('No table yet'), tr('{count} guests', {count: current.guests})] : []
    return [current.returnOf ? returnTitle(current) : `#${current.number}`, t(type.label), ...seat, t(current.customer)].join(' · ')
  }

  const pinnedMarkup = current => `<div class="sticky top-0 z-[2] hidden h-0 fit:block">
      <div class="invisible absolute inset-x-0 top-0 flex items-center gap-3 border-b border-line bg-surface px-3 py-2 [box-shadow:var(--shadow-1)] [&[data-shown]]:visible" data-pos-pinned>
        <p class="m-0 min-w-0 flex-1 truncate text-body font-semibold text-ink" data-pos-pinned-text>${esc(pinnedText(current))}</p>
        <button type="button" class="lbtn out flex-none ${TOUCH}" data-action="order-head" data-fk="order-head" aria-label="${esc(t('Edit order details'))}">${icon('i-edit', 14)}${esc(t('Edit'))}</button>
      </div>
    </div>`

  function syncPinned() {
    const bar = work.querySelector('[data-pos-pinned]')
    if (!bar) return
    const region = bar.closest('[data-pos-scroll]')
    const head = region.querySelector('[data-pos-order-head]')
    const covered = head.getBoundingClientRect().bottom - region.getBoundingClientRect().top
    bar.toggleAttribute('data-shown', bar.offsetHeight > 0 && covered <= bar.offsetHeight)
  }

  function syncPinnedText() {
    const line = work.querySelector('[data-pos-pinned-text]')
    if (line) line.textContent = pinnedText(order())
  }

  // Customers are chosen by id, found by typing part of the name or the
  // mobile. The walk-in customer is the guest with no saved details. A name
  // from a booking that is not in the list stays as it is.
  function customerFieldMarkup(current) {
    const chosen = customerOf(current)
    const options = getCustomers().map(entry => ({value: entry.id, label: t(entry.name), detail: entry.mobile}))
    if (!chosen) options.push({value: 'booking', label: current.customer})
    return `<div class="flex items-end gap-2">
      <div class="min-w-0 flex-1">${field({id: 'pos-customer', label: 'Customer', control: searchSelect({id: 'pos-customer', value: chosen?.id || 'booking', options, placeholder: 'Search by name or mobile', empty: 'No customer matches'})})}</div>
      <button type="button" class="lbtn out flex-none justify-center ${TOUCH}" data-action="customer-new" data-fk="customer-new" aria-label="${esc(t('New customer'))}">${icon('i-plus', 14)}${esc(t('New'))}</button>
    </div>`
  }

  function orderHeaderMarkup(current, point) {
    const types = point.orderTypes.map(id => {
      const type = POS_ORDER_TYPES.find(entry => entry.id === id)
      return [type.id, type.label, ORDER_TYPE_ICON[type.id]]
    })
    const dineIn = current.type === 'dine-in'
    // Only the tables that are free and seat the guests are offered; the one
    // the order already has stays, with a note when it is too small.
    const guestCount = Number(current.guests) || 1
    const tables = [
      ['', 'Choose a table'],
      ...tablePlan
        .filter(table => table.id === current.table || (!tableOrder(table.id) && table.seats >= guestCount))
        .map(table => [table.id, `${table.id} · ${tr('{count} seats', {count: table.seats})}`]),
    ]
    const seated = tablePlan.find(table => table.id === current.table)
    const tooSmall = seated && seated.seats < guestCount ? tr('Table {table} seats {count}, fewer than the guests.', {table: seated.id, count: seated.seats}) : ''
    return `<div class="grid gap-3 border-b border-line p-3" data-pos-order-head>
      <div class="flex flex-wrap items-baseline justify-between gap-2">
        <h2 class="m-0 text-heading font-semibold text-ink" id="pos-order-title">${esc(current.returnOf ? returnTitle(current) : tr('Order #{number}', {number: current.number}))}</h2>
        <span class="text-small text-muted">${esc(clock(current.time))}</span>
      </div>
      ${current.returnOf ? returnHeaderMarkup(current) : ''}
      ${types.length > 1 ? `<div class="[&>div]:flex [&_button]:flex-1 [&_button]:justify-center touch:[&_button]:min-h-11">${segmented({label: 'Order type', views: types, current: current.type, dataAttr: 'data-pos-order-type'})}</div>` : `<p class="m-0 inline-flex items-center gap-1.5 text-body text-ink">${icon(types[0][2], 14)}${esc(t(types[0][1]))}</p>`}
      <div class="grid gap-3 touch:[&_select]:h-11 touch:[&_input]:h-11">
        ${customerFieldMarkup(current)}
        ${
          dineIn
            ? `<div class="grid grid-cols-2 gap-3">
                ${field({id: 'pos-table', label: 'Table', required: true, hint: tooSmall, control: selectInput({id: 'pos-table', value: current.table, options: tables})})}
                ${field({id: 'pos-guests', label: 'Guests', control: selectInput({id: 'pos-guests', value: current.guests, options: GUESTS.map(count => [count, String(count)])})})}
              </div>`
            : ''
        }
        ${dineIn && current.table && current.lines.length ? `<button type="button" class="lbtn out justify-center ${TOUCH}" data-action="move-table" data-fk="move-table">${icon('i-location', 14)}${esc(t('Move to another table'))}</button>` : ''}
      </div>
    </div>`
  }

  // Sending is a step of its own, so the kitchen starts on what the cashier
  // chooses. The button says how much is waiting, and when all is sent.
  function sendMarkup(current) {
    if (retail() || current.returnOf) return ''
    const unsent = unsentUnits(current)
    const allSent = !unsent && current.lines.length > 0
    const label = allSent ? t('All sent to the kitchen') : unsent ? tr('Send to kitchen · {count}', {count: unsent}) : t('Send to kitchen')
    return `<button type="button" class="lbtn out justify-center ${TOUCH}" id="pos-send-kitchen" data-action="send-kitchen" data-fk="send-kitchen"${unsent ? '' : ' disabled'}>${icon(allSent ? 'i-check' : 'i-flame', 14)}${esc(label)}</button>`
  }

  function orderMarkup() {
    const point = currentPoint()
    const current = order()
    const totals = totalsOf(current)
    const returning = Boolean(current.returnOf)
    const empty = !current.lines.length && !current.returned?.length
    // The keys live inside the search field: F2 finds, and Enter adds the first
    // match once there is something to match. Touch shows neither.
    const KEY = 'flex-none rounded border border-line bg-[var(--line-2)] px-1.5 font-mono text-caption text-muted'
    const searchKeys = touchActive()
      ? ''
      : `<kbd class="${KEY}" title="${esc(t(retail() ? 'Find a product or scan a barcode' : 'Find an item'))}">F2</kbd><kbd class="${KEY}" id="pos-item-add-hint" title="${esc(t('Add the first match'))}"${state.query ? '' : ' hidden'}>Enter</kbd>`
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
    return `<div class="grid flex-1 items-start gap-3 md:grid-cols-[minmax(0,1fr)_minmax(300px,360px)] md:items-stretch xl:grid-cols-[minmax(0,1fr)_400px] fit:min-h-0 fit:grid-rows-[minmax(0,1fr)]">
      <section class="${PANEL} @container flex min-w-0 flex-col gap-3 p-3 fit:min-h-0" aria-labelledby="pos-menu-title">
        <h2 class="sr-only" id="pos-menu-title">${esc(t(retail() ? 'Products' : 'Menu'))}</h2>
        <div class="grid gap-2 [&_label]:max-w-none touch:[&_label]:min-h-11">${searchBox({id: 'pos-item-search', label: retail() ? 'Search products or scan a barcode' : 'Search items', value: state.query, shortcut: touchActive() ? '' : 'F2', trailing: searchKeys})}<p class="${ERROR_CLASS} m-0" id="pos-item-search-error" hidden></p></div>
        <div class="flex min-w-0 flex-col gap-3 fit:min-h-0 fit:flex-1${touchActive() ? '' : ' @[30rem]:grid @[30rem]:grid-cols-[10rem_minmax(0,1fr)] @[30rem]:items-start fit:@[30rem]:grid-rows-[minmax(0,1fr)] fit:@[30rem]:items-stretch'}">
          <nav class="scroll-fade-x -m-1 flex min-w-0 flex-none gap-2 overflow-x-auto p-1${touchActive() ? '' : ' @[30rem]:flex-col @[30rem]:gap-1 @[30rem]:overflow-x-visible @[30rem]:overflow-y-auto fit:@[30rem]:min-h-0'}" aria-label="${esc(t('Categories'))}" data-pos-roving="categories" data-pos-fade data-pos-scroll="categories:${esc(point.id)}">${categoriesMarkup()}</nav>
          <div class="@container min-w-0 fit:-m-1 fit:min-h-0 fit:flex-1 fit:overflow-y-auto fit:p-1" data-pos-items data-pos-scroll="items:${esc(`${point.id}:${state.category}`)}">${itemsMarkup()}</div>
        </div>
      </section>
      <aside class="${PANEL} flex min-w-0 flex-col fit:min-h-0" id="pos-order-panel" aria-labelledby="pos-order-title">
        <div class="flex flex-1 flex-col fit:min-h-0 fit:scroll-pt-16 fit:overflow-y-auto" data-pos-scroll="order:${current.number}"${empty ? '' : ' data-pos-latest'}>
          ${pinnedMarkup(current)}
          ${orderHeaderMarkup(current, point)}
          <div class="flex-1">${lines}</div>
        </div>
        <div class="grid gap-3 rounded-b-lg border-t border-line bg-surface p-3 md:sticky md:bottom-0">
          ${sendMarkup(current)}
          ${totalsMarkup(totals, {vatIncluded: vatIncludedFor(current)})}
          <div class="grid max-md:hidden"><button type="button" class="lbtn pri lg w-full justify-center text-heading" id="pos-pay" data-action="pay" data-fk="pay"${touchActive() ? '' : ' aria-keyshortcuts="F12"'}${empty ? ' disabled' : ''}>${esc(payLabel(current, totals))}${touchActive() ? '' : ' <kbd class="ms-2 rounded border border-[var(--accent-line)] px-1.5 font-mono text-caption">F12</kbd>'}</button></div>
          ${
            returning
              ? `<button type="button" class="lbtn out danger justify-center ${TOUCH}" data-action="cancel-return" data-fk="cancel-return">${icon('i-x', 14)}${esc(t('Cancel return'))}</button>`
              : `${
                  current.type === 'dine-in' && current.table
                    ? `<button type="button" class="lbtn out justify-center ${TOUCH}" data-action="print-bill" data-fk="print-bill"${empty ? ' disabled' : ''}>${icon('i-print', 14)}${esc(t('Print bill'))}</button>`
                    : ''
                }<div class="grid grid-cols-2 gap-2">
                  <button type="button" class="lbtn out justify-center ${TOUCH}" data-action="hold" data-fk="hold"${empty ? ' disabled' : ''}>${icon('i-clock', 14)}${esc(t('Hold'))}</button>
                  <button type="button" class="lbtn out danger justify-center ${TOUCH}" data-action="cancel-order" data-fk="cancel-order"${empty ? ' disabled' : ''}>${icon('i-x', 14)}${esc(t('Cancel order'))}</button>
                </div>`
          }
        </div>
      </aside>
      <div class="sticky bottom-0 flex items-center gap-3 rounded-lg border border-line bg-surface p-3 [box-shadow:var(--shadow-1)] md:hidden" data-pos-paybar data-pos-end-bar>
        <button type="button" class="lbtn min-w-0 flex-1 justify-start text-accent" data-action="show-order">${esc(payBarCount(current, totals))} · <strong class="tabular-nums">${esc(signed(totals.total))}</strong></button>
        <button type="button" class="lbtn pri min-h-11 touch:min-w-11 justify-center" data-action="pay" data-fk="pay"${empty ? ' disabled' : ''}>${esc(returning && totals.total < 0 ? t('Refund') : returning && totals.total === 0 ? t('Complete exchange') : t('Pay'))}</button>
      </div>
    </div>`
  }

  /* ---------- payment and the paid summary ---------- */

  function billMarkup(current, {editable}) {
    const totals = totalsOf(current)
    const type = POS_ORDER_TYPES.find(entry => entry.id === current.type)
    // Paying with a keyboard shows more of each line; a touch bill keeps to
    // lines and totals.
    const paying = editable && Boolean(state.payment)
    const detailed = paying && !touchActive()
    const contact = detailed ? customerOf(current) : undefined
    const facts = [
      ...(current.returnOf ? [[t('Original order'), tr('Order #{number}', {number: current.returnOf})]] : []),
      [t('Order type'), t(type.label)],
      ...(current.type === 'dine-in' ? [[t('Table'), current.table], [t('Guests'), current.guests]] : []),
      ...(paying && touchActive() ? [] : [[t('Customer'), t(current.customer)]]),
      ...(contact?.mobile ? [[t('Mobile No.'), contact.mobile, {ltr: true}]] : []),
      ...(contact?.address && current.type === 'delivery' ? [[t('Address'), contact.address, {wide: true}]] : []),
    ]
    const payments = state.payment?.payments || state.sale?.payments || []
    const refunds = current.sale?.refunds || []
    const discount = current.discount
    const vats = detailed
      ? lineVat(current.lines, orderTotals(current.lines, {discount, vatRate: POS_VAT_RATE, vatIncluded: vatIncludedFor(current)}), POS_VAT_RATE)
      : []
    const discountControl = editable && !current.returnOf
      ? `<div class="grid gap-2">
          <span class="${SECTION_TITLE_CLASS} mb-0!">${esc(t('Order discount'))}</span>
          <div class="flex flex-wrap items-end gap-2 touch:[&_:is(input,button)]:min-h-11 touch:[&_button]:min-w-11 touch:[&_button]:justify-center">
            ${segmented({label: 'Discount type', views: [['percent', 'Percent'], ['amount', 'Amount']], current: discount.type, dataAttr: 'data-pos-discount-type'})}
            <div class="${FIELD_CLASS} w-32"><label class="sr-only" for="pos-discount">${esc(t('Discount value'))}</label><input id="pos-discount" type="number" min="0" step="0.01" inputmode="decimal" value="${discount.value || ''}" placeholder="0"${payments.length ? ' disabled' : ''}></div>
          </div>
          ${payments.length ? `<p class="m-0 text-small text-muted">${esc(t('The discount is locked after the first payment.'))}</p>` : ''}
        </div>`
      : ''
    // What a payment or a refund line says besides its method.
    const entryDetail = entry => {
      if (entry.deferred) return esc(t(getDeferredRefund(current.number)?.paid ? 'Paid later' : 'Pay later'))
      return entry.code ? `<bdi dir="ltr" class="tabular-nums">${esc(entry.code)}</bdi>` : ''
    }
    const methodList = (title, entries, amountOf) =>
      entries.length
        ? `<div class="grid gap-1 border-t border-line pt-3"><span class="${SECTION_TITLE_CLASS} mb-1!">${esc(t(title))}</span>${entries
            .map((entry, index) => {
              const method = METHODS.find(option => option.id === entry.method)
              const remove = editable && state.payment
                ? `<button type="button" class="ibtn danger ${TOUCH_ICON}" data-action="remove-payment" data-index="${index}" data-fk="remove-payment-${index}" aria-label="${esc(tr('Remove {method} payment of {amount}', {method: t(method.label), amount: amountOf(entry.amount)}))}">${icon('i-trash', 14)}</button>`
                : ''
              const detail = entryDetail(entry)
              return `<div class="flex items-center justify-between gap-3 text-body"><span class="inline-flex min-w-0 flex-wrap items-center gap-1.5">${icon(method.icon, 14)}${esc(t(method.label))}${detail ? `<span class="text-small text-muted">· ${detail}</span>` : ''}</span><span class="inline-flex items-center gap-2"><span class="tabular-nums">${esc(amountOf(entry.amount))}</span>${remove}</span></div>`
            })
            .join('')}</div>`
        : ''
    const removed = (current.removedPayments || []).length
      ? `<div class="grid gap-1 border-t border-line pt-3"><span class="${SECTION_TITLE_CLASS} mb-1!">${esc(t('Removed payments'))}</span>${current.removedPayments
          .map(entry => `<div class="flex items-start justify-between gap-3 text-small text-muted"><span>${esc(t(METHODS.find(method => method.id === entry.method).label))} · ${esc(tr('Cancelled on the machine, removed by {name} at {time}', {name: entry.by, time: clock(entry.time)}))}</span><span class="tabular-nums">${esc(money(entry.amount))}</span></div>`)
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
      <dl class="m-0 grid grid-cols-2 gap-x-4 gap-y-2 rounded-lg bg-[var(--line-2)] p-3 sm:grid-cols-[repeat(auto-fill,minmax(7rem,1fr))]">${facts
        .map(([label, value, {ltr, wide} = {}]) => `<div class="min-w-0${wide ? ' col-span-full' : ''}"><dt class="text-small text-muted">${esc(label)}</dt><dd class="m-0 [overflow-wrap:anywhere] text-body font-semibold text-ink">${ltr ? `<bdi dir="ltr">${esc(value)}</bdi>` : esc(value)}</dd></div>`)
        .join('')}</dl>
      <ul class="m-0 grid list-none gap-2 p-0" aria-label="${esc(t('Order items'))}">${(current.returned || [])
        .map(line => {
          const details = lineDetails(line)
          return `<li class="grid grid-cols-[auto_minmax(0,1fr)_auto] gap-2 text-body"><span class="font-semibold tabular-nums">${line.qty}×</span><span class="min-w-0"><span class="flex flex-wrap items-center gap-1.5 text-ink [overflow-wrap:anywhere]">${esc(t(itemById(line.itemId).name))}<span class="badge gray">${esc(t('Returned'))}</span></span>${details ? `<span class="block text-small text-muted">${esc(details)}</span>` : ''}<span class="block text-small text-muted">${esc(t(line.restock ? 'Back to stock' : 'Damaged, not restocked'))}</span></span><span class="tabular-nums">${esc(minus(line.refund))}</span></li>`
        })
        .join('')}${current.lines
        .map((line, index) => {
          const details = lineDetails(line)
          const discount = lineDiscountText(line)
          const breakdown = detailed ? `<span class="block text-small text-muted tabular-nums">${esc(tr('Unit price {price} · VAT {vat}', {price: money(line.unit), vat: money(vats[index])}))}</span>` : ''
          return `<li class="grid grid-cols-[auto_minmax(0,1fr)_auto] gap-2 text-body"><span class="font-semibold tabular-nums">${line.qty}×</span><span class="min-w-0"><span class="block text-ink [overflow-wrap:anywhere]">${esc(t(itemById(line.itemId).name))}</span>${details ? `<span class="block text-small text-muted">${esc(details)}</span>` : ''}${breakdown}${line.note ? `<span class="block text-small text-muted">${esc(tr('Note: {note}', {note: line.note}))}</span>` : ''}${discount ? `<span class="block text-small text-[var(--st-post-ink)] tabular-nums">${esc(discount)}</span>` : ''}${returnedNote(line)}</span><span class="tabular-nums">${esc(money(lineTotal(line)))}</span></li>`
        })
        .join('')}</ul>
      ${discountControl}
      <div class="border-t border-line pt-3 [--tw-border-style:dashed]">${totalsMarkup(totals, {size: 'medium', vatIncluded: vatIncludedFor(current)})}</div>
      ${methodList('Payments', payments, money)}
      ${methodList('Refunds', refunds, minus)}
      ${removed}
    </section>`
  }

  // What the amount typed or keyed so far, or the receipt being checked,
  // means against what is still due.
  function entryState() {
    const remaining = paymentRemaining()
    const {credit} = state.payment
    if (credit) {
      const used = credit.found ? Math.min(creditLeft(credit.found), remaining) : 0
      return {
        ready: credit.found ? used > 0 : credit.code.length === CREDIT_CODE_LENGTH,
        takeLabel: !credit.found ? t('Check code') : used >= remaining ? t('Complete sale') : tr('Use {amount}', {amount: money(used)}),
      }
    }
    const entered = Number(state.payment.entry) || 0
    return {
      entered,
      ready: entered > 0,
      change: state.payment.method === 'cash' && entered > remaining ? round(entered - remaining) : 0,
      takeLabel: entered >= remaining && entered > 0 ? t('Complete sale') : tr('Take {amount}', {amount: money(entered)}),
    }
  }

  function entryHintMarkup() {
    const {change} = entryState()
    return change
      ? `<span class="text-heading font-semibold text-[var(--st-post-ink)]">${esc(tr('Change {amount}', {amount: money(change)}))}</span>`
      : `<span class="text-small text-muted">${esc(t(state.payment.method === 'cash' ? 'Enter less than the amount due to split the payment.' : 'Lower the amount to split the payment.'))}</span>`
  }

  // Typing redraws only what depends on the amount, so the caret stays.
  function syncEntry() {
    const {ready, takeLabel} = entryState()
    const hint = work.querySelector('[data-pos-pay-hint]')
    if (hint) hint.innerHTML = entryHintMarkup()
    work.querySelector('[data-pos-pay-error]')?.remove()
    const take = work.querySelector('#pos-pay-take')
    take.disabled = !ready
    take.textContent = takeLabel
  }

  function paymentMarkup() {
    if (refunding()) return refundMarkup()
    const current = order()
    const payment = state.payment
    const remaining = paymentRemaining()
    const {entered, ready, takeLabel} = entryState()
    const touch = touchActive()
    const cash = payment.method === 'cash'
    const credit = payment.credit
    const amountLabel = cash ? 'Cash received' : 'Amount to charge'
    const setup = setupBlocks()
    // Credit receipts are given and taken back by retail points only.
    const offered = METHODS.filter(method => method.id !== 'credit' || retail())
    const methods = offered.map(method => {
      const reason = setup[method.id] ? `pos-setup-${method.id}` : 'pos-offline-reason'
      return `<button type="button" class="${PICK_CLASS} min-h-12 flex-col justify-center px-2 py-2 text-center" id="pos-method-${method.id}" data-action="method" data-id="${method.id}" aria-pressed="${payment.method === method.id}"${methodBlocked(method.id) ? ` disabled aria-describedby="${reason}"` : ''}>${icon(method.icon, 18)}<span>${esc(t(method.label))}</span></button>`
    }).join('')
    const quick = QUICK_CASH.map(
      value =>
        `<button type="button" class="lbtn out justify-center tabular-nums" data-action="quick" data-value="${value}" data-fk="quick-${value}">${esc(value === 'full' ? t('Full') : value)}</button>`
    ).join('')
    const quickGroup = classes => `<div class="${classes}" role="group" aria-label="${esc(t('Quick amounts'))}">${quick}</div>`
    const creditPanel = () =>
      moneyViews.creditPanelMarkup(credit, {left: credit.found ? creditLeft(credit.found) : 0, remaining})
    const amount = credit
      ? creditPanel()
      : touch
      ? `<div class="grid gap-1 rounded-lg bg-[var(--line-2)] p-3">
          <span class="text-small text-muted">${esc(t(amountLabel))}</span>
          <output class="text-page-title font-semibold tabular-nums text-ink" for="pos-pay-take" aria-live="polite">${esc(money(entered))}</output>
          ${entryHintMarkup()}
        </div>`
      : `<div class="grid gap-1.5">
          ${field({id: 'pos-pay-amount', label: amountLabel, control: textInput({id: 'pos-pay-amount', value: payment.entry, extra: {inputmode: 'decimal', autocomplete: 'off', dir: 'ltr'}})})}
          <div class="grid" role="status" data-pos-pay-hint>${entryHintMarkup()}</div>
        </div>`
    return `<div class="grid items-start gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      ${billMarkup(current, {editable: true})}
      <section class="${PANEL} grid content-start gap-4 p-4" aria-labelledby="pos-payment-title">
        <div class="flex flex-wrap items-end justify-between gap-3">
          <h2 class="m-0 text-heading font-semibold text-ink" id="pos-payment-title">${esc(t('Payment'))}</h2>
          <div class="text-end" role="status"><span class="block text-small text-muted">${esc(t(payment.payments.length ? 'Remaining' : 'Amount due'))}</span><span class="text-page-title font-semibold tabular-nums text-ink">${esc(money(remaining))}</span></div>
        </div>
        <div class="grid gap-2">
          <div class="grid gap-2 ${offered.length > 3 ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3'}" role="group" aria-label="${esc(t('Payment method'))}">${methods}</div>
          ${state.offline ? `<p class="m-0 text-small text-muted" id="pos-offline-reason">${esc(t(retail() ? 'Card, e-wallet and credit receipts need a connection. Take cash while offline.' : 'Card and e-wallet need a connection. Take cash while offline.'))}</p>` : ''}
          ${Object.values(setup).map(issue => `<p class="m-0 rounded-md bg-[var(--warn-bg)] p-2 text-small text-[var(--warn-ink)]" id="pos-setup-${issue.blocks}">${esc(`${t(issue.label)} ${t(issue.fix)}`)}</p>`).join('')}
        </div>
        ${amount}
        ${payment.error ? `<p class="m-0 rounded-md bg-[var(--danger-soft-bg)] p-2 text-body text-[color:var(--danger)]" role="alert" data-pos-pay-error>${esc(payment.error)}</p>` : ''}
        ${
          credit
            ? ''
            : touch
              ? `<div class="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                  ${keypadMarkup(t, 'key')}
                  ${cash ? quickGroup('grid w-20 content-start gap-2') : ''}
                </div>`
              : cash
                ? quickGroup('flex flex-wrap gap-2')
                : ''
        }
        <div class="flex gap-2 max-md:sticky max-md:bottom-0 max-md:-mx-4 max-md:-mb-4 max-md:rounded-b-lg max-md:border-t max-md:border-line max-md:bg-surface max-md:p-4" data-pos-end-bar>
          <button type="button" class="lbtn out min-h-12 justify-center" data-action="back-order" data-fk="back-order"${payment.payments.length ? ` disabled title="${esc(t('Payments were taken. Finish or remove them first.'))}"` : ''}>${BACK_ICON}${esc(t(payment.board ? 'Back to orders' : 'Back to order'))}</button>
          <button type="button" class="lbtn pri lg flex-1 justify-center text-heading" id="pos-pay-take" data-action="take" data-fk="pos-pay-take"${ready ? '' : ' disabled'}>${esc(takeLabel)}</button>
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
          ${creditLeftMarkup(sale.payments)}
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

  // What stays on each credit receipt a sale was paid with.
  function creditLeftMarkup(payments) {
    return [...new Set(payments.filter(entry => entry.method === 'credit').map(entry => entry.code))]
      .map(code => `<p class="m-0 text-body text-muted">${esc(tr('Left on credit receipt {code}: {amount}', {code, amount: money(getCreditReceipt(code).balance)}))}</p>`)
      .join('')
  }

  const METHOD_REFUND_NOTE = {cash: 'Give it from the drawer', card: 'Back to the card it was paid with', wallet: 'Back to the e-wallet it was paid with', credit: 'Back on the credit receipt it was paid with'}
  const refundNote = entry =>
    entry.deferred ? 'Paid later, from Cash payment for returns' : entry.issued ? 'A new credit receipt' : METHOD_REFUND_NOTE[entry.method]

  function refundLabel(lines, due) {
    if (!due) return t('Complete exchange')
    if (lines.some(entry => entry.issued)) return t('Give credit receipt')
    if (!lines.some(entry => entry.deferred)) return tr('Refund {amount}', {amount: money(due)})
    const now = paidAmount(lines.filter(entry => !entry.deferred))
    return now ? tr('Refund {amount} now', {amount: money(now)}) : t('Pay cash later')
  }

  // The refund of a return or an exchange that costs less than what came
  // back: no keypad. The money goes back the way it was paid, or on a new
  // credit receipt, and cash can be paid later.
  function refundMarkup() {
    const current = order()
    const {refund} = state.payment
    const due = Math.max(0, -totalsOf(current).total)
    const lines = chosenRefunds(current, refund)
    const blocked = refundBlocked(lines)
    const ready = refundReady(lines, refund)
    const rows = lines
      .map(entry => {
        const method = METHODS.find(option => option.id === entry.method)
        const code = entry.code ? ` <bdi dir="ltr" class="tabular-nums">${esc(entry.code)}</bdi>` : ''
        return `<li class="flex items-center justify-between gap-3 rounded-lg border border-line p-3">
          <span class="grid min-w-0"><span class="inline-flex flex-wrap items-center gap-1.5 text-body font-semibold text-ink">${icon(method.icon, 16)}${esc(t(method.label))}${code}</span><span class="text-small text-muted">${esc(t(refundNote(entry)))}</span></span>
          <span class="text-heading font-semibold tabular-nums text-ink">${esc(money(entry.amount))}</span>
        </li>`
      })
      .join('')
    const orderNote = refund.as === 'original' ? `<p class="m-0 text-small text-muted">${esc(t('Refunds go back the way the order was paid: card, e-wallet and credit receipt first, then cash.'))}</p>` : ''
    return `<div class="grid items-start gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      ${billMarkup(current, {editable: false})}
      <section class="${PANEL} grid content-start gap-4 p-4" aria-labelledby="pos-payment-title">
        <div class="flex flex-wrap items-end justify-between gap-3">
          <h2 class="m-0 text-heading font-semibold text-ink" id="pos-payment-title">${esc(t('Refund'))}</h2>
          <div class="text-end" role="status"><span class="block text-small text-muted">${esc(t('Refund due'))}</span><span class="text-page-title font-semibold tabular-nums text-ink">${esc(money(due))}</span></div>
        </div>
        ${
          due
            ? `${moneyViews.refundChoicesMarkup(refund, {hasCash: refundPlan(current).some(entry => entry.method === 'cash')})}
              <div class="grid gap-2"><span class="${SECTION_TITLE_CLASS} mb-0!">${esc(t('Refund to'))}</span><ul class="m-0 grid list-none gap-2 p-0">${rows}</ul>${orderNote}</div>`
            : `<p class="m-0 text-body text-muted">${esc(t('No money changes hands: the new items cost what the returned ones did.'))}</p>`
        }
        ${state.payment.error ? `<p class="m-0 rounded-md bg-[var(--danger-soft-bg)] p-2 text-body text-[color:var(--danger)]" role="alert" data-pos-pay-error>${esc(state.payment.error)}</p>` : ''}
        ${blocked ? `<p class="m-0 rounded-md bg-[var(--danger-soft-bg)] p-2 text-body text-[color:var(--danger)]" id="pos-offline-reason">${esc(t('Money cannot go back to a card, e-wallet or receipt while offline. Give a new credit receipt, or refund when you are back online.'))}</p>` : ''}
        <div class="flex gap-2 max-md:sticky max-md:bottom-0 max-md:-mx-4 max-md:-mb-4 max-md:rounded-b-lg max-md:border-t max-md:border-line max-md:bg-surface max-md:p-4" data-pos-end-bar>
          <button type="button" class="lbtn out min-h-12 justify-center" data-action="back-order" data-fk="back-order">${BACK_ICON}${esc(t(state.payment.board ? 'Back to orders' : 'Back to order'))}</button>
          <button type="button" class="lbtn pri lg flex-1 justify-center text-heading" id="pos-pay-take" data-action="refund" data-fk="pos-pay-take"${blocked ? ' disabled aria-describedby="pos-offline-reason"' : ready ? '' : ' disabled'}>${esc(refundLabel(lines, due))}</button>
        </div>
      </section>
    </div>`
  }

  const BANNER = 'm-0 rounded-lg px-4 py-2 text-heading font-semibold'
  const GOOD_BANNER = `${BANNER} bg-[var(--st-post-bg)] text-[var(--st-post-ink)]`

  // Cash still owed to the customer, or when it was paid.
  function deferredMarkup(number) {
    const entry = getDeferredRefund(number)
    if (!entry) return ''
    if (entry.paid)
      return `<p class="${GOOD_BANNER}">${esc(tr('Paid {amount} later, by {name} at {time}', {amount: money(entry.amount), name: entry.paid.by, time: clock(entry.paid.time)}))}</p>`
    return `<p class="${BANNER} bg-[var(--warn-bg)] text-[var(--warn-ink)]">${esc(tr('Pay {amount} later. The customer brings return number {number}.', {amount: money(entry.amount), number}))}</p>`
  }

  function issuedMarkup(refunds) {
    const issued = refunds.find(entry => entry.issued)
    if (!issued) return ''
    return `<div class="grid justify-items-center gap-1 rounded-lg border border-line px-4 py-3">
      <span class="text-small text-muted">${esc(t('Credit receipt'))}</span>
      <bdi dir="ltr" class="text-page-title font-semibold tabular-nums text-ink" data-pos-issued-code>${esc(issued.code)}</bdi>
      <span class="text-body text-ink">${esc(tr('{amount} left to spend', {amount: money(getCreditReceipt(issued.code).balance)}))}</span>
      <span class="text-small text-muted">${esc(t('The printed receipt carries this code as a barcode.'))}</span>
    </div>`
  }

  // A completed return or exchange: what was refunded or paid, the cash to
  // hand over now or later, who did it and when, and why.
  function returnDoneMarkup(sale) {
    const current = sale.order
    const now = sale.refunds.filter(entry => !entry.deferred)
    const refunded = paidAmount(now)
    const owed = paidAmount(sale.refunds.filter(entry => entry.deferred))
    const cashBack = paidAmount(now.filter(entry => entry.method === 'cash'))
    const paid = paidAmount(sale.payments)
    const reason = POS_RETURN_REASONS.find(entry => entry.id === current.returnReason.reason)
    const title = returnDoneTitle(current, sale.refunds)
    const amount = refunded
      ? tr('Refunded {amount}', {amount: money(refunded)})
      : owed
        ? tr('{amount} to pay later', {amount: money(owed)})
        : paid
          ? tr('Paid {amount}', {amount: money(paid)})
          : t('No money changed hands')
    return `<div class="grid items-start gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      ${billMarkup(current, {editable: false})}
      <section class="${PANEL} grid content-start gap-4 p-4" aria-labelledby="pos-done-title">
        <div class="grid justify-items-center gap-2 py-4 text-center">
          <span class="grid size-12 place-items-center rounded-full bg-[var(--st-post-bg)] text-[var(--st-post-ink)]">${icon('i-check', 22)}</span>
          <h2 class="m-0 text-heading font-semibold text-ink" id="pos-done-title">${esc(t(title))}</h2>
          <p class="m-0 text-page-title font-semibold tabular-nums text-ink">${esc(amount)}</p>
          ${cashBack ? `<p class="${GOOD_BANNER}">${esc(tr('Give {amount} in cash', {amount: money(cashBack)}))}</p>` : ''}
          ${deferredMarkup(current.number)}
          ${issuedMarkup(sale.refunds)}
          ${sale.change ? `<p class="${GOOD_BANNER}">${esc(tr('Change {amount}', {amount: money(sale.change)}))}</p>` : ''}
          ${creditLeftMarkup(sale.payments)}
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
    // Pay is on the order panel or, on a phone, on the pay bar: focus goes
    // to the one that is shown.
    const shown = query => [...root.querySelectorAll(query)].find(node => node.getClientRects().length)
    const target =
      (fallback && shown(`#${CSS.escape(fallback)}, [data-fk="${CSS.escape(fallback)}"]`)) ||
      (selector && shown(selector))
    if (!target || target.disabled) return
    target.focus()
    // A code that was refused is replaced by the next one typed or scanned.
    if (target.id === 'pos-credit-code') {
      if (state.payment?.credit?.error) target.select()
      else target.setSelectionRange(target.value.length, target.value.length)
      return
    }
    if (target.id !== 'pos-pay-amount') return
    if (state.payment?.fresh) target.select()
    else target.setSelectionRange(target.value.length, target.value.length)
  }

  function renderWork({focus} = {}) {
    if (!mounted || state.screen === 'points' || state.screen === 'orders') return
    // A redraw replaces the control a running tour points at.
    tour?.dismiss()
    closeImagePreview()
    const previous = focusKeyOf(document.activeElement)
    // A redraw keeps each part of the order screen where it was scrolled.
    const scrolled = new Map([...work.querySelectorAll('[data-pos-scroll]')].map(node => [node.dataset.posScroll, node.scrollTop]))
    root.classList.toggle('pos-fit', state.screen === 'order')
    work.innerHTML =
      state.screen === 'tables'
        ? tablesScreenMarkup()
        : state.screen === 'payment'
          ? paymentMarkup()
          : state.screen === 'done'
            ? doneMarkup()
            : orderMarkup()
    // An order shown for the first time opens at its latest lines.
    work.querySelectorAll('[data-pos-scroll]').forEach(node => {
      node.scrollTop = scrolled.get(node.dataset.posScroll) ?? ('posLatest' in node.dataset ? node.scrollHeight : 0)
    })
    if (state.screen === 'order' && state.tableError) {
      setFieldError(work, 'pos-table', 'Choose a table before payment.')
      work.querySelector('#pos-table-error')?.setAttribute('role', 'alert')
    }
    if (state.screen === 'order' && state.scanError) {
      setFieldError(work, 'pos-item-search', state.scanError)
      work.querySelector('#pos-item-search-error')?.setAttribute('role', 'alert')
    }
    // A refused payment's message fades in once; a redraw of the same refusal stays still.
    fadePayError('pay', work.querySelector('[data-pos-pay-error]'), state.screen === 'payment' ? state.payment.error : '')
    endBarSize.disconnect()
    work.querySelectorAll('[data-pos-end-bar]').forEach(bar => endBarSize.observe(bar))
    syncEndBar()
    if (state.screen === 'tables') tableCanvas.sync()
    else tableCanvas.leave()
    restoreFocus(previous, state.screen === 'done' ? 'pos-new-order' : focus)
    revealAddedLine()
    syncPinned()
    if (pendingCompletion) {
      const event = pendingCompletion
      pendingCompletion = null
      const panel = work.querySelector('section[aria-labelledby="pos-done-title"]')
      if (panel) completionWave.play(event, panel, () => paymentWave(panel))
    }
    fadeSize.disconnect()
    work.querySelectorAll('[data-pos-fade]').forEach(nav => {
      fadeSize.observe(nav)
      syncScrollFade(nav)
    })
  }

  // An added item comes into view in an order that scrolls on its own, below
  // the pinned summary.
  function revealAddedLine() {
    const line = state.addedLine && work.querySelector(`[data-pos-line="${CSS.escape(state.addedLine)}"]`)
    if (!line) return
    state.addedLine = null
    const region = line.closest('[data-pos-scroll]')
    const pinned = region.querySelector('[data-pos-pinned]')?.offsetHeight || 0
    const box = line.getBoundingClientRect()
    const view = region.getBoundingClientRect()
    region.scrollTop += Math.max(0, box.bottom - view.bottom) - Math.max(0, view.top + pinned - box.top)
  }

  function render({focus} = {}) {
    if (!mounted) return
    tour?.dismiss()
    const previous = focusKeyOf(document.activeElement)
    root.dataset.screen = state.screen
    root.classList.toggle('pos-fullscreen', state.fullscreen)
    coverShell(state.fullscreen)
    root.classList.toggle('pos-fit', state.screen === 'order')
    strip.hidden = state.screen === 'points'
    // The point chooser's page heading brings its own space above.
    root.classList.toggle('pt-4', state.screen !== 'points')
    strip.innerHTML = stripMarkup()
    const onPoints = state.screen === 'points'
    const onOrders = state.screen === 'orders'
    const sectioned = ['tables', 'order', 'orders', 'done'].includes(state.screen)
    labelPanel(work, sectioned && !onOrders ? currentTab() : '')
    labelPanel(ordersRegion, onOrders ? 'orders' : '')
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

  let lastTap = null
  function secondTap({detail, clientX, clientY, timeStamp}) {
    if (!detail) return false
    const near = lastTap && timeStamp - lastTap.timeStamp < 400 && Math.hypot(clientX - lastTap.clientX, clientY - lastTap.clientY) < 24
    lastTap = {clientX, clientY, timeStamp}
    return detail > 1 || Boolean(near)
  }

  function onClick(event) {
    if (event.target.matches('[data-pos-dialog-scrim]')) return dismissDialog()
    const rovingButton = event.target.closest('[data-pos-roving] button')
    if (rovingButton) noteRoving(rovingButton)
    const segment = event.target.closest(
      '[data-pos-order-type] button, [data-pos-discount-type] button, [data-pos-line-discount-type] button, [data-pos-sections] button, [data-pos-table-view] button, [data-pos-cash-type] button, [data-pos-refund-as] button, [data-pos-refund-cash] button'
    )
    if (segment) {
      const group = segment.parentElement
      const refocus = attr => root.querySelector(`[${attr}] button[data-value="${CSS.escape(segment.dataset.value)}"]`)?.focus()
      if (group.hasAttribute('data-pos-cash-type')) {
        if (state.dialog.type !== segment.dataset.value) Object.assign(state.dialog, {type: segment.dataset.value, reason: ''})
        renderDialog()
        refocus('data-pos-cash-type')
      } else if (group.hasAttribute('data-pos-refund-as') || group.hasAttribute('data-pos-refund-cash')) {
        const choice = group.hasAttribute('data-pos-refund-as') ? 'as' : 'cash'
        state.payment.refund[choice] = segment.dataset.value
        renderWork()
        refocus(`data-pos-refund-${choice}`)
      } else if (group.hasAttribute('data-pos-line-discount-type')) {
        state.dialog.discount.type = segment.dataset.value
        renderDialog()
        dialogHost.querySelector(`[data-pos-line-discount-type] button[data-value="${CSS.escape(segment.dataset.value)}"]`)?.focus()
      } else if (group.hasAttribute('data-pos-sections')) {
        selectSection(segment.dataset.value)
        if (segment.dataset.value !== 'order') refocus('data-pos-sections')
      } else if (group.hasAttribute('data-pos-table-view')) {
        state.tablesView = segment.dataset.value
        renderWork()
        refocus('data-pos-table-view')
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
    if (!control || control.disabled || control.getAttribute('aria-disabled') === 'true') return
    const {action, id, key, delta, value, number} = control.dataset
    // The second tap of a double tap never moves money or leaves the receipt:
    // a main button can sit under the finger again. Touch screens do not
    // always count taps, so the time and the place are compared too. A key
    // press has no tap count.
    if (secondTap(event) && ['take', 'refund', 'new-order'].includes(action)) return
    // A menu item closes its menu and hands focus back to the trigger first.
    if (strip.contains(control) && control.closest('.mlist')) {
      const trigger = control.closest('.menu').querySelector(':scope > button')
      control.closest('.mlist').classList.remove('open')
      trigger.setAttribute('aria-expanded', 'false')
      trigger.focus()
    }
    const dialogMenu = control.closest('.pos-dialog-more[open], .tables-more[open]')
    if (dialogMenu) {
      dialogMenu.open = false
      dialogMenu.querySelector(':scope > summary').focus()
    }
    const manage = control.closest('.data-page-manage')
    if (manage) {
      manage.open = false
      manage.querySelector(':scope > summary').focus()
    }
    if (action === 'tour') {
      // From the More menu the tour returns focus to the menu's trigger.
      const invoker = control.closest('.menu')?.querySelector(':scope > button') || control
      if (!tour.start(invoker)) toast({tone: 'info', title: 'No guided tour for this page yet'})
      return
    }
    if (action === 'lock') return onLock?.()
    if (action === 'settings') return navigate?.('pos-settings')
    if (action === 'dialog-close') return dismissDialog()
    if (action === 'close-shift') return openCloseDialog(id)
    if (action === 'cash') return openCashDialog()
    if (action === 'cash-key') return pressCashKey(key)
    if (action === 'cash-save') return saveCash()
    if (action === 'customer-new') return openCustomerDialog()
    if (action === 'customer-save') return saveCustomer()
    if (action === 'customer-use') return pickCustomer(getCustomer(id))
    if (action === 'credit-clear') return clearCredit()
    if (action === 'order-head') {
      control.closest('[data-pos-scroll]').scrollTop = 0
      return work.querySelector('#pos-customer').focus()
    }
    if (action === 'shift-key') return pressShiftKey(key)
    if (action === 'shift-open-confirm') return confirmOpening()
    if (action === 'shift-open-start') return startShift()
    if (action === 'shift-transfer') return shiftStep('count', {transfer: getPendingOrders(state.dialog.pointId).map(entry => entry.number)})
    if (action === 'shift-review') return shiftStep('review')
    if (action === 'shift-recount') return shiftStep('count', {entry: ''})
    if (action === 'shift-confirm-count') return confirmClosingCount()
    if (action === 'shift-close') return finishClose()
    if (action === 'shift-order-open') return openUnpaidOrder(Number(number))
    if (action === 'dismiss-notice') {
      state.notice = null
      return render({focus: 'continue'})
    }
    if (action === 'remove-payment') return removePayment(Number(control.dataset.index))
    if ((action === 'points' || action === 'held') && paymentsTaken()) return warnPaymentsTaken()
    if (action === 'dialog-save') return saveItemDialog()
    if (action === 'cancel-confirm') return confirmCancel()
    if (action === 'void-confirm') return confirmVoid()
    if (action === 'send-kitchen') return sendKitchen()
    if (action === 'return-confirm') return confirmReturn()
    if (action === 'return-qty') return changeReturnQty(key, Number(delta))
    if (action === 'table-open') return openTableOrder()
    if (action === 'table-move') return moveTableOrder()
    if (action === 'table-print') return printBill(tableOrder(state.dialog.table))
    if (action === 'table-clean') {
      const {table} = state.dialog
      closeDialog()
      return markClean(table)
    }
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
      return render({focus: state.screen === 'points' ? 'manage' : narrow.matches ? 'more' : 'fullscreen'})
    }
    if (action === 'show-order') return root.querySelector('#pos-order-panel')?.scrollIntoView({block: 'start'})
    if (action === 'input-mode') {
      inputMode.setPreference(value)
      return render({focus: state.screen === 'points' ? 'manage' : 'more'})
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
    else if (action === 'code-key') pressCreditKey(key)
    else if (action === 'quick') quickAmount(value)
    else if (action === 'take') takePaymentNow()
    else if (action === 'refund') completeRefund()
    else if (action === 'back-order') return backFromPayment()
    else if (action === 'new-order') {
      goStart()
      return render({focus: startFocus()})
    }
    else if (action === 'print') return toast({tone: 'info', title: 'Receipt sent to the printer'})
    else if (action === 'print-bill') return printBill()
    else return
    const typedNext = !touchActive() && (action === 'take' || action === 'quick')
    render(typedNext && state.screen === 'payment' ? {focus: paymentFocus()} : {})
  }

  function onChange(event) {
    const target = event.target
    if (target.matches('[data-pos-floor]')) {
      state.floor = target.value
      renderWork()
      return root.querySelector('[data-pos-floor]')?.focus()
    }
    if (state.dialog?.kind === 'cash') {
      if (target.name !== 'pos-cash-reason') return
      state.dialog.reason = target.value
      renderDialog()
      dialogHost.querySelector('input[name="pos-cash-reason"]:checked')?.focus()
      return
    }
    if (state.dialog?.kind === 'customer') return
    if (state.dialog?.kind === 'void') {
      if (target.name !== 'pos-void-reason') return
      state.dialog.reason = target.value
      renderDialog()
      dialogHost.querySelector('input[name="pos-void-reason"]:checked')?.focus()
      return
    }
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
    if (target.name === 'pos-defer-reason') {
      state.payment.refund.reason = target.value
      renderWork()
      work.querySelector('input[name="pos-defer-reason"]:checked')?.focus()
      return
    }
    const current = order()
    if (!current) return
    if (target.id === 'pos-guests') {
      current.guests = target.value
      renderWork({focus: 'pos-guests'})
    } else if (target.id === 'pos-table') {
      const from = current.table
      current.table = target.value
      state.tableError = state.tableError && !target.value
      if (from && target.value && current.lines.length)
        toast({tone: 'ok', title: tr('Order #{number} moved from {from} to {to}', {number: current.number, from, to: target.value})})
      renderWork()
    } else if (target.id === 'pos-discount') {
      current.discount.value = Math.max(0, Number(target.value) || 0)
      if (state.payment && (state.payment.fresh || state.payment.method !== 'cash')) prefillAmount()
      renderWork()
    }
  }

  function onPickCustomer(event) {
    const current = order()
    if (!current || event.detail.id !== 'pos-customer') return
    const picked = getCustomer(event.detail.value)
    if (picked) Object.assign(current, {customer: picked.name, customerId: picked.id})
    syncPinnedText()
  }

  function onInput(event) {
    if (event.target.matches('[data-shift-amount]') && countingDialog()) return setCount(cleanAmount(event.target.value))
    if (state.dialog?.kind === 'cash') {
      if (event.target.id === 'pos-cash-amount') {
        const entry = cleanAmount(event.target.value)
        if (event.target.value !== entry) event.target.value = entry
        setCashEntry(entry)
      } else if (event.target.id === 'pos-cash-note') {
        state.dialog.note = event.target.value
        syncCashSave()
      }
      return
    }
    if (state.dialog?.kind === 'customer') {
      const key = event.target.id === 'pos-customer-name' ? 'name' : 'mobile'
      state.dialog[key] = event.target.value
      setFieldError(dialogHost, event.target.id, '')
      if (key !== 'mobile') return
      const match = findByMobile(state.dialog.mobile)
      dialogHost.querySelector('[data-customer-warning]').innerHTML = moneyViews.customerWarningMarkup(match)
      dialogHost.querySelector('#pos-customer-save').textContent = t(match ? 'Save anyway' : 'Save customer')
      return
    }
    if (event.target.id === 'pos-credit-code' && state.payment?.credit) {
      const checked = state.payment.credit.found
      setCreditCode(event.target.value)
      event.target.value = state.payment.credit.code
      if (checked) return renderWork({focus: 'pos-credit-code'})
      return syncEntry()
    }
    if (event.target.id === 'pos-defer-note' && state.payment) {
      state.payment.refund.note = event.target.value
      const lines = chosenRefunds(order(), state.payment.refund)
      work.querySelector('#pos-pay-take').disabled = refundBlocked(lines) || !refundReady(lines, state.payment.refund)
      return
    }
    if (event.target.id === 'pos-pay-amount' && state.payment) {
      const entry = cleanAmount(event.target.value)
      if (event.target.value !== entry) event.target.value = entry
      Object.assign(state.payment, {entry, fresh: false, error: ''})
      return syncEntry()
    }
    if (event.target.id === 'pos-shift-note' && state.dialog) {
      state.dialog.note = event.target.value
      const next = dialogHost.querySelector('[data-action="shift-open-start"], [data-action="shift-close"]')
      if (next) next.disabled = !state.dialog.note.trim()
      return
    }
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
    if (event.target.id === 'pos-void-note' && state.dialog?.kind === 'void') {
      state.dialog.note = event.target.value
      const confirmButton = dialogHost.querySelector('#pos-void-confirm')
      if (confirmButton) confirmButton.disabled = !voidReady()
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
    root.querySelector('#pos-item-add-hint')?.toggleAttribute('hidden', !state.query)
    if (state.scanError) {
      state.scanError = ''
      setFieldError(root, 'pos-item-search', '')
    }
    const items = root.querySelector('[data-pos-items]')
    if (!items) return
    items.innerHTML = itemsMarkup()
    items.scrollTop = 0
  }

  // Enter takes the payment from the amount box or from no control at all. On
  // a link, a menu or a select it does that control's own job, so the skip
  // link and the breadcrumb never end a sale.
  const takesOnEnter = target => !target.closest('a, button, summary, select, textarea')

  // A cash movement takes the physical keyboard like a count does.
  function cashKey(event) {
    if (!event.target.matches('input:not([type=radio]), textarea') && (/^[0-9.]$/.test(event.key) || event.key === 'Backspace')) {
      event.preventDefault()
      return pressCashKey(event.key === 'Backspace' ? 'back' : event.key)
    }
    if (event.key === 'Enter' && !event.target.matches('button, textarea')) {
      event.preventDefault()
      saveCash()
    }
  }

  // Digits and a scanner type into the receipt code wherever focus is; a
  // digit after a receipt was found starts a new code, so a second scan is
  // only checked, never used.
  function creditKey(event) {
    const typingCode = event.target.id === 'pos-credit-code'
    if (!typingCode && event.target.matches('input, textarea, select')) return
    if (event.ctrlKey || event.metaKey || event.altKey) return
    const {credit} = state.payment
    const redraw = () => render({focus: paymentFocus()})
    if (/^[0-9٠-٩]$/.test(event.key)) {
      if (typingCode) return
      event.preventDefault()
      setCreditCode((credit.found ? '' : credit.code) + event.key)
      return redraw()
    }
    if (event.key === 'Backspace') {
      if (typingCode || credit.found) return
      event.preventDefault()
      pressCreditKey('back')
      return redraw()
    }
    if (event.key === 'Escape') {
      event.preventDefault()
      if (credit.found || credit.code) {
        setCreditCode('')
        return redraw()
      }
      if (state.payment.payments.length) return
      return backFromPayment()
    }
    if (event.key !== 'F12' && !(event.key === 'Enter' && takesOnEnter(event.target))) return
    event.preventDefault()
    takePaymentNow()
    redraw()
  }

  // One Tab stop for the item grid and for the categories; arrows move inside.
  const rovingStop = (group, ids, fallback = ids[0]) => (ids.includes(state.rove[group]) ? state.rove[group] : ids.includes(fallback) ? fallback : ids[0])

  function noteRoving(button) {
    const group = button.closest('[data-pos-roving]')
    state.rove[group.dataset.posRoving] = button.dataset.id
    for (const other of group.querySelectorAll('button')) other.tabIndex = other === button ? 0 : -1
  }

  function moveRoving(group, event) {
    const arrows = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End']
    if (!arrows.includes(event.key) || event.ctrlKey || event.metaKey || event.altKey) return false
    const buttons = [...group.querySelectorAll('button:not(:disabled)')]
    const index = buttons.indexOf(event.target.closest('button'))
    if (index < 0) return false
    const rects = buttons.map(button => button.getBoundingClientRect())
    const centre = at => rects[at].left + rects[at].width / 2
    const forward = getComputedStyle(group).direction === 'rtl' ? 'ArrowLeft' : 'ArrowRight'
    const backward = forward === 'ArrowRight' ? 'ArrowLeft' : 'ArrowRight'
    let next = index
    if (event.key === 'Home') next = 0
    else if (event.key === 'End') next = buttons.length - 1
    else if (event.key === forward) next = Math.min(index + 1, buttons.length - 1)
    else if (event.key === backward) next = Math.max(index - 1, 0)
    else {
      const down = event.key === 'ArrowDown'
      const beyond = buttons.map((button, at) => at).filter(at => (down ? rects[at].top > rects[index].top + 1 : rects[at].top < rects[index].top - 1))
      if (beyond.length) {
        const rowTop = down ? Math.min(...beyond.map(at => rects[at].top)) : Math.max(...beyond.map(at => rects[at].top))
        const row = beyond.filter(at => Math.abs(rects[at].top - rowTop) < 2)
        next = row.reduce((best, at) => (Math.abs(centre(at) - centre(index)) < Math.abs(centre(best) - centre(index)) ? at : best))
      }
    }
    event.preventDefault()
    noteRoving(buttons[next])
    buttons[next].focus()
    if (group.hasAttribute('data-pos-fade')) buttons[next].scrollIntoView({block: 'nearest', inline: 'nearest'})
    return true
  }

  // Between the categories, the items and the order lines: the arrow that
  // points toward the next panel moves there.
  function crossRoving(group, event) {
    if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return false
    const rtl = getComputedStyle(group).direction === 'rtl'
    const forward = rtl ? 'ArrowLeft' : 'ArrowRight'
    const backward = rtl ? 'ArrowRight' : 'ArrowLeft'
    if (event.key !== forward && event.key !== backward) return false
    const stop = name => {
      const buttons = [...work.querySelectorAll(`[data-pos-roving="${name}"] button:not(:disabled)`)]
      return buttons.find(button => button.getAttribute('aria-pressed') === 'true') || buttons.find(button => button.tabIndex === 0) || buttons[0]
    }
    const name = group.dataset.posRoving
    const categories = work.querySelector('[data-pos-roving="categories"]')
    const column = categories && getComputedStyle(categories).flexDirection === 'column'
    const oneColumn = getComputedStyle(group).gridTemplateColumns.split(' ').length === 1
    let target
    if (name === 'categories' && column && event.key === forward) target = stop('items')
    else if (name === 'items' && column && event.key === backward) target = stop('categories')
    else if (name === 'items' && oneColumn && event.key === forward) target = work.querySelector('[data-pos-line]')
    if (!target) return false
    event.preventDefault()
    target.focus()
    return true
  }

  // Keys on an order line, or on a control inside it: E edits, Delete removes,
  // + and - change the quantity, the arrows move between lines, Escape goes
  // back to the item search. They act on the click each control already has.
  function lineShortcut(event) {
    if (event.ctrlKey || event.metaKey || event.altKey || state.dialog) return false
    if (event.target.matches?.('input, textarea, select')) return false
    const line = event.target.closest?.('[data-pos-line]')
    if (!line) return false
    const press = selector => {
      event.preventDefault()
      line.querySelector(selector)?.click()
      return true
    }
    if (event.code === 'KeyE') return press('[data-action="edit-line"]')
    if (event.key === 'Delete' || event.key === 'Backspace') return press('[data-action="remove"]')
    if (event.key === '+' || event.code === 'NumpadAdd' || event.code === 'Equal') return press('[data-action="qty"][data-delta="1"]')
    if (event.key === '-' || event.code === 'NumpadSubtract' || event.code === 'Minus') return press('[data-action="qty"][data-delta="-1"]')
    if (event.key === 'Escape') {
      event.preventDefault()
      root.querySelector('#pos-item-search')?.focus()
      return true
    }
    const lines = [...work.querySelectorAll('[data-pos-line]')]
    const at = lines.indexOf(line)
    const moves = {ArrowUp: at - 1, ArrowDown: at + 1, Home: 0, End: lines.length - 1}
    if (event.target === line && event.key in moves) {
      event.preventDefault()
      lines[Math.max(0, Math.min(lines.length - 1, moves[event.key]))].focus()
      return true
    }
    const rtl = getComputedStyle(line).direction === 'rtl'
    if (event.target === line && event.key === (rtl ? 'ArrowRight' : 'ArrowLeft')) {
      const items = [...work.querySelectorAll('[data-pos-roving="items"] button:not(:disabled)')]
      const back = items.find(button => button.tabIndex === 0) || items[0]
      if (!back) return false
      event.preventDefault()
      back.focus()
      return true
    }
    return false
  }

  // Swiping an order line on a touch screen: toward the end of the line edits
  // it, toward the start removes it (the other way round in right to left).
  // Past a distance the action runs on release, through the same buttons as a
  // tap, so a sent line still asks why. A vertical drag scrolls as before.
  let swipe = null
  const reducedMotion = () => document.documentElement.dataset.motion === 'reduced'

  function swipeLayers(gesture, shown) {
    const armed = Math.abs(shown) >= gesture.reach
    for (const layer of gesture.line.querySelectorAll('[data-swipe-layer]')) {
      const wanted = (layer.dataset.swipeLayer === 'edit') === shown > 0
      layer.style.opacity = wanted ? String(armed ? 1 : 0.55 * Math.min(1, Math.abs(shown) / 40)) : '0'
    }
  }

  function swipeStart(event) {
    if (event.pointerType !== 'touch' || !event.isPrimary || state.dialog) return
    const body = event.target.closest?.('[data-pos-swipe]')
    if (!body) return
    const line = body.closest('[data-pos-line]')
    swipe = {
      body,
      line,
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      shown: 0,
      drag: false,
      sign: getComputedStyle(body).direction === 'rtl' ? -1 : 1,
      canEdit: Boolean(line.querySelector('[data-action="edit-line"]')),
      reach: Math.max(64, Math.min(96, body.offsetWidth * 0.3)),
    }
  }

  function swipeMove(event) {
    if (!swipe || event.pointerId !== swipe.id) return
    const across = (event.clientX - swipe.x) * swipe.sign
    const down = event.clientY - swipe.y
    if (!swipe.drag) {
      if (Math.abs(down) > 10 && Math.abs(down) > Math.abs(across)) return void (swipe = null)
      if (Math.abs(across) < 10 || Math.abs(across) < Math.abs(down)) return
      swipe.drag = true
      try {
        swipe.body.setPointerCapture(event.pointerId)
      } catch {}
      swipe.body.style.transition = 'none'
    }
    const room = swipe.body.offsetWidth * 0.5
    swipe.shown = Math.max(-room, Math.min(swipe.canEdit ? room : 24, across))
    swipe.body.style.transform = `translateX(${swipe.shown * swipe.sign}px)`
    swipeLayers(swipe, swipe.shown)
  }

  function swipeEnd(event) {
    const gesture = swipe
    swipe = null
    if (!gesture?.drag) return
    gesture.body.style.transition = reducedMotion() ? 'none' : 'transform 0.16s ease-out'
    gesture.body.style.transform = ''
    swipeLayers(gesture, 0)
    if (event.type !== 'pointerup' || Math.abs(gesture.shown) < gesture.reach) return
    gesture.line.querySelector(gesture.shown > 0 ? '[data-action="edit-line"]' : '[data-action="remove"]')?.click()
  }

  function handleShortcut(binding, event) {
    // A running tour owns the keyboard: Enter moves it on and never pays.
    if (tour?.isActive()) return true
    if (!mounted || state.screen !== 'order' || state.dialog || event.metaKey || event.ctrlKey || event.altKey) return false
    // The scanner is a keyboard wedge in retail item search. A numeric buffer
    // may be an unfinished barcode; leave it intact until Enter or clearing it.
    if (retail() && event.target.id === 'pos-item-search' && /^\d{8,}$/.test(event.target.value.trim())) return true
    if (binding.id === 'pos-search') {
      root.querySelector('#pos-item-search')?.focus()
      return true
    }
    if (binding.id === 'pay') {
      const current = order()
      if (!(current?.lines.length || current?.returned?.length)) {
        if (!event.repeat) toast({tone: 'info', title: 'No items yet'})
      } else goToPayment()
      return true
    }
    return false
  }

  function onKeydown(event) {
    if (tour?.isActive()) return
    // The shared shortcut route already ran this key (F2, F12): it must not run again on the next screen.
    if (event.defaultPrevented && ['F2', 'F12'].includes(event.key)) return
    if (state.dialog?.kind === 'reserve' && event.key === 'Enter' && event.target.matches?.('input')) {
      event.preventDefault()
      return saveReservation()
    }
    if (mounted && state.dialog?.kind === 'cash' && !event.ctrlKey && !event.metaKey && !event.altKey) return cashKey(event)
    if (state.dialog?.kind === 'customer' && event.key === 'Enter' && event.target.matches?.('input')) {
      event.preventDefault()
      return saveCustomer({fromKey: true})
    }
    if (mounted && countingDialog() && !event.ctrlKey && !event.metaKey && !event.altKey) {
      if (!event.target.matches('input') && (/^[0-9.]$/.test(event.key) || event.key === 'Backspace')) {
        event.preventDefault()
        return pressShiftKey(event.key === 'Backspace' ? 'back' : event.key)
      }
      if (event.key === 'Enter' && !event.target.matches('button')) {
        event.preventDefault()
        if (state.dialog.entry === '') return
        return state.dialog.kind === 'open-shift' ? confirmOpening() : shiftStep('review')
      }
    }
    if (!mounted || state.dialog || document.querySelector('#collab-confirm.open')) return
    if (event.target.closest?.('.dscrim, [role="dialog"]') && !root.contains(event.target)) return
    // Barcode detection and candidate key handling are owned by the shell keyboard.
    if (event.defaultPrevented) return
    // An open menu owns its own keys (shell/menus.js).
    if (event.target.closest?.('.menu')) return
    const tab = event.target.closest?.('[data-pos-sections] [role="tab"]')
    const nextSection = tab && nextTab(tab, event.key)
    if (nextSection) {
      event.preventDefault()
      const {value} = nextSection.dataset
      selectSection(value)
      root.querySelector(`[data-pos-sections] [data-value="${value}"]`)?.focus()
      return
    }
    const typing = event.target.matches?.('input, textarea, select')
    const roving = event.target.closest?.('[data-pos-roving]')
    if (roving && (crossRoving(roving, event) || moveRoving(roving, event))) return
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
      if (lineShortcut(event)) return
      if (event.key === 'Enter' && event.target.id === 'pos-item-search') {
        event.preventDefault()
        const code = normalizeBarcode(event.target.value)
        if (retail() && /^\d{8,}$/.test(code)) return scanBarcode(code)
        const first = visibleItems().find(item => !unavailable(item))
        if (!first) return
        chooseItem(first.id)
        if (!state.dialog) root.querySelector('#pos-item-search')?.select()
      }
      return
    }
    const typingAmount = event.target.id === 'pos-pay-amount'
    // A held Enter or F12 acts once: it never runs on into the next screen.
    if (event.repeat && ['payment', 'done'].includes(state.screen) && ['Enter', 'F12'].includes(event.key))
      return event.preventDefault()
    if (state.screen === 'payment' && state.payment.credit && !refunding()) return creditKey(event)
    if (state.screen !== 'payment' || (typing && !typingAmount && event.target.id !== 'pos-credit-code')) return
    if (refunding()) {
      if (event.key === 'Escape') {
        event.preventDefault()
        state.screen = 'order'
        state.payment = null
        return render({focus: 'pay'})
      }
      if (event.key === 'F12' || (event.key === 'Enter' && takesOnEnter(event.target))) {
        event.preventDefault()
        completeRefund()
        render({focus: 'pos-pay-take'})
      }
      return
    }
    // The first digit replaces a fresh amount wherever the caret was put.
    if (typingAmount && state.payment.fresh && /^[0-9٠-٩.٫]$/.test(event.key) && !event.ctrlKey && !event.metaKey) return event.target.select()
    if (!typingAmount && (/^[0-9]$/.test(event.key) || event.key === '.')) pressKey(event.key)
    else if (!typingAmount && event.key === 'Backspace') pressKey('back')
    else if (event.key === 'Enter' && takesOnEnter(event.target)) takePaymentNow()
    else if (event.key === 'F12') takePaymentNow()
    else if (event.key === 'Escape' && !state.payment.payments.length) {
      event.preventDefault()
      return backFromPayment()
    } else return
    event.preventDefault()
    render({focus: paymentFocus()})
  }

  function readControls() {
    const checked = (id, fallback) => document.getElementById(id)?.checked ?? fallback
    state.offline = checked('pos-offline', false)
    state.cardDecline = checked('pos-card-decline', false)
    state.cashDenied = checked('pos-cash-denied', false)
  }

  // Right-click (or Shift+F10) on a table or an order line: a shortcut to
  // what the table dialog and the line's buttons already offer.
  function tableMenuItems(element) {
    if (state.moving || state.dialog) return []
    const id = element.dataset.id
    const table = tablePlan.find(entry => entry.id === id)
    const current = table && tableOrder(id)
    if (!table) return []
    if (!current) return table.needsCleaning ? [{id: 'clean', label: t('Mark as clean'), icon: 'i-spark'}] : []
    if (current.pointId !== state.pointId) return []
    return [
      {id: 'open', label: t('Open order'), icon: 'i-doc'},
      ...(current.lines.length
        ? [
            {id: 'move', label: t('Move to another table'), icon: 'i-location'},
            {id: 'print', label: t('Print bill'), icon: 'i-print'},
          ]
        : []),
    ]
  }

  function runTableMenu(action, id) {
    if (action === 'clean') return markClean(id)
    if (action === 'print') return printBill(tableOrder(id))
    state.dialog = {kind: 'table', table: id}
    return action === 'open' ? openTableOrder() : moveTableOrder()
  }

  const LINE_MENU = [
    ['edit-line', '', 'Edit', 'i-edit'],
    ['qty', '1', 'Increase quantity', 'i-plus'],
    ['qty', '-1', 'Decrease quantity', 'i-minus'],
    ['remove', '', 'Remove', 'i-trash'],
  ]
  const lineButton = (line, action, delta) => line.querySelector(`[data-action="${action}"]${delta ? `[data-delta="${delta}"]` : ''}`)
  const lineMenuItems = line =>
    state.dialog
      ? []
      : LINE_MENU.flatMap(([action, delta, label, iconName]) => {
          const button = lineButton(line, action, delta)
          return button ? [{id: `${action}${delta}`, label: t(label), icon: iconName, danger: action === 'remove', disabled: button.disabled}] : []
        })
  const contextAbort = new AbortController()
  bindContextMenu({root, target: '[data-action="table"]', items: tableMenuItems, onPick: (id, element) => runTableMenu(id, element.dataset.id), signal: contextAbort.signal})
  // A touch screen has swipe and the buttons; a long press stays the browser's.
  bindContextMenu({
    root,
    target: '[data-pos-line]',
    items: lineMenuItems,
    skip: touchActive,
    onPick: (id, line) => {
      const match = LINE_MENU.find(([action, delta]) => `${action}${delta}` === id)
      lineButton(line, match[0], match[1])?.click()
    },
    signal: contextAbort.signal,
  })

  const onOpenPoint = event => openPoint(event.detail.id)
  const onOpenOrder = event => openOrderFromList(event.detail.id)
  // The commands of a point's or an order's right-click menu.
  const onRowAction = ({detail}) => {
    if (detail.context === 'pos') {
      if (detail.command === 'open') openPoint(detail.key)
      else if (detail.command === 'close-shift') openCloseDialog(detail.key)
    } else if (detail.context === 'posOrders' && detail.command === 'open') openOrderFromList(detail.key)
  }
  const onOrderMoveCheck = event => {
    const entry = getOrderByNumber(Number(event.detail.key))
    event.detail.allowed = Boolean(entry) && !moveRefusal(entry, event.detail.toStatus)
  }
  const onOrderMove = event => moveOrder(Number(event.detail.key), event.detail.toStatus)
  root.addEventListener('click', onClick)
  root.addEventListener('change', onChange)
  root.addEventListener('input', onInput)
  root.addEventListener('search-select:pick', onPickCustomer)
  root.addEventListener('pointerdown', swipeStart)
  root.addEventListener('pointermove', swipeMove)
  root.addEventListener('pointerup', swipeEnd)
  root.addEventListener('pointercancel', swipeEnd)
  const unbindSearchSelect = bindSearchSelect(root)
  work.addEventListener('scroll', syncPinned, {capture: true, passive: true})
  work.addEventListener('scroll', event => event.target.matches?.('[data-pos-fade]') && syncScrollFade(event.target), {capture: true, passive: true})
  document.addEventListener('pos:open-point', onOpenPoint)
  document.addEventListener('pos:open-order', onOpenOrder)
  document.addEventListener('pos:row-action', onRowAction)
  document.addEventListener('pos:order-move-check', onOrderMoveCheck)
  document.addEventListener('pos:order-move', onOrderMove)
  // Only the count dialogs change their markup with the input mode.
  const unsubscribeInput = inputMode.subscribe(({changed}) => {
    if (!changed || !mounted) return
    render()
    if (countingDialog()) renderDialog()
  })
  document.getElementById('pos-offline')?.addEventListener('change', event => setOffline(event.target.checked))
  document.getElementById('pos-card-decline')?.addEventListener('change', event => {
    state.cardDecline = event.target.checked
  })
  document.getElementById('pos-scan-item')?.addEventListener('click', () => mounted && simulateScan(false))
  document.getElementById('pos-scan-unknown')?.addEventListener('click', () => mounted && simulateScan(true))
  document.getElementById('pos-scan-receipt')?.addEventListener('click', () => mounted && simulateReceiptScan())
  document.getElementById('pos-scan-credit')?.addEventListener('click', () => mounted && simulateCreditScan())
  document.getElementById('pos-end-shift')?.addEventListener('click', () => mounted && endShiftWithoutCount())
  document.getElementById('pos-cash-denied')?.addEventListener('change', event => {
    state.cashDenied = event.target.checked
    if (state.dialog?.kind === 'cash') closeDialog()
    if (mounted) render()
  })

  return {
    handleShortcut,
    // What the guided tour needs to pick its steps for the screen on show.
    tourContext: () => {
      const mine = points.find(point => point.status === 'mine')
      const current = ['order', 'payment', 'done'].includes(state.screen) ? order() : null
      const currentTotal = current ? totalsOf(current).total : null
      const startPoint = points.find(point => point.status === 'available' && pointReadiness(point).canOpen)
      return {
        screen: state.dialog ? 'dialog' : state.screen,
        retail: Boolean(retail()),
        hasShift: Boolean(mine),
        closing: Boolean(mine && activeShift(mine.id)?.closing),
        startPointId: startPoint?.id,
        moving: Boolean(state.moving),
        needsTable: Boolean(current && current.type === 'dine-in' && !current.table),
        returning: Boolean(current?.returnOf),
        empty: Boolean(current && !current.lines.length && !current.returned?.length),
        refund: Boolean(current?.returnOf && currentTotal < 0),
        exchange: Boolean(current?.returnOf && currentTotal === 0),
        canceled: current?.status === 'canceled',
      }
    },
    syncTour: () => render(),
    isBarcodeScanActive: event => mounted && !state.dialog && ((state.screen === 'order' || state.screen === 'payment') && retail())
      && !event?.target?.matches?.('select'),
    handleBarcodeCandidate,
    handleBarcodeCandidateAbort,
    handleBarcodeScan,
    id: 'pos',
    get roots() {
      return mounted ? [root] : []
    },
    activate(data) {
      readControls()
      const pageContent = document.querySelector('.page-content')
      if (!root.isConnected) pageContent.append(root)
      root.hidden = false
      mounted = true
      keyAbort = new AbortController()
      document.addEventListener('keydown', onKeydown, {signal: keyAbort.signal})
      narrow.addEventListener('change', onPhoneLayoutChange, {signal: keyAbort.signal})
      window.addEventListener('resize', syncPinned, {signal: keyAbort.signal})
      window.addEventListener('resize', () => state.screen === 'tables' && tableCanvas.sync(), {signal: keyAbort.signal})
      stripSize.observe(strip)
      const popover = document.getElementById('customer-image-popover')
      imagePreview = popover ? createImagePreview({popover}) : null
      if (data?.seatTable) seatArrivingGuests(data.seatTable)
      else if (data?.showTables) showTables()
      else render()
      unsubscribeLocale ??= locale.subscribe(() => {
        render()
        redrawDialog()
      })
    },
    deactivate() {
      tour?.dismiss()
      scanSession = null
      unsubscribeLocale?.()
      unsubscribeLocale = null
      keyAbort?.abort()
      keyAbort = null
      imagePreview?.dispose()
      imagePreview = null
      stripSize.disconnect()
      fadeSize.disconnect()
      endBarSize.disconnect()
      closeDialog()
      leaveEmptiedOrder()
      listInstance?.deactivate()
      ordersListInstance?.deactivate()
      state.fullscreen = false
      root.classList.remove('pos-fullscreen')
      coverShell(false)
      mounted = false
      root.remove()
    },
    dispose() {
      this.deactivate()
      tableCanvas.destroy()
      unsubscribeInput()
      unbindSearchSelect()
      contextAbort.abort()
      root.removeEventListener('search-select:pick', onPickCustomer)
      root.removeEventListener('pointerdown', swipeStart)
      root.removeEventListener('pointermove', swipeMove)
      root.removeEventListener('pointerup', swipeEnd)
      root.removeEventListener('pointercancel', swipeEnd)
      document.removeEventListener('pos:open-point', onOpenPoint)
      document.removeEventListener('pos:open-order', onOpenOrder)
      document.removeEventListener('pos:row-action', onRowAction)
      document.removeEventListener('pos:order-move-check', onOrderMoveCheck)
      document.removeEventListener('pos:order-move', onOrderMove)
    },
  }
}
