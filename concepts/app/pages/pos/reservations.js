// Reservations screen for the restaurant POS.
// Lists today's table bookings, on the shared data-list, with arrival and
// cancel actions. A booking ends when its guests arrive (seated at the point of
// sale) or it is cancelled. The floor is the list's quick filter.
// A reservation shared with POS is edited here too (one booking per table).
import {POS_FLOORS} from '../../prototype/fixtures/pos.js'
import {
  getOrders,
  getTablePlan,
  onOrdersChange,
} from './orders-store.js'
import {
  escapeHtml,
  icon,
} from '../../components/collab/fields.js'
import {createConfirm} from '../../components/collab/panel.js'

const TOUCH = 'touch:min-h-11'

const RES_ROOT = 'reservations-view flex min-h-0 flex-1 flex-col gap-3 pb-4'

export function createReservations({t, locale, toast, navigate, listInstance}) {
  const confirm = createConfirm()
  const tablePlan = getTablePlan()
  const root = document.createElement('div')
  root.className = RES_ROOT
  root.innerHTML = `
    <p class="sr-only" aria-live="polite" data-res-live></p>
    <header data-res-head></header>
    <div class="canvas" id="reservations-canvas"></div>
    <div class="fnav fnav-list" id="reservations-fnav"></div>`
  const head = root.querySelector('[data-res-head]')
  const canvas = root.querySelector('#reservations-canvas')
  const footer = root.querySelector('#reservations-fnav')
  const live = root.querySelector('[data-res-live]')

  let mounted = false
  let unsubscribeLocale = null
  let unsubscribeOrders = null

  const esc = value => escapeHtml(String(value ?? ''))
  const tr = (key, values) => {
    let text = t(key)
    if (values) Object.entries(values).forEach(([name, value]) => {
      text = text.replaceAll('{' + name + '}', String(value))
    })
    return text
  }

  function todaysBookings() {
    return tablePlan
      .filter(table => table.reservation)
      .map(table => ({
        ...table.reservation,
        tableId: table.id,
        floor: table.floor,
        seats: table.seats,
        occupied: isOccupied(table.id),
      }))
      .sort((a, b) => a.time.localeCompare(b.time))
  }

  function isOccupied(tableId) {
    return getOrders().some(o => o.type === 'dine-in' && o.table === tableId && (o.status === 'open' || o.status === 'hold'))
  }

  function announce(message) {
    live.textContent = ''
    requestAnimationFrame(() => { live.textContent = message })
  }

  function floorLabel(id) {
    const floor = POS_FLOORS.find(f => f.id === id)
    return floor ? t(floor.label) : id
  }

  function bookingActions(b) {
    return '<button type="button" class="lbtn pri ' + TOUCH + '" data-action="arrive" data-table="' + esc(b.tableId) + '" aria-label="' + esc(tr('Guests arrived for table {table}', {table: b.tableId})) + '"' + (b.occupied ? ' disabled aria-describedby="res-occupied-' + esc(b.tableId) + '"' : '') + '>' + icon('i-check', 14) + esc(t('Guests arrived')) + '</button>' +
      '<button type="button" class="lbtn out ' + TOUCH + '" data-action="cancel" data-table="' + esc(b.tableId) + '" aria-label="' + esc(tr('Cancel reservation for table {table}', {table: b.tableId})) + '">' + icon('i-x', 14) + esc(t('Cancel')) + '</button>'
  }

  // One row of the shared list per booking. The row's status is its floor.
  function bookingRow(b) {
    return {
      id: b.tableId,
      tableName: tr('Table {table}', {table: b.tableId}),
      name: b.name,
      time: b.time,
      guestsLabel: String(b.guests),
      floor: b.floor,
      floorLabel: floorLabel(b.floor),
      seatsLabel: String(b.seats),
      phone: b.phone || '',
      note: b.note || '',
      occupied: b.occupied,
      statusLabel: b.occupied ? t('Occupied') : '',
      status: b.floor,
      sortOrder: b.time,
      actionHtml: bookingActions(b),
    }
  }

  function headMarkup() {
    const bookings = todaysBookings()
    const guests = bookings.reduce((sum, b) => sum + Number(b.guests || 0), 0)
    return '<div class="phead flex items-start gap-5 px-4 [.d1_&]:[padding:var(--ds-space-150)_0] flex-wrap">' +
      '<div class="l min-w-0 flex-[1_1_20rem]">' +
        '<nav class="crumbs" aria-label="' + esc(t('Breadcrumb')) + '"><a href="/" data-home-link>' + esc(t('Home')) + '</a><span class="sep">›</span><span>' + esc(t('POS System Management')) + '</span><span class="sep">›</span><span aria-current="page">' + esc(t('Reservations')) + '</span></nav>' +
        '<div class="mt-2"><h1 class="text-page-title font-semibold leading-tight text-ink [body.density-compact_&]:text-title">' + esc(t('Reservations')) + '</h1></div>' +
        '<p class="mt-0.5 text-body text-muted">' + esc(tr('Bookings today: {count} · Guests: {guests}.', {count: bookings.length, guests})) + '</p>' +
      '</div>' +
    '</div>'
  }

  function bindEvents() {
    root.addEventListener('click', e => {
      const action = e.target.closest('[data-action]')
      if (!action) return
      const act = action.dataset.action
      const tableId = action.dataset.table
      if (act === 'arrive') navigate('pos', {seatTable: tableId})
      else if (act === 'reserve-table') navigate('pos', {showTables: true})
      else if (act === 'cancel') cancelBooking(tableId)
    })
  }

  async function cancelBooking(tableId) {
    const table = tablePlan.find(t => t.id === tableId)
    const booking = table.reservation
    if (!booking) return
    const line = tr('{table} at {time} for {name}', {table: tableId, time: booking.time, name: booking.name})
    const confirmed = await confirm({title: 'Cancel this reservation?', body: line, confirmLabel: 'Cancel reservation', cancelLabel: 'Keep reservation', tone: 'danger'})
    if (!confirmed) return
    table.reservation = null
    announce(tr('Reservation cancelled for table {table}', {table: tableId}))
    toast({tone: 'ok', title: t('Reservation cancelled'), body: line})
    render()
  }

  function render() {
    head.innerHTML = headMarkup()
    listInstance.setRows(todaysBookings().map(bookingRow))
    listInstance.activate({root: canvas, footer})
  }

  function mount() {
    if (mounted) return
    unsubscribeOrders = onOrdersChange(() => {
      if (mounted) render()
    })
    mounted = true
    unsubscribeLocale = locale.subscribe(render)
    render()
  }

  function deactivate() {
    if (!mounted) return
    unsubscribeOrders && unsubscribeOrders()
    unsubscribeLocale && unsubscribeLocale()
    listInstance.deactivate()
    mounted = false
    root.remove()
  }

  function dispose() {
    deactivate()
  }

  bindEvents()

  return {
    id: 'reservations',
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
    dispose,
  }
}
