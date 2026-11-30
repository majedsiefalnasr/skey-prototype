// Reservations screen for the restaurant POS.
// Lists today's table bookings with arrival / seat / cancel actions.
// A reservation shared with POS is edited here too (one booking per table).
import {
  POS_FLOORS,
  POS_TABLE_PLAN,
} from '../../prototype/fixtures/pos.js'
import {
  getOrders,
  onOrdersChange,
} from './orders-store.js'
import {
  escapeHtml,
  icon,
} from '../../components/collab/fields.js'
import {intlLocale} from '../../core/locale.js'

const TOUCH = '[.pos-touch_&]:min-h-11'

const RES_ROOT = 'reservations-view flex min-h-0 flex-1 flex-col gap-3 pt-4 pb-4'

// Booking lifecycle: pending -> arrived -> seated -> cancelled
const BOOKING_STATUS_ORDER = ['pending', 'arrived', 'seated', 'cancelled']
const BOOKING_STATUS_LABEL = {
  pending: 'قيد الانتظار',
  arrived: 'وصل الضيوف',
  seated: 'تم الإجلاس',
  cancelled: 'ملغي',
}
const BOOKING_STATUS_TONE = {
  pending: 'warn',
  arrived: 'info',
  seated: 'ok',
  cancelled: 'gray',
}

function clock(time) {
  return new Date(time).toLocaleTimeString(intlLocale(), {hour: '2-digit', minute: '2-digit'})
}

export function createReservations({t, locale, toast}) {
  const root = document.createElement('div')
  root.className = RES_ROOT
  root.innerHTML = '<p class="sr-only" aria-live="polite" data-res-live></p><header class="md:sticky md:top-0 md:z-[5] md:bg-[var(--bg)]" data-res-strip></header><div class="flex min-h-0 flex-1 flex-col gap-3" data-res-list></div>'
  const strip = root.querySelector('[data-res-strip]')
  const listRegion = root.querySelector('[data-res-list]')
  const live = root.querySelector('[data-res-live]')

  const state = {
    filter: 'all',
    floor: 'all',
  }
  let mounted = false
  let unsubscribeLocale = null
  let unsubscribeOrders = null
  let keyAbort = null

  const esc = value => escapeHtml(String(value ?? ''))
  const tr = (key, values) => {
    let text = t(key)
    if (values) Object.entries(values).forEach(([name, value]) => {
      text = text.replaceAll('{' + name + '}', String(value))
    })
    return text
  }

  function todaysBookings() {
    return POS_TABLE_PLAN
      .filter(table => table.reservation)
      .map(table => {
        const booking = table.reservation
        const status = tableOrderStatus(table.id)
        return {
          tableId: table.id,
          floor: table.floor,
          seats: table.seats,
          name: booking.name,
          time: booking.time,
          guests: booking.guests,
          phone: booking.phone,
          note: booking.note,
          status,
          statusLabel: t(BOOKING_STATUS_LABEL[status]),
          statusTone: BOOKING_STATUS_TONE[status],
        }
      })
      .sort((a, b) => {
        const statusPriority = {pending: 0, arrived: 1, seated: 2, cancelled: 3}
        const pa = statusPriority[a.status]
        const pb = statusPriority[b.status]
        if (pa !== pb) return pa - pb
        return a.time.localeCompare(b.time)
      })
  }

  function tableOrderStatus(tableId) {
    const order = getOrders().find(o => o.table === tableId && (o.status === 'open' || o.status === 'hold'))
    if (order) return 'seated'
    const booking = POS_TABLE_PLAN.find(t => t.id === tableId)
    if (!booking || !booking.reservation) return null
    return 'pending'
  }

  function filteredBookings() {
    const list = todaysBookings()
    return list.filter(b => {
      if (state.filter !== 'all' && b.status !== state.filter) return false
      if (state.floor !== 'all' && b.floor !== state.floor) return false
      return true
    })
  }

  function announce(message) {
    live.textContent = ''
    requestAnimationFrame(() => { live.textContent = message })
  }

  function floorLabel(id) {
    const floor = POS_FLOORS.find(f => f.id === id)
    return floor ? t(floor.label) : id
  }

  function bookingCard(b) {
    const statusBadge = '<span class="badge ' + b.statusTone + '">' + esc(b.statusLabel) + '</span>'
    const floorName = floorLabel(b.floor)
    let buttons = ''
    if (b.status === 'pending') {
      buttons = '<button type="button" class="lbtn pri ' + TOUCH + '" data-action="arrive" data-table="' + esc(b.tableId) + '" aria-label="' + esc(tr('Guests arrived for table {table}', {table: b.tableId})) + '">' + icon('i-check-circle', 14) + esc(t('Arrive now')) + '</button>' +
        '<button type="button" class="lbtn out ' + TOUCH + '" data-action="cancel" data-table="' + esc(b.tableId) + '" aria-label="' + esc(tr('Cancel reservation for table {table}', {table: b.tableId})) + '">' + icon('i-x', 14) + esc(t('Cancel')) + '</button>'
    } else if (b.status === 'arrived') {
      buttons = '<button type="button" class="lbtn pri ' + TOUCH + '" data-action="seat" data-table="' + esc(b.tableId) + '" aria-label="' + esc(tr('Seat guests for table {table}', {table: b.tableId})) + '">' + icon('i-grid', 14) + esc(t('Seat now')) + '</button>' +
        '<button type="button" class="lbtn out danger ' + TOUCH + '" data-action="cancel" data-table="' + esc(b.tableId) + '" aria-label="' + esc(tr('Cancel reservation for table {table}', {table: b.tableId})) + '">' + icon('i-x', 14) + esc(t('Cancel')) + '</button>'
    } else if (b.status === 'seated') {
      buttons = '<button type="button" class="lbtn out danger ' + TOUCH + '" data-action="cancel" data-table="' + esc(b.tableId) + '" aria-label="' + esc(tr('Cancel reservation for table {table}', {table: b.tableId})) + '">' + icon('i-x', 14) + esc(t('Cancel')) + '</button>'
    }
    let extra = ''
    if (b.phone) extra += '<dt class="text-small text-muted">' + t('Phone') + '</dt><dd class="m-0 text-body text-ink [overflow-wrap:anywhere]"><span dir="ltr">' + esc(b.phone) + '</span></dd>'
    if (b.note) extra += '<dt class="text-small text-muted">' + t('Note') + '</dt><dd class="m-0 text-body text-ink col-span-2 [overflow-wrap:anywhere]">' + esc(b.note) + '</dd>'
    return '<article class="rounded-lg border border-line bg-surface flex flex-col overflow-hidden" data-table="' + esc(b.tableId) + '">' +
      '<header class="flex flex-wrap items-center justify-between gap-3 border-b border-line p-3">' +
        '<div class="flex items-center gap-3">' +
          '<h3 class="m-0 text-heading font-semibold text-ink">' + esc(tr('Table {table}', {table: b.tableId})) + '</h3>' +
          statusBadge +
        '</div>' +
        '<div class="flex flex-wrap items-center gap-2 text-small text-muted">' +
          icon('i-clock', 14) + esc(tr('{time}', {time: b.time})) + ' &middot; ' + esc(tr('{count} guests', {count: b.guests})) + ' &middot; ' + esc(floorName) +
        '</div>' +
      '</header>' +
      '<div class="p-3 grid grid-cols-[auto_minmax(0,1fr)] gap-2">' +
        '<dt class="text-small text-muted">' + t('Name') + '</dt>' +
        '<dd class="m-0 text-body font-semibold text-ink">' + esc(b.name) + '</dd>' +
        extra +
      '</div>' +
      '<footer class="flex flex-wrap items-center justify-between gap-2 border-t border-line p-3">' +
        '<span class="text-small text-muted">' + esc(tr('{count} seats', {count: b.seats})) + '</span>' +
        '<div class="flex items-center gap-2">' + buttons + '</div>' +
      '</footer>' +
    '</article>'
  }

  function stripMarkup() {
    const bookings = todaysBookings()
    const pending = bookings.filter(b => b.status === 'pending').length
    const arrived = bookings.filter(b => b.status === 'arrived').length
    const seated = bookings.filter(b => b.status === 'seated').length
    const cancelled = bookings.filter(b => b.status === 'cancelled').length
    return '<div class="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-lg border border-line bg-surface px-3 py-2">' +
      '<nav class="crumbs" aria-label="Breadcrumb"><a href="/" data-home-link>' + esc(t('Home')) + '</a><span class="sep">›</span><span>' + esc(t('POS System Management')) + '</span><span class="sep">›</span><span aria-current="page">' + esc(t('Reservations')) + '</span></nav>' +
      '<h1 class="mt-2 text-page-title font-semibold text-ink">' + esc(t('Reservations')) + '</h1>' +
      '<div class="ms-auto flex flex-wrap items-center gap-3">' +
        '<div class="flex items-center gap-2 text-small text-muted">' +
          '<span class="badge warn">' + pending + '</span>' +
          '<span class="badge info">' + arrived + '</span>' +
          '<span class="badge ok">' + seated + '</span>' +
          '<span class="badge gray">' + cancelled + '</span>' +
        '</div>' +
        '<div class="flex items-center gap-2 [&_button]:whitespace-nowrap [.pos-touch_&_button]:min-h-11">' +
          ['all', 'pending', 'arrived', 'seated', 'cancelled'].map(f => {
            const labels = {all: 'All reservations', pending: 'Upcoming', arrived: 'Arrived', seated: 'Seated', cancelled: 'Cancelled'}
            return '<button type="button" class="ibtn border border-line ' + (state.filter === f ? 'bg-[var(--accent)] text-accent border-[var(--accent)]' : '') + '" data-action="filter" data-filter="' + f + '" aria-pressed="' + (state.filter === f) + '">' + esc(t(labels[f])) + '</button>'
          }).join('') +
          '<button type="button" class="ibtn border border-line" data-action="floor">' + esc(t('Floor')) + '</button>' +
        '</div>' +
      '</div>' +
    '</div>'
  }

  function listMarkup() {
    const list = filteredBookings()
    if (!list.length) {
      return '<div class="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 p-8 text-center"><div class="text-muted">' + t('No reservations yet') + '</div><button type="button" class="lbtn pri ' + TOUCH + '" data-action="new">' + esc(t('Reserve table')) + '</button></div>'
    }
    return '<div class="grid gap-3" role="list" aria-label="' + esc(t("Today's reservations")) + '">' + list.map(bookingCard).join('') + '</div>'
  }

  function bindEvents() {
    strip.addEventListener('click', e => {
      const action = e.target.closest('[data-action]')
      if (!action) return
      const act = action.dataset.action
      if (act === 'filter') {
        state.filter = action.dataset.filter
        render()
      } else if (act === 'floor') {
        const orderFloors = ['all', 'first', 'second', 'out']
        state.floor = orderFloors[(orderFloors.indexOf(state.floor) + 1) % orderFloors.length]
        render()
      } else if (act === 'new') {
        state.dialog = {kind: 'reserve'}
        renderDialog()
      }
    })

    listRegion.addEventListener('click', e => {
      const action = e.target.closest('[data-action]')
      if (!action) return
      const act = action.dataset.action
      const tableId = action.dataset.table
      if (act === 'arrive') arriveBooking(tableId)
      else if (act === 'seat') seatBooking(tableId)
      else if (act === 'cancel') cancelBooking(tableId)
    })
  }

  function arriveBooking(tableId) {
    const table = POS_TABLE_PLAN.find(t => t.id === tableId)
    const booking = table.reservation
    if (!booking) return
    booking.status = 'arrived'
    announce(tr('Guests arrived for table {table}', {table: tableId}))
    toast({tone: 'ok', title: t('Arrival reminder'), body: tr('Guests arrived for table {table}', {table: tableId})})
    render()
  }

  function seatBooking(tableId) {
    const table = POS_TABLE_PLAN.find(t => t.id === tableId)
    const booking = table.reservation
    if (!booking) return
    booking.status = 'seated'
    announce(tr('Table {table} seated', {table: tableId}))
    toast({tone: 'ok', title: t('Seat now'), body: tr('Table {table} seated', {table: tableId})})
    render()
  }

  function cancelBooking(tableId) {
    const table = POS_TABLE_PLAN.find(t => t.id === tableId)
    const booking = table.reservation
    if (!booking) return
    if (confirm(tr('Cancel this reservation?', {table: tableId, time: booking.time}))) {
      table.reservation = null
      announce(tr('Reservation cancelled for table {table}', {table: tableId}))
      toast({tone: 'danger', title: t('Reservation cancelled'), body: esc(tr('{table} at {time} for {name}', {table: tableId, time: booking.time, name: booking.name}))})
      render()
    }
  }

  function render() {
    strip.innerHTML = stripMarkup()
    listRegion.innerHTML = listMarkup()
  }

  function mount() {
    if (mounted) return
    bindEvents()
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
    keyAbort && keyAbort.abort()
    keyAbort = null
    mounted = false
    root.remove()
  }

  function dispose() {
    deactivate()
  }

  function renderDialog() {
    // placeholder - POS handles reservation dialogs
  }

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
      keyAbort = new AbortController()
    },
    deactivate,
    dispose,
  }
}
PYEOF