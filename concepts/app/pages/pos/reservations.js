// Reservations screen for the restaurant POS.
// Lists today's table bookings with arrival and cancel actions. A booking
// ends when its guests arrive (seated at the point of sale) or it is
// cancelled.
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
import {intlLocale} from '../../core/locale.js'

const TOUCH = 'touch:min-h-11'

const RES_ROOT = 'reservations-view flex min-h-0 flex-1 flex-col gap-3 pb-4'

function clock(time) {
  return new Date(time).toLocaleTimeString(intlLocale(), {hour: '2-digit', minute: '2-digit'})
}

export function createReservations({t, locale, toast, navigate}) {
  const confirm = createConfirm()
  const tablePlan = getTablePlan()
  const root = document.createElement('div')
  root.className = RES_ROOT
  root.innerHTML = '<p class="sr-only" aria-live="polite" data-res-live></p><header class="md:sticky md:top-0 md:z-[5] md:bg-[var(--bg)]" data-res-strip></header><div class="flex min-h-0 flex-1 flex-col gap-3" data-res-list></div>'
  const strip = root.querySelector('[data-res-strip]')
  const listRegion = root.querySelector('[data-res-list]')
  const live = root.querySelector('[data-res-live]')

  const state = {floor: 'all'}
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

  function filteredBookings() {
    return todaysBookings().filter(b => state.floor === 'all' || b.floor === state.floor)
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
    const statusBadge = b.occupied ? '<span class="badge warn" id="res-occupied-' + esc(b.tableId) + '">' + esc(t('Occupied')) + '</span>' : ''
    const floorName = floorLabel(b.floor)
    const buttons = '<button type="button" class="lbtn pri ' + TOUCH + '" data-action="arrive" data-table="' + esc(b.tableId) + '" aria-label="' + esc(tr('Guests arrived for table {table}', {table: b.tableId})) + '"' + (b.occupied ? ' disabled aria-describedby="res-occupied-' + esc(b.tableId) + '"' : '') + '>' + icon('i-check', 14) + esc(t('Guests arrived')) + '</button>' +
      '<button type="button" class="lbtn out ' + TOUCH + '" data-action="cancel" data-table="' + esc(b.tableId) + '" aria-label="' + esc(tr('Cancel reservation for table {table}', {table: b.tableId})) + '">' + icon('i-x', 14) + esc(t('Cancel')) + '</button>'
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
    return '<div class="phead flex items-start gap-5 px-4 [.d1_&]:[padding:var(--ds-space-150)_0] flex-wrap">' +
      '<div class="l min-w-0 flex-[1_1_20rem]">' +
        '<nav class="crumbs" aria-label="' + esc(t('Breadcrumb')) + '"><a href="/" data-home-link>' + esc(t('Home')) + '</a><span class="sep">›</span><span>' + esc(t('POS System Management')) + '</span><span class="sep">›</span><span aria-current="page">' + esc(t('Reservations')) + '</span></nav>' +
        '<div class="mt-2"><h1 class="text-page-title font-semibold leading-tight text-ink [body.density-compact_&]:text-title">' + esc(t('Reservations')) + '</h1></div>' +
      '</div>' +
      '<div class="r [.d1_.phead_&]:flex [.d1_.phead_&]:items-center [.d1_.phead_&]:gap-1 [.d1_.phead_&]:mt-1.5! [&_button]:whitespace-nowrap touch:[&_button]:min-h-11">' +
        '<button type="button" class="ibtn border border-line" data-action="floor">' + esc(tr('Floor: {floor}', {floor: state.floor === 'all' ? t('All floors') : floorLabel(state.floor)})) + '</button>' +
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
      if (!e.target.closest('[data-action="floor"]')) return
      const orderFloors = ['all', ...POS_FLOORS.map(floor => floor.id)]
      state.floor = orderFloors[(orderFloors.indexOf(state.floor) + 1) % orderFloors.length]
      render()
      strip.querySelector('[data-action="floor"]').focus()
    })

    listRegion.addEventListener('click', e => {
      const action = e.target.closest('[data-action]')
      if (!action) return
      const act = action.dataset.action
      const tableId = action.dataset.table
      if (act === 'arrive') navigate('pos', {seatTable: tableId})
      else if (act === 'new') navigate('pos', {showTables: true})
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
    strip.innerHTML = stripMarkup()
    listRegion.innerHTML = listMarkup()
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
    keyAbort && keyAbort.abort()
    keyAbort = null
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
      keyAbort = new AbortController()
    },
    deactivate,
    dispose,
  }
}
