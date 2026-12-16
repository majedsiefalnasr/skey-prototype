// Follow delivery orders: the delivery coordinator's screen. Every delivery
// order whose items went to the kitchen is on the shared list (List, Cards,
// Kanban) with the stage it is in: Preparing and Ready follow the Chef display;
// the coordinator gives a ready order to a driver (Out for delivery), then
// marks it Delivered, or Not delivered with a reason, which can be sent again.
// The delivery stage is separate from payment: a cash on delivery order stays
// unpaid, and the cashier receives its cash from the driver elsewhere.
import {
  POS_DELIVERY_FAILURES,
  POS_DELIVERY_LATE_MINUTES,
  POS_DRIVERS,
  POS_POINTS,
  POS_PRICES_INCLUDE_VAT,
  POS_VAT_RATE,
} from '../../prototype/fixtures/pos.js'
import {
  assignDriver,
  deliveryStage,
  getDeliveryOrders,
  markDelivered,
  markNotDelivered,
  onOrdersChange,
  sendAgain,
  sendOut,
} from './orders-store.js'
import {escapeHtml, field, icon, selectInput, textarea} from '../../components/collab/fields.js'
import {TOUCH, createDialogShell, redrawDialogIn} from './dialog-shell.js'
import {orderTotals} from './order-math.js'
import {pageHead} from '../../components/page-head.js'

const ROOT_CLASS = 'delivery-orders-view flex min-h-0 flex-1 flex-col gap-3'
const FOCUS_RING = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus'
const AGE_TICK_MS = 30000
const ON_ITS_WAY = ['preparing', 'ready', 'out']

// Needing attention first: ready orders without a driver, then failed ones, then the rest by stage.
const STAGE_PRIORITY = {ready: 0, failed: 1, preparing: 2, out: 3, delivered: 4}
const STAGE_LABEL = {
  preparing: 'Preparing',
  ready: 'Ready',
  out: 'Out for delivery',
  delivered: 'Delivered',
  failed: 'Not delivered',
}
const STAGE_TONE = {preparing: 'gray', ready: 'warn', out: 'info', delivered: 'ok', failed: 'warn'}

export function createDeliveryOrders({t, locale, formatCurrency, toast, trapFocus, releaseFocus, listInstance}) {
  const root = document.createElement('div')
  root.className = ROOT_CLASS
  root.innerHTML = `
    <p class="sr-only" aria-live="polite" data-delivery-live></p>
    <header data-delivery-strip></header>
    <div class="canvas" data-delivery-canvas></div>
    <div class="fnav fnav-list" data-delivery-fnav></div>
    <div data-delivery-dialog></div>
  `
  const strip = root.querySelector('[data-delivery-strip]')
  const canvas = root.querySelector('[data-delivery-canvas]')
  const footer = root.querySelector('[data-delivery-fnav]')
  const live = root.querySelector('[data-delivery-live]')
  const dialogHost = root.querySelector('[data-delivery-dialog]')
  const dialogShell = createDialogShell(t)

  let mounted = false
  let dialog = null
  let ageTimer = null
  let unsubscribeOrders = null
  let unsubscribeLocale = null

  const esc = value => escapeHtml(String(value ?? ''))
  const tr = (key, values = {}) =>
    Object.entries(values).reduce((text, [name, value]) => text.replaceAll(`{${name}}`, String(value)), t(key))
  const minutesSince = time => Math.max(0, Math.floor((Date.now() - time) / 60000))
  const driverName = id => POS_DRIVERS.find(driver => driver.id === id)?.name ?? ''

  function totalOf(order) {
    if (order.sale?.totals) return order.sale.totals.total
    const business = POS_POINTS.find(point => point.id === order.pointId).business
    return orderTotals(order.lines, {discount: order.discount, vatRate: POS_VAT_RATE, vatIncluded: POS_PRICES_INCLUDE_VAT[business]}).total
  }

  // How long the order has been in its stage, as the card's Time fact.
  const ageText = (kind, since) => (kind === 'out' ? tr('Out for {count} min', {count: minutesSince(since)}) : tr('{count} min ago', {count: minutesSince(since)}))

  const driverPicker = order =>
    `<div class="rec-field">${selectInput({
      id: `delivery-driver-${order.number}`,
      value: order.delivery?.driverId ?? '',
      options: [['', 'Choose a driver'], ...POS_DRIVERS.map(driver => [driver.id, driver.name])],
      extra: {'data-action': 'assign-driver', 'data-order': order.number, 'aria-label': tr('Driver for order #{number}', {number: order.number})},
    })}</div>`

  const failureReason = order =>
    order.delivery.reason === 'other' ? order.delivery.note : t(POS_DELIVERY_FAILURES.find(entry => entry.id === order.delivery.reason)?.label ?? 'Other')

  // The same next step as the card's buttons, for the row's menu.
  function menuItems(order, stage) {
    if (stage === 'ready') return [{command: 'send-out', icon: 'i-next', label: t('Send out'), disabled: !order.delivery?.driverId}]
    if (stage === 'out') return [{command: 'deliver', icon: 'i-check', label: t('Delivered')}, {command: 'fail', icon: 'i-x', label: t('Not delivered')}]
    if (stage === 'failed') return [{command: 'again', icon: 'i-undo', label: t('Send again')}]
    return []
  }

  // The next step, as the footer of a card and of a board card.
  function footerMarkup(order, stage) {
    const number = esc(order.number)
    const button = (action, label, className, name) =>
      `<button type="button" class="lbtn ${className} w-full justify-center ${TOUCH}" data-action="${action}" data-order="${number}" aria-label="${esc(tr(name, {number: order.number}))}">${esc(t(label))}</button>`
    if (stage === 'preparing') return `<p class="m-0 text-small text-muted">${esc(t('The kitchen is preparing it.'))}</p>`
    if (stage === 'ready') {
      const send = `<button type="button" class="lbtn pri w-full justify-center ${TOUCH}" data-action="send-out" data-order="${number}" aria-label="${esc(tr('Send order #{number} out for delivery', {number: order.number}))}"${order.delivery?.driverId ? '' : ' disabled'}>${icon('i-next', 14)}${esc(t('Send out'))}</button>`
      return driverPicker(order) + send
    }
    if (stage === 'out')
      return `<div class="flex gap-2">${button('deliver', 'Delivered', 'pri flex-1', 'Mark order #{number} as delivered')}${button('fail', 'Not delivered', 'out flex-1', 'Mark order #{number} as not delivered')}</div>`
    if (stage === 'failed') return `<p class="m-0 text-small text-muted">${esc(failureReason(order))}</p>${button('again', 'Send again', 'pri', 'Send order #{number} again')}`
    return `<p class="m-0 text-small text-muted">${esc(t('Delivered'))}</p>`
  }

  function orderRow(order) {
    const stage = deliveryStage(order)
    const driver = driverName(order.delivery?.driverId)
    const cod = order.status !== 'paid'
    const late = ON_ITS_WAY.includes(stage) && minutesSince(order.time) > POS_DELIVERY_LATE_MINUTES
    const outAt = order.delivery?.outAt
    const total = formatCurrency(totalOf(order))
    const units = order.lines.reduce((sum, line) => sum + line.qty, 0)
    const numberLabel = tr('Order #{number}', {number: order.number})
    const area = order.delivery?.area ?? ''
    const row = {
      id: String(order.number),
      number: numberLabel,
      numberLabel,
      customer: t(order.customer),
      area,
      address: order.delivery?.address ?? '',
      units,
      total,
      totalValue: totalOf(order),
      driverId: order.delivery?.driverId || 'none',
      driverName: driver || t('No driver'),
      paymentKey: cod ? 'cod' : 'prepaid',
      paymentLabel: t(cod ? 'Cash on delivery' : 'Prepaid'),
      lateKey: late ? 'late' : 'ontime',
      late,
      age: stage === 'out' && outAt ? ageText('out', outAt) : ageText('taken', order.time),
      ageLabel: stage === 'out' && outAt ? ageText('out', outAt) : ageText('taken', order.time),
      status: stage,
      statusLabel: t(STAGE_LABEL[stage]),
      statusTone: STAGE_TONE[stage],
      sortOrder: `${STAGE_PRIORITY[stage]}${String(order.time).padStart(16, '0')}`,
      footerHtml: footerMarkup(order, stage),
    }
    row.menu = menuItems(order, stage)
    row.driverPickerHtml = stage === 'ready' ? driverPicker(order) : ''
    row.failureReason = stage === 'failed' ? failureReason(order) : ''
    row.face = {
      title: numberLabel,
      subtitle: `${row.customer} · ${area}`,
      total,
      facts: [
        [t('Driver'), row.driverName],
        [t('Payment'), row.paymentLabel],
        [t('Time'), row.late ? `${row.ageLabel} · ${t('Late')}` : row.ageLabel],
      ],
      plain: true,
      action: `<div class="grid gap-2">${row.footerHtml}</div>`,
    }
    return row
  }

  function stripMarkup() {
    return pageHead({t, section: t('POS System Management'), title: t('Follow delivery orders'), context: 'deliveryOrders'})
  }

  function announce(message) {
    live.textContent = ''
    requestAnimationFrame(() => (live.textContent = message))
  }

  function failureNote() {
    const required = dialog.reason === 'other'
    return field({id: 'delivery-failure-note', label: 'Note', required, control: textarea({
      id: 'delivery-failure-note', value: dialog.note, rows: 2, required, placeholder: t(required ? 'Say what happened' : 'Optional'),
    })})
  }

  // Why it was not delivered: a reason from the list, and a note when it is Other.
  function failureMarkup() {
    const radios = POS_DELIVERY_FAILURES.map(
      reason => `<label class="flex min-h-10 cursor-pointer items-center gap-2 rounded-md border border-line bg-surface px-3 has-[:checked]:border-[var(--accent-line)] has-[:checked]:bg-[var(--accent-soft)] has-[:focus-visible]:[box-shadow:0_0_0_3px_var(--accent-soft)] ${TOUCH}">
        <input type="radio" name="delivery-failure-reason" value="${esc(reason.id)}"${reason.id === dialog.reason ? ' checked' : ''} class="size-4 accent-[var(--accent)]"><span class="text-body text-ink">${esc(t(reason.label))}</span>
      </label>`
    ).join('')
    const body = `<p class="m-0 text-body text-muted">${esc(t('The order goes to Not delivered. It can be sent again from there.'))}</p>
      <fieldset class="m-0 grid gap-2 border-0 p-0"><legend class="mb-2 text-xs font-semibold uppercase tracking-[.04em] text-faint">${esc(t('Reason'))} <span aria-hidden="true" class="text-[color:var(--danger)]">*</span></legend>${radios}</fieldset>
      ${failureNote()}`
    const footerHtml = `<span class="ms-auto flex gap-2">
      <button type="button" class="lbtn out ${TOUCH}" data-action="dialog-close">${esc(t('Keep out for delivery'))}</button>
      <button type="button" class="lbtn pri ${TOUCH}" id="delivery-failure-confirm" data-action="fail-confirm"${failureReady() ? '' : ' disabled'}>${esc(t('Not delivered'))}</button>
    </span>`
    return dialogShell({
      title: esc(t('Why was it not delivered?')),
      subtitle: esc(tr('Order #{number}', {number: dialog.number})),
      body,
      footer: footerHtml,
    })
  }

  const failureReady = () => Boolean(dialog.reason) && (dialog.reason !== 'other' || dialog.note.trim())

  function openFailureDialog(number) {
    dialog = {number, reason: '', note: '', opener: document.activeElement}
    dialogHost.innerHTML = failureMarkup()
    trapFocus?.(dialogHost.querySelector('.dlg'))
    dialogHost.querySelector('input[name="delivery-failure-reason"]').focus()
  }

  // A language change redraws the open dialog in the new language, with what was entered.
  const redrawDialog = () => dialog && redrawDialogIn(dialogHost, failureMarkup(), trapFocus)

  function closeDialog() {
    if (!dialog) return
    const {opener} = dialog
    dialog = null
    dialogHost.innerHTML = ''
    releaseFocus?.()
    if (opener?.isConnected) opener.focus()
  }

  function confirmFailure() {
    if (!failureReady()) return
    const {number, reason, note} = dialog
    closeDialog()
    if (markNotDelivered(number, reason, note.trim())) announce(tr('Order #{number} was not delivered', {number}))
  }

  function run(command, number) {
    if (command === 'send-out' && sendOut(number)) announce(tr('Order #{number} is out for delivery', {number}))
    else if (command === 'deliver' && markDelivered(number)) announce(tr('Order #{number} was delivered', {number}))
    else if (command === 'fail') openFailureDialog(number)
    else if (command === 'again' && sendAgain(number)) announce(tr('Order #{number} is ready again', {number}))
  }

  function bindEvents() {
    canvas.addEventListener('click', event => {
      const action = event.target.closest('[data-action]')
      if (!action || action.tagName === 'SELECT') return
      run(action.dataset.action, Number(action.dataset.order))
    })
    document.addEventListener('pos:row-action', ({detail}) => detail.context === 'deliveryOrders' && run(detail.command, Number(detail.key)))
    canvas.addEventListener('change', event => {
      const select = event.target.closest('select[data-action="assign-driver"]')
      if (select) assignDriver(Number(select.dataset.order), select.value)
    })
    dialogHost.addEventListener('click', event => {
      if (event.target.matches('[data-pos-dialog-scrim]') || event.target.closest('[data-action="dialog-close"]')) closeDialog()
      else if (event.target.closest('[data-action="fail-confirm"]')) confirmFailure()
    })
    dialogHost.addEventListener('change', event => {
      if (!dialog || !event.target.matches('input[name="delivery-failure-reason"]')) return
      dialog.reason = event.target.value
      dialogHost.querySelector('[data-field="delivery-failure-note"]').outerHTML = failureNote()
      dialogHost.querySelector('#delivery-failure-confirm').disabled = !failureReady()
    })
    dialogHost.addEventListener('input', event => {
      if (!dialog || event.target.id !== 'delivery-failure-note') return
      dialog.note = event.target.value
      dialogHost.querySelector('#delivery-failure-confirm').disabled = !failureReady()
    })
    dialogHost.addEventListener('keydown', event => {
      if (event.key === 'Escape') closeDialog()
    })
  }

  // Redrawing removes the focused control; return focus to the search or order action.
  function render() {
    const held = canvas.contains(document.activeElement) ? document.activeElement : null
    const searching = held?.matches('[data-list-search]')
    const keep = held?.closest('[data-action]')?.dataset
    const byKeyboard = held?.matches(':focus-visible')
    strip.innerHTML = stripMarkup()
    listInstance.setRows(getDeliveryOrders().map(orderRow))
    listInstance.activate({root: canvas, footer})
    if (searching && !held.isConnected) {
      const search = canvas.querySelector('[data-list-search]')
      search?.focus({preventScroll: true})
      search?.setSelectionRange(held.selectionStart, held.selectionEnd, held.selectionDirection)
    } else if (keep && !held.isConnected) {
      const target =
        [...canvas.querySelectorAll('[data-action]')].find(el => el.dataset.action === keep.action && el.dataset.order === keep.order) ??
        canvas.querySelector(`[data-list-row-key="${CSS.escape(keep.order)}"]`)
      target?.focus({preventScroll: !byKeyboard})
    }
  }

  function mount() {
    if (mounted) return
    mounted = true
    unsubscribeOrders = onOrdersChange(() => mounted && render())
    unsubscribeLocale = locale.subscribe(() => {
      render()
      redrawDialog()
    })
    // A redraw would close an open driver list, so the clock waits while one is in use.
    ageTimer = setInterval(() => !dialog && document.activeElement?.tagName !== 'SELECT' && render(), AGE_TICK_MS)
    render()
  }

  function deactivate() {
    if (!mounted) return
    closeDialog()
    unsubscribeOrders?.()
    unsubscribeLocale?.()
    listInstance.deactivate()
    clearInterval(ageTimer)
    ageTimer = null
    mounted = false
    root.remove()
  }

  bindEvents()

  return {
    id: 'delivery-orders',
    get roots() {
      return mounted ? [root] : []
    },
    activate() {
      const pageContent = document.querySelector('.page-content')
      if (!root.isConnected) pageContent.append(root)
      root.hidden = false
      mount()
    },
    deactivate,
    dispose: deactivate,
  }
}
