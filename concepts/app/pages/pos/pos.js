// Point of Sale, restaurant first. One top strip (cashier, shift, held
// orders, connection, touch mode, full screen) sits over three screens:
// the POS points (the shared data-list, cards by default), one point's
// order screen, and payment, which ends on the paid summary.
// Touch mode is a device setting: it only exists on a touch-capable
// device and makes every control at least 44px. Keyboard use is always
// on: F2 finds an item, Enter adds it, F12 pays.
// The page never adds a scrollport of its own: `.page-content` scrolls,
// the category column sticks to the top and the order total and Pay
// stick to the bottom.
import {
  POS_BRANCHES,
  POS_CATEGORIES,
  POS_CURRENT_CASHIER,
  POS_CUSTOMERS,
  POS_ITEMS,
  POS_ORDER_TYPES,
  POS_POINT_STATUSES,
  POS_POINTS,
  POS_TABLES,
  POS_VAT_RATE,
} from '../../prototype/fixtures/pos.js'
import {
  FIELD_CLASS,
  SECTION_TITLE_CLASS,
  emptyState,
  escapeHtml,
  field,
  icon,
  searchBox,
  segmented,
  selectInput,
  setFieldError,
  switchInput,
  textarea,
} from '../../components/collab/fields.js'
import {createConfirm} from '../../components/collab/panel.js'
import {orderTotals, paidAmount, remainingAmount, round, takePayment, unitPrice} from './order-math.js'

const METHODS = [
  {id: 'cash', label: 'Cash', icon: 'i-cash'},
  {id: 'card', label: 'Card', icon: 'i-card'},
  {id: 'wallet', label: 'E-wallet', icon: 'i-wallet'},
]
const KEYPAD = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'back']
const QUICK_CASH = ['full', '50', '100', '200', '500']
const ORDER_TYPE_ICON = {'dine-in': 'i-bowl', takeaway: 'i-archive', delivery: 'i-location'}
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

export function createPos({t, locale, formatCurrency, formatDate = value => value, toast, trapFocus, releaseFocus, listInstance}) {
  const confirm = createConfirm()
  const root = document.createElement('div')
  root.className = ROOT_CLASS
  root.innerHTML = `
    <p class="sr-only" aria-live="polite" data-pos-live></p>
    <header class="md:sticky md:top-0 md:z-[5] md:bg-[var(--bg)]" data-pos-strip></header>
    <section class="flex flex-col gap-3" data-pos-points>
      <div class="grid gap-4" data-pos-points-head></div>
      <div class="canvas" id="pos-list-canvas"></div>
      <div class="fnav fnav-list" id="pos-list-fnav"></div>
    </section>
    <div class="flex min-h-0 flex-1 flex-col" data-pos-work hidden></div>
    <div data-pos-dialog></div>`
  const strip = root.querySelector('[data-pos-strip]')
  const pointsRegion = root.querySelector('[data-pos-points]')
  const pointsHead = root.querySelector('[data-pos-points-head]')
  const canvas = root.querySelector('#pos-list-canvas')
  const listFooter = root.querySelector('#pos-list-fnav')
  const work = root.querySelector('[data-pos-work]')
  const dialogHost = root.querySelector('[data-pos-dialog]')
  const live = root.querySelector('[data-pos-live]')

  const points = POS_POINTS.map(point => ({...point}))
  const orders = new Map()
  const held = []
  let nextNumber = 1045
  const state = {
    screen: 'points',
    branch: 'all',
    pointId: null,
    category: 'all',
    query: '',
    touchDevice: true,
    touchMode: true,
    offline: false,
    cardDecline: false,
    fullscreen: false,
    tableError: false,
    payment: null,
    sale: null,
    dialog: null,
  }
  let mounted = false
  let unsubscribeLocale = null
  let keyAbort = null
  const stripSize = new ResizeObserver(() => root.style.setProperty('--pos-strip-h', `${strip.offsetHeight}px`))

  const esc = value => escapeHtml(String(value ?? ''))
  const tr = (key, values = {}) =>
    Object.entries(values).reduce((text, [name, value]) => text.replaceAll(`{${name}}`, value), t(key))
  const money = value => formatCurrency(value)
  const touchActive = () => state.touchDevice && state.touchMode
  const itemById = id => POS_ITEMS.find(item => item.id === id)
  const pointById = id => points.find(point => point.id === id)
  const currentPoint = () => pointById(state.pointId) || points.find(point => point.status === 'mine')
  const order = () => orders.get(state.pointId)
  const totalsOf = current => orderTotals(current.lines, {discount: current.discount, vatRate: POS_VAT_RATE})
  const pointHeld = () => held.filter(entry => entry.pointId === state.pointId)
  const clock = time =>
    new Date(time).toLocaleTimeString(locale.getLocale?.() === 'ar' ? 'ar-EG' : 'en-GB', {hour: '2-digit', minute: '2-digit'})
  const vatLabel = () => tr('VAT {rate}', {rate: `${Math.round(POS_VAT_RATE * 100)}%`})
  const announce = message => {
    live.textContent = ''
    requestAnimationFrame(() => (live.textContent = message))
  }

  /* ---------- order state ---------- */

  function newOrder(point) {
    return {
      pointId: point.id,
      number: nextNumber++,
      time: Date.now(),
      type: point.orderTypes[0],
      customer: POS_CUSTOMERS[0],
      table: '',
      guests: '2',
      lines: [],
      discount: {type: 'percent', value: 0},
    }
  }

  const lineKey = spec => [spec.itemId, spec.size, [...spec.addons].sort().join('+'), spec.note.trim()].join('|')

  function addLine(spec, qty = 1) {
    const current = order()
    const item = itemById(spec.itemId)
    const key = lineKey(spec)
    const existing = current.lines.find(line => line.key === key)
    if (existing) existing.qty += qty
    else current.lines.push({...spec, addons: [...spec.addons], note: spec.note.trim(), key, qty, unit: unitPrice(item, spec)})
    announce(tr('{item} added', {item: t(item.name)}))
  }

  function chooseItem(id) {
    const item = itemById(id)
    if (!item || item.soldOut) return
    if (item.options) openItemDialog({itemId: id})
    else {
      addLine({itemId: id, size: '', addons: [], note: ''})
      renderWork()
    }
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
      point.shiftStart = clock(Date.now())
      toast({tone: 'ok', title: 'Shift started', body: t(point.name)})
    }
    state.pointId = id
    if (!orders.has(id)) orders.set(id, newOrder(point))
    state.screen = 'order'
    state.category = 'all'
    state.query = ''
    render({focus: touchActive() ? null : 'pos-item-search'})
  }

  function startNewOrder() {
    orders.set(state.pointId, newOrder(currentPoint()))
    state.screen = 'order'
    state.payment = null
    state.sale = null
    state.tableError = false
    render({focus: touchActive() ? null : 'pos-item-search'})
  }

  function holdOrder() {
    const current = order()
    if (!current.lines.length) return
    held.push(current)
    orders.set(state.pointId, newOrder(currentPoint()))
    toast({tone: 'ok', title: 'Order held', body: tr('Order #{number}', {number: current.number})})
    render()
  }

  function resumeOrder(number) {
    const index = held.findIndex(entry => entry.number === number)
    if (index === -1) return
    const [resumed] = held.splice(index, 1)
    const current = order()
    if (current.lines.length) held.push(current)
    orders.set(state.pointId, resumed)
    closeDialog()
    state.screen = 'order'
    render()
  }

  async function cancelOrder() {
    const current = order()
    if (!current.lines.length) return
    const ok = await confirm({
      title: 'Cancel this order?',
      body: 'Every item in the order will be removed.',
      confirmLabel: 'Cancel order',
      tone: 'danger',
    })
    if (!ok) return
    orders.set(state.pointId, newOrder(currentPoint()))
    toast({tone: 'ok', title: 'Order cancelled'})
    render()
  }

  function goToPayment() {
    const current = order()
    if (state.screen !== 'order' || !current.lines.length) return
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

  function finishSale() {
    const current = order()
    const point = currentPoint()
    const payments = state.payment.payments
    const cash = payments.filter(entry => entry.method === 'cash')
    point.cashBalance = round(point.cashBalance + paidAmount(cash))
    if (state.offline) point.unsynced += 1
    state.sale = {
      order: current,
      totals: totalsOf(current),
      payments,
      change: round(cash.reduce((sum, entry) => sum + entry.change, 0)),
      offline: state.offline,
    }
    state.screen = 'done'
    toast({tone: 'ok', title: 'Payment complete'})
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
    state.dialog = {
      kind: 'item',
      itemId,
      editKey,
      size: line?.size || item.options?.sizes?.[0]?.id || '',
      addons: [...(line?.addons || [])],
      note: line?.note || '',
      qty: line?.qty || 1,
    }
    renderDialog()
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
    if (dialog.editKey) current.lines = current.lines.filter(line => line.key !== dialog.editKey)
    addLine({itemId: dialog.itemId, size: dialog.size, addons: dialog.addons, note: dialog.note}, dialog.qty)
    closeDialog()
    renderWork()
  }

  function dialogPrice() {
    const dialog = state.dialog
    return round(unitPrice(itemById(dialog.itemId), dialog) * dialog.qty)
  }

  function optionRow({type, name, value, checked, label, extra = ''}) {
    return `<label class="flex min-h-10 cursor-pointer items-center justify-between gap-3 rounded-md border border-line bg-surface px-3 has-[:checked]:border-[var(--accent-line)] has-[:checked]:bg-[var(--accent-soft)] has-[:focus-visible]:[box-shadow:0_0_0_3px_var(--accent-soft)] ${TOUCH}">
      <span class="flex items-center gap-2 text-body text-ink"><input type="${type}" name="${name}" value="${esc(value)}"${checked ? ' checked' : ''} class="size-4 accent-[var(--accent)]">${esc(t(label))}</span>
      <span class="text-small text-muted tabular-nums">${extra}</span>
    </label>`
  }

  function stepper({label, value, decrease, increase, min = 1}) {
    return `<div class="inline-flex items-center gap-1" role="group" aria-label="${esc(label)}">
      <button type="button" class="ibtn border border-line ${TOUCH_ICON}" ${decrease} aria-label="${esc(t('Decrease quantity'))}"${value <= min ? ' disabled' : ''}>${icon('i-minus', 14)}</button>
      <span class="min-w-8 text-center text-body font-semibold tabular-nums" data-pos-stepper-value>${value}</span>
      <button type="button" class="ibtn border border-line ${TOUCH_ICON}" ${increase} aria-label="${esc(t('Increase quantity'))}">${icon('i-plus', 14)}</button>
    </div>`
  }

  function dialogShell({title, subtitle, body, footer}) {
    return `<div class="dscrim open fixed inset-0 z-[140] flex items-center justify-center bg-[var(--scrim)] p-4 backdrop-blur-[4px]" data-pos-dialog-scrim>
      <div class="dlg flex w-[min(480px,96vw)] flex-col overflow-hidden rounded-xl" role="dialog" aria-modal="true" aria-labelledby="pos-dialog-title">
        <div class="dhd flex items-start gap-3">
          <div class="min-w-0"><h3 id="pos-dialog-title">${title}</h3>${subtitle ? `<p class="dhd-subtitle">${subtitle}</p>` : ''}</div>
          <button type="button" class="ibtn ms-auto ${TOUCH_ICON}" data-action="dialog-close" aria-label="${esc(t('Close'))}">${icon('i-x', 15)}</button>
        </div>
        <div class="dlg-inner flex min-h-0 flex-col overflow-auto">
          <div class="dbody grid gap-4 p-4">${body}</div>
          ${footer ? `<div class="dfoot flex flex-wrap items-center gap-2 border-t border-line p-4">${footer}</div>` : ''}
        </div>
      </div>
    </div>`
  }

  function itemDialogMarkup() {
    const dialog = state.dialog
    const item = itemById(dialog.itemId)
    const sizes = item.options?.sizes || []
    const addons = item.options?.addons || []
    const sizeGroup = sizes.length
      ? `<fieldset class="m-0 grid gap-2 border-0 p-0"><legend class="${SECTION_TITLE_CLASS}">${esc(t('Size'))}</legend>${sizes
          .map(size =>
            optionRow({type: 'radio', name: 'pos-size', value: size.id, checked: size.id === dialog.size, label: size.label, extra: size.delta ? `+${money(size.delta)}` : ''})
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
    const body = `${sizeGroup}${addonGroup}
      ${field({id: 'pos-item-note', label: 'Note for the kitchen', control: textarea({id: 'pos-item-note', value: dialog.note, rows: 2, placeholder: t('For example: no onions')})})}
      <div class="flex items-center justify-between gap-3"><span class="${SECTION_TITLE_CLASS} mb-0!">${esc(t('Quantity'))}</span>${stepper({label: t('Quantity'), value: dialog.qty, decrease: 'data-action="dialog-qty" data-delta="-1"', increase: 'data-action="dialog-qty" data-delta="1"'})}</div>`
    const footer = `<p class="m-0 text-body text-muted">${esc(t('Item total'))} <strong class="text-heading text-ink tabular-nums" data-pos-dialog-price>${esc(money(dialogPrice()))}</strong></p>
      <span class="ms-auto flex gap-2">
        <button type="button" class="lbtn out ${TOUCH}" data-action="dialog-close">${esc(t('Cancel'))}</button>
        <button type="button" class="lbtn pri ${TOUCH}" data-action="dialog-save">${esc(t(dialog.editKey ? 'Update item' : 'Add to order'))}</button>
      </span>`
    return dialogShell({title: esc(t(item.name)), subtitle: esc(tr('From {price}, before VAT', {price: money(item.price)})), body, footer})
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
    dialogHost.innerHTML = state.dialog.kind === 'held' ? heldDialogMarkup() : itemDialogMarkup()
    trapFocus?.(dialogHost.querySelector('.dlg'))
  }

  function syncDialogTotals() {
    const price = dialogHost.querySelector('[data-pos-dialog-price]')
    if (price) price.textContent = money(dialogPrice())
    const value = dialogHost.querySelector('[data-pos-stepper-value]')
    if (value) value.textContent = state.dialog.qty
    const decrease = dialogHost.querySelector('[data-action="dialog-qty"][data-delta="-1"]')
    if (decrease) decrease.disabled = state.dialog.qty <= 1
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

  /* ---------- order screen ---------- */

  function visibleItems() {
    const query = state.query.trim().toLowerCase()
    return POS_ITEMS.filter(item => {
      if (state.category === 'favorite' && !item.favorite) return false
      if (!['all', 'favorite'].includes(state.category) && item.category !== state.category) return false
      return !query || item.name.toLowerCase().includes(query) || t(item.name).toLowerCase().includes(query)
    })
  }

  const categoryCount = id =>
    id === 'all' ? POS_ITEMS.length : id === 'favorite' ? POS_ITEMS.filter(item => item.favorite).length : POS_ITEMS.filter(item => item.category === id).length

  function categoriesMarkup() {
    return POS_CATEGORIES.map(
      category => `<button type="button" class="${PICK_CLASS} flex-none px-3 py-2 md:min-h-16 md:flex-col md:items-start md:justify-center md:gap-1 ${TOUCH}" data-action="category" data-id="${category.id}" data-fk="category-${category.id}" aria-pressed="${state.category === category.id}">
        ${icon(category.icon, 16)}<span>${esc(t(category.label))}</span><span class="text-small font-normal text-muted">${categoryCount(category.id)}</span>
      </button>`
    ).join('')
  }

  const qtyInOrder = id => order().lines.filter(line => line.itemId === id).reduce((sum, line) => sum + line.qty, 0)

  function itemTag(item) {
    if (item.soldOut) return `<span class="badge gray">${esc(t('Sold out'))}</span>`
    if (item.options) return `<span class="badge gray">${esc(t('Options'))}</span>`
    return ''
  }

  function itemPrice(item) {
    return item.options ? tr('From {price}', {price: money(item.price)}) : money(item.price)
  }

  function itemTile(item) {
    const count = qtyInOrder(item.id)
    return `<li class="min-w-0"><button type="button" id="pos-item-${item.id}" class="flex h-full min-h-24 w-full flex-col justify-between gap-2 rounded-lg border p-3 text-start hover:border-[var(--accent-line)] disabled:cursor-not-allowed disabled:opacity-60 ${FOCUS_RING} [.pos-touch_&]:min-h-28 ${count ? 'border-[var(--accent-line)] bg-[var(--accent-soft)]' : 'border-line bg-surface'}" data-action="item" data-id="${item.id}"${item.soldOut ? ' disabled' : ''}>
      <span class="flex items-start justify-between gap-2"><span class="text-body font-semibold text-ink [overflow-wrap:anywhere]">${esc(t(item.name))}</span>${count ? `<span class="badge fix flex-none">×${count}</span>` : ''}</span>
      <span class="flex flex-wrap items-center justify-between gap-1.5"><span class="text-body text-ink tabular-nums">${esc(itemPrice(item))}</span>${itemTag(item)}</span>
    </button></li>`
  }

  function itemRow(item) {
    const count = qtyInOrder(item.id)
    const category = POS_CATEGORIES.find(entry => entry.id === item.category)
    return `<li><button type="button" id="pos-item-${item.id}" class="flex min-h-10 w-full items-center gap-3 rounded-md px-2 text-start hover:bg-[var(--line-2)] disabled:cursor-not-allowed disabled:opacity-60 ${FOCUS_RING} ${TOUCH}" data-action="item" data-id="${item.id}"${item.soldOut ? ' disabled' : ''}>
      <span class="min-w-0 flex-1 truncate text-body font-medium text-ink">${esc(t(item.name))}</span>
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
    const size = item.options?.sizes?.find(option => option.id === line.size)
    const addons = line.addons.map(id => item.options.addons.find(option => option.id === id).label)
    return [size?.label, ...addons].filter(Boolean).map(label => t(label)).join(' · ')
  }

  function lineMarkup(line) {
    const item = itemById(line.itemId)
    const name = t(item.name)
    const key = esc(line.key)
    const details = lineDetails(line)
    return `<li class="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-2 border-b border-[var(--line-2)] px-3 py-2">
      <div class="inline-flex items-center gap-0.5" role="group" aria-label="${esc(tr('Quantity of {item}', {item: name}))}">
        <button type="button" class="ibtn ${TOUCH_ICON}" data-action="qty" data-key="${key}" data-delta="-1" data-fk="dec-${key}" aria-label="${esc(t('Decrease quantity'))}">${icon('i-minus', 14)}</button>
        <span class="min-w-6 text-center text-body font-semibold tabular-nums">${line.qty}</span>
        <button type="button" class="ibtn ${TOUCH_ICON}" data-action="qty" data-key="${key}" data-delta="1" data-fk="inc-${key}" aria-label="${esc(t('Increase quantity'))}">${icon('i-plus', 14)}</button>
      </div>
      <div class="min-w-0 pt-1">
        <p class="m-0 text-body font-semibold text-ink [overflow-wrap:anywhere]">${esc(name)}</p>
        ${details ? `<p class="m-0 text-small text-muted">${esc(details)}</p>` : ''}
        ${line.note ? `<p class="m-0 text-small text-muted">${esc(tr('Note: {note}', {note: line.note}))}</p>` : ''}
        ${item.options ? `<button type="button" class="mt-0.5 border-0 bg-transparent p-0 text-small font-medium text-accent hover:underline ${FOCUS_RING} ${TOUCH}" data-action="edit-line" data-key="${key}" data-fk="edit-${key}">${esc(t('Edit options'))}</button>` : ''}
      </div>
      <div class="flex flex-col items-end gap-0.5">
        <span class="pt-1 text-body font-semibold tabular-nums">${esc(money(line.unit * line.qty))}</span>
        <button type="button" class="ibtn danger ${TOUCH_ICON}" data-action="remove" data-key="${key}" aria-label="${esc(tr('Remove {item}', {item: name}))}">${icon('i-trash', 14)}</button>
      </div>
    </li>`
  }

  function totalsMarkup(totals, {size = 'large'} = {}) {
    const row = (label, value) =>
      `<div class="flex items-center justify-between gap-3"><dt class="text-body text-muted">${esc(label)}</dt><dd class="m-0 text-body tabular-nums text-ink">${esc(value)}</dd></div>`
    return `<dl class="m-0 grid gap-1">
      ${row(t('Subtotal'), money(totals.subtotal))}
      ${totals.discount ? row(t('Discount'), `−${money(totals.discount)}`) : ''}
      ${row(vatLabel(), money(totals.vat))}
      <div class="mt-1 flex items-center justify-between gap-3 border-t border-line pt-2"><dt class="text-heading font-semibold text-ink">${esc(t('Total'))}</dt><dd class="m-0 ${size === 'large' ? 'text-page-title' : 'text-heading'} font-semibold tabular-nums text-ink">${esc(money(totals.total))}</dd></div>
    </dl>`
  }

  function orderHeaderMarkup(current, point) {
    const types = point.orderTypes.map(id => {
      const type = POS_ORDER_TYPES.find(entry => entry.id === id)
      return [type.id, type.label, ORDER_TYPE_ICON[type.id]]
    })
    const dineIn = current.type === 'dine-in'
    const tables = [['', 'Choose a table'], ...POS_TABLES.map(table => [table, table])]
    return `<div class="grid gap-3 border-b border-line p-3">
      <div class="flex flex-wrap items-baseline justify-between gap-2">
        <h2 class="m-0 text-heading font-semibold text-ink" id="pos-order-title">${esc(tr('Order #{number}', {number: current.number}))}</h2>
        <span class="text-small text-muted">${esc(clock(current.time))}</span>
      </div>
      ${types.length > 1 ? `<div class="[&>div]:flex [&_button]:flex-1 [&_button]:justify-center [.pos-touch_&_button]:min-h-11">${segmented({label: 'Order type', views: types, current: current.type, dataAttr: 'data-pos-order-type'})}</div>` : `<p class="m-0 inline-flex items-center gap-1.5 text-body text-ink">${icon(types[0][2], 14)}${esc(t(types[0][1]))}</p>`}
      <div class="grid gap-3 [.pos-touch_&_select]:h-11">
        ${field({id: 'pos-customer', label: 'Customer', control: selectInput({id: 'pos-customer', value: current.customer, options: POS_CUSTOMERS.map(name => [name, name])})})}
        ${
          dineIn
            ? `<div class="grid grid-cols-2 gap-3">
                ${field({id: 'pos-table', label: 'Table', required: true, control: selectInput({id: 'pos-table', value: current.table, options: tables})})}
                ${field({id: 'pos-guests', label: 'Guests', control: selectInput({id: 'pos-guests', value: current.guests, options: GUESTS.map(count => [count, count])})})}
              </div>`
            : ''
        }
      </div>
    </div>`
  }

  function orderMarkup() {
    const point = currentPoint()
    const current = order()
    const totals = totalsOf(current)
    const empty = !current.lines.length
    const keyboardHints = touchActive()
      ? ''
      : `<p class="m-0 flex flex-wrap gap-x-4 gap-y-1 text-small text-muted"><span><kbd class="rounded border border-line bg-[var(--line-2)] px-1.5 font-mono text-caption">F2</kbd> ${esc(t('Find an item'))}</span><span><kbd class="rounded border border-line bg-[var(--line-2)] px-1.5 font-mono text-caption">Enter</kbd> ${esc(t('Add the first match'))}</span><span><kbd class="rounded border border-line bg-[var(--line-2)] px-1.5 font-mono text-caption">F12</kbd> ${esc(t('Pay'))}</span></p>`
    const lines = empty
      ? emptyState({iconName: 'i-bowl', title: 'No items yet', body: touchActive() ? 'Tap an item to add it to the order.' : 'Find an item with F2, then press Enter.'})
      : `<ul class="m-0 list-none p-0" aria-label="${esc(t('Order items'))}">${current.lines.map(lineMarkup).join('')}</ul>`
    return `<div class="grid flex-1 items-start gap-3 md:grid-cols-[minmax(0,1fr)_minmax(300px,360px)] md:items-stretch xl:grid-cols-[minmax(0,1fr)_400px]">
      <section class="${PANEL} flex min-w-0 flex-col gap-3 p-3" aria-labelledby="pos-menu-title">
        <h2 class="sr-only" id="pos-menu-title">${esc(t('Menu'))}</h2>
        <div class="grid gap-2 [&_label]:max-w-none [.pos-touch_&_label]:min-h-11">${searchBox({id: 'pos-item-search', label: 'Search items', value: state.query})}${keyboardHints}</div>
        <div class="grid min-w-0 gap-3 md:grid-cols-[120px_minmax(0,1fr)] md:items-start">
          <nav class="flex min-w-0 gap-2 overflow-x-auto pb-1 md:sticky md:top-[calc(var(--pos-strip-h,0px)_+_var(--ds-space-100))] md:flex-col md:overflow-visible md:pb-0" aria-label="${esc(t('Categories'))}">${categoriesMarkup()}</nav>
          <div class="min-w-0" data-pos-items>${itemsMarkup()}</div>
        </div>
      </section>
      <aside class="${PANEL} flex min-w-0 flex-col" id="pos-order-panel" aria-labelledby="pos-order-title">
        ${orderHeaderMarkup(current, point)}
        <div class="flex-1">${lines}</div>
        <div class="sticky bottom-0 grid gap-3 rounded-b-lg border-t border-line bg-surface p-3">
          ${totalsMarkup(totals)}
          <button type="button" class="lbtn pri min-h-12 w-full justify-center text-heading" id="pos-pay" data-action="pay" data-fk="pay"${empty ? ' disabled' : ''}>${esc(empty ? t('Pay') : tr('Pay {total}', {total: money(totals.total)}))}${touchActive() ? '' : ' <kbd class="ms-2 rounded border border-[var(--accent-line)] px-1.5 font-mono text-caption">F12</kbd>'}</button>
          <div class="grid grid-cols-2 gap-2">
            <button type="button" class="lbtn out justify-center ${TOUCH}" data-action="hold" data-fk="hold"${empty ? ' disabled' : ''}>${icon('i-clock', 14)}${esc(t('Hold'))}</button>
            <button type="button" class="lbtn out danger justify-center ${TOUCH}" data-action="cancel-order" data-fk="cancel-order"${empty ? ' disabled' : ''}>${icon('i-x', 14)}${esc(t('Cancel order'))}</button>
          </div>
        </div>
      </aside>
      <div class="sticky bottom-0 flex items-center gap-3 rounded-lg border border-line bg-surface p-3 [box-shadow:var(--shadow-1)] md:hidden">
        <a href="#pos-order-panel" class="min-w-0 flex-1 text-body text-accent">${esc(tr('{count} items', {count: totals.count}))} · <strong class="tabular-nums">${esc(money(totals.total))}</strong></a>
        <button type="button" class="lbtn pri min-h-11 justify-center" data-action="pay"${empty ? ' disabled' : ''}>${esc(t('Pay'))}</button>
      </div>
    </div>`
  }

  /* ---------- payment and the paid summary ---------- */

  function billMarkup(current, {editable}) {
    const totals = totalsOf(current)
    const type = POS_ORDER_TYPES.find(entry => entry.id === current.type)
    const facts = [
      [t('Order type'), t(type.label)],
      ...(current.type === 'dine-in' ? [[t('Table'), current.table], [t('Guests'), current.guests]] : []),
      [t('Customer'), t(current.customer)],
    ]
    const payments = state.payment?.payments || state.sale?.payments || []
    const discount = current.discount
    const discountControl = editable
      ? `<div class="grid gap-2">
          <span class="${SECTION_TITLE_CLASS} mb-0!">${esc(t('Order discount'))}</span>
          <div class="flex flex-wrap items-end gap-2 [.pos-touch_&_:is(input,button)]:min-h-11">
            ${segmented({label: 'Discount type', views: [['percent', 'Percent'], ['amount', 'Amount']], current: discount.type, dataAttr: 'data-pos-discount-type'})}
            <div class="${FIELD_CLASS} w-32"><label class="sr-only" for="pos-discount">${esc(t('Discount value'))}</label><input id="pos-discount" type="number" min="0" step="0.01" inputmode="decimal" value="${discount.value || ''}" placeholder="0"${payments.length ? ' disabled' : ''}></div>
          </div>
          ${payments.length ? `<p class="m-0 text-small text-muted">${esc(t('The discount is locked after the first payment.'))}</p>` : ''}
        </div>`
      : ''
    const paymentList = payments.length
      ? `<div class="grid gap-1 border-t border-line pt-3"><span class="${SECTION_TITLE_CLASS} mb-1!">${esc(t('Payments'))}</span>${payments
          .map(
            entry =>
              `<div class="flex items-center justify-between gap-3 text-body"><span class="inline-flex items-center gap-1.5">${icon(METHODS.find(method => method.id === entry.method).icon, 14)}${esc(t(METHODS.find(method => method.id === entry.method).label))}</span><span class="tabular-nums">${esc(money(entry.amount))}</span></div>`
          )
          .join('')}</div>`
      : ''
    return `<section class="${PANEL} grid content-start gap-4 p-4" aria-labelledby="pos-bill-title">
      <div class="flex flex-wrap items-baseline justify-between gap-2">
        <h2 class="m-0 text-heading font-semibold text-ink" id="pos-bill-title">${esc(tr('Order #{number}', {number: current.number}))}</h2>
        <span class="text-small text-muted">${esc(clock(current.time))}</span>
      </div>
      <dl class="m-0 grid grid-cols-2 gap-x-4 gap-y-2 rounded-lg bg-[var(--line-2)] p-3 sm:grid-cols-4">${facts
        .map(([label, value]) => `<div class="min-w-0"><dt class="text-small text-muted">${esc(label)}</dt><dd class="m-0 truncate text-body font-semibold text-ink">${esc(value)}</dd></div>`)
        .join('')}</dl>
      <ul class="m-0 grid list-none gap-2 p-0" aria-label="${esc(t('Order items'))}">${current.lines
        .map(line => {
          const details = lineDetails(line)
          return `<li class="grid grid-cols-[auto_minmax(0,1fr)_auto] gap-2 text-body"><span class="font-semibold tabular-nums">${line.qty}×</span><span class="min-w-0"><span class="block text-ink [overflow-wrap:anywhere]">${esc(t(itemById(line.itemId).name))}</span>${details ? `<span class="block text-small text-muted">${esc(details)}</span>` : ''}${line.note ? `<span class="block text-small text-muted">${esc(tr('Note: {note}', {note: line.note}))}</span>` : ''}</span><span class="tabular-nums">${esc(money(line.unit * line.qty))}</span></li>`
        })
        .join('')}</ul>
      ${discountControl}
      <div class="border-t border-dashed border-line pt-3">${totalsMarkup(totals, {size: 'medium'})}</div>
      ${paymentList}
    </section>`
  }

  function paymentMarkup() {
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
    const sale = state.sale
    return `<div class="grid items-start gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      ${billMarkup(sale.order, {editable: false})}
      <section class="${PANEL} grid content-start gap-4 p-4" aria-labelledby="pos-done-title">
        <div class="grid justify-items-center gap-2 py-4 text-center">
          <span class="grid size-12 place-items-center rounded-full bg-[var(--st-post-bg)] text-[var(--st-post-ink)]">${icon('i-check', 22)}</span>
          <h2 class="m-0 text-heading font-semibold text-ink" id="pos-done-title">${esc(t('Payment complete'))}</h2>
          <p class="m-0 text-page-title font-semibold tabular-nums text-ink">${esc(money(sale.totals.total))}</p>
          ${sale.change ? `<p class="m-0 rounded-lg bg-[var(--st-post-bg)] px-4 py-2 text-heading font-semibold text-[var(--st-post-ink)]">${esc(tr('Change {amount}', {amount: money(sale.change)}))}</p>` : ''}
          ${sale.offline ? `<p class="m-0 text-small text-muted">${esc(t('Saved on this device. It will sync when the connection is back.'))}</p>` : ''}
        </div>
        <div class="flex gap-2">
          <button type="button" class="lbtn out min-h-12 justify-center" data-action="print" data-fk="print">${icon('i-print', 14)}${esc(t('Print receipt'))}</button>
          <button type="button" class="lbtn pri min-h-12 flex-1 justify-center text-heading" id="pos-new-order" data-action="new-order" data-fk="pos-new-order">${esc(t('New order'))}</button>
        </div>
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
    if (!mounted || state.screen === 'points') return
    const previous = focusKeyOf(document.activeElement)
    work.innerHTML =
      state.screen === 'payment' ? paymentMarkup() : state.screen === 'done' ? doneMarkup() : orderMarkup()
    if (state.screen === 'order' && state.tableError) {
      setFieldError(work, 'pos-table', 'Choose a table before payment.')
      work.querySelector('#pos-table-error')?.setAttribute('role', 'alert')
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
    pointsRegion.hidden = !onPoints
    work.hidden = onPoints
    if (onPoints) {
      pointsHead.innerHTML = pointsHeadMarkup()
      syncList()
      restoreFocus(previous, focus)
    } else {
      listInstance?.deactivate()
      renderWork({focus})
      if (!focus) restoreFocus(previous)
    }
    if (state.dialog && !dialogHost.firstElementChild) renderDialog()
  }

  /* ---------- events ---------- */

  function onClick(event) {
    if (event.target.matches('[data-pos-dialog-scrim]')) return closeDialog()
    const segment = event.target.closest('[data-pos-branches] button, [data-pos-order-type] button, [data-pos-discount-type] button')
    if (segment) {
      const group = segment.parentElement
      if (group.hasAttribute('data-pos-branches')) {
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
    if (action === 'dialog-qty') {
      state.dialog.qty = Math.max(1, state.dialog.qty + Number(delta))
      return syncDialogTotals()
    }
    if (action === 'resume') return resumeOrder(Number(number))
    if (action === 'open-point') return openPoint(id)
    if (action === 'points') {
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
    if (action === 'qty') return changeQuantity(key, Number(delta))
    if (action === 'remove') return removeLine(key)
    if (action === 'edit-line') return openItemDialog({itemId: order().lines.find(line => line.key === key).itemId, editKey: key})
    if (action === 'pay') return goToPayment()
    if (action === 'hold') return holdOrder()
    if (action === 'cancel-order') return cancelOrder()
    if (action === 'method') return selectMethod(id)
    if (action === 'key') pressKey(key)
    else if (action === 'quick') quickAmount(value)
    else if (action === 'take') takePaymentNow()
    else if (action === 'back-order') {
      state.screen = 'order'
      state.payment = null
      return render({focus: 'pay'})
    } else if (action === 'new-order') return startNewOrder()
    else if (action === 'print') return toast({tone: 'info', title: 'Receipt sent to the printer'})
    else return
    render()
  }

  function onChange(event) {
    const target = event.target
    if (target.id === 'pos-touch-switch') return setTouchMode(target.checked)
    if (state.dialog?.kind === 'item') {
      if (target.name === 'pos-size') state.dialog.size = target.value
      else if (target.name === 'pos-addon')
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
      current.table = target.value
      state.tableError = state.tableError && !target.value
      renderWork()
    } else if (target.id === 'pos-discount') {
      current.discount.value = Math.max(0, Number(target.value) || 0)
      if (state.payment) state.payment.entry = state.payment.method === 'cash' ? state.payment.entry : String(paymentRemaining())
      renderWork()
    }
  }

  function onInput(event) {
    if (event.target.id === 'pos-item-note' && state.dialog) state.dialog.note = event.target.value
    if (event.target.id !== 'pos-item-search') return
    state.query = event.target.value
    const items = root.querySelector('[data-pos-items]')
    if (items) items.innerHTML = itemsMarkup()
  }

  function onKeydown(event) {
    if (!mounted || state.dialog || document.querySelector('#collab-confirm.open')) return
    if (event.target.closest?.('.dscrim, [role="dialog"]') && !root.contains(event.target)) return
    const typing = event.target.matches?.('input, textarea, select')
    if (state.screen === 'order') {
      if (event.key === 'F2') {
        event.preventDefault()
        root.querySelector('#pos-item-search')?.focus()
      } else if (event.key === 'F12') {
        event.preventDefault()
        goToPayment()
      } else if (event.key === 'Enter' && event.target.id === 'pos-item-search') {
        event.preventDefault()
        const first = visibleItems().find(item => !item.soldOut)
        if (!first) return
        chooseItem(first.id)
        if (!state.dialog) root.querySelector('#pos-item-search')?.select()
      }
      return
    }
    if (state.screen !== 'payment' || typing) return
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
  root.addEventListener('click', onClick)
  root.addEventListener('change', onChange)
  root.addEventListener('input', onInput)
  document.addEventListener('pos:open-point', onOpenPoint)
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
      state.fullscreen = false
      root.classList.remove('pos-fullscreen')
      mounted = false
      root.remove()
    },
    dispose() {
      this.deactivate()
      document.removeEventListener('pos:open-point', onOpenPoint)
    },
  }
}
