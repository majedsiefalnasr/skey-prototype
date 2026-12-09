// Point of Sale sample data: the POS points a cashier chooses from, the
// restaurant menu and the clothing store's products. Read-only; the page
// copies what it changes. Each point has a business: a restaurant point
// prices before VAT and adds it on top; a retail point's shelf price
// includes VAT, as a clothes tag does.
import {CURRENT_USER} from './profile.js'

export const POS_VAT_RATE = 0.14
export const POS_CURRENCY = 'EGP'
export const POS_CURRENT_CASHIER = CURRENT_USER.name
export const POS_PRICES_INCLUDE_VAT = {restaurant: false, retail: true}

export const POS_BRANCHES = [
  {id: 'cairo', label: 'Cairo'},
  {id: 'october', label: '6th of October'},
  {id: 'alexandria', label: 'Alexandria'},
]

export const POS_ORDER_TYPES = [
  {id: 'dine-in', label: 'Dine in'},
  {id: 'takeaway', label: 'Takeaway'},
  {id: 'delivery', label: 'Delivery'},
  {id: 'in-store', label: 'In store'},
]

/* What a point can be missing. `blocks` is 'open' when no shift can start,
   or the one payment method that is turned off. */
export const POS_SETUP_ISSUES = {
  'cash-box': {label: 'The cash box is not linked to EGP.', fix: 'An accountant links it in the cash box settings.', blocks: 'open'},
  'no-items': {label: 'No items are assigned to this point.', fix: 'A system administrator assigns its items.', blocks: 'open'},
  'wallet-account': {label: 'E-wallet has no EGP account.', fix: 'An accountant adds it. Cash and card still work.', blocks: 'wallet'},
}

/* Shifts before today's session: the cashier's open one at the main hall,
   two waiting for clearance and one cleared. `methods` is what each shift
   took by card, e-wallet and credit receipt, net of refunds; the cleared
   shift also carries what the accountant received, as the clearance records it. */
export const POS_SEED_SHIFTS = [
  {pointId: 'main-hall', cashier: CURRENT_USER.name, openedMinutesAgo: 180, opening: 1500, cashIn: 0, cashOut: 0},
  {pointId: 'terrace', cashier: 'Mona Hassan', closedDaysAgo: 2, opening: 900, cashIn: 150, cashOut: 0, counted: 1000, note: 'Change was given twice to one table.', methods: {card: 1240}, movements: [{type: 'in', amount: 200, reason: 'change'}, {type: 'out', amount: 200, reason: 'safe'}]},
  {pointId: 'clothing-store', cashier: 'Salma Nabil', closedDaysAgo: 1, opening: 1500, cashIn: 500, cashOut: 0, counted: 2000, methods: {card: 3200, wallet: 450, credit: 300}, movements: [{type: 'in', amount: 350, reason: 'other', note: 'Float from the branch office'}, {type: 'out', amount: 120, reason: 'expense', note: 'Receipt paper rolls'}, {type: 'out', amount: 230, reason: 'safe'}]},
  {
    pointId: 'sea-view',
    cashier: 'Karim Adel',
    closedDaysAgo: 4,
    opening: 2800,
    cashIn: 300,
    cashOut: 0,
    counted: 3100,
    clearedBy: 'Hala Farouk',
    methods: {card: 2150, wallet: 600},
    byMethod: {card: {received: 2150, note: ''}, wallet: {received: 580, note: 'The wallet provider held back a 20 fee.'}},
  },
]

/* A point is available (no open shift), mine (the current user's shift),
   in use (another cashier's shift) or closed (closed by a manager).
   Badge tones are the shared `.badge` variants. */
export const POS_POINT_STATUSES = {
  available: {label: 'Available', tone: 'ok'},
  mine: {label: 'Your shift', tone: 'fix'},
  'in-use': {label: 'In use', tone: 'gray'},
  closed: {label: 'Closed', tone: 'gray'},
}

export const POS_POINTS = [
  {id: 'main-hall', name: 'Main hall', branch: 'cairo', business: 'restaurant', status: 'mine', cashier: POS_CURRENT_CASHIER, shiftStart: '08:30', orderTypes: ['dine-in', 'takeaway'], lastClosing: '2026-11-28', lastCount: 1500, offline: false, unsynced: 0},
  {id: 'terrace', name: 'Terrace', branch: 'cairo', business: 'restaurant', status: 'available', cashier: '', shiftStart: '', orderTypes: ['dine-in'], lastClosing: '2026-11-28', lastCount: 1000, offline: false, unsynced: 0, issues: ['wallet-account']},
  {id: 'takeaway-counter', name: 'Takeaway counter', branch: 'cairo', business: 'restaurant', status: 'in-use', cashier: 'Mona Hassan', shiftStart: '09:00', orderTypes: ['takeaway', 'delivery'], lastClosing: '2026-11-28', lastCount: 2350, offline: false, unsynced: 0},
  {id: 'cafe-bar', name: 'Café bar', branch: 'cairo', business: 'restaurant', status: 'closed', cashier: '', shiftStart: '', orderTypes: ['dine-in', 'takeaway'], lastClosing: '2026-11-26', lastCount: 0, offline: false, unsynced: 0},
  {id: 'drive-thru', name: 'Drive-thru', branch: 'october', business: 'restaurant', status: 'available', cashier: '', shiftStart: '', orderTypes: ['takeaway'], lastClosing: '2026-11-27', lastCount: 800, offline: true, unsynced: 3, issues: ['no-items']},
  {id: 'family-hall', name: 'Family hall', branch: 'october', business: 'restaurant', status: 'closed', cashier: '', shiftStart: '', orderTypes: ['dine-in', 'takeaway'], lastClosing: '2026-11-25', lastCount: 0, offline: false, unsynced: 0},
  {id: 'sea-view', name: 'Sea view', branch: 'alexandria', business: 'restaurant', status: 'in-use', cashier: 'Karim Adel', shiftStart: '11:00', orderTypes: ['dine-in', 'takeaway', 'delivery'], lastClosing: '2026-11-28', lastCount: 3100, offline: false, unsynced: 0},
  {id: 'delivery-desk', name: 'Delivery desk', branch: 'alexandria', business: 'restaurant', status: 'available', cashier: '', shiftStart: '', orderTypes: ['delivery'], lastClosing: '2026-11-28', lastCount: 500, offline: false, unsynced: 0, issues: ['cash-box']},
  {id: 'clothing-store', name: 'Clothing store', branch: 'cairo', business: 'retail', status: 'available', cashier: '', shiftStart: '', orderTypes: ['in-store', 'delivery'], lastClosing: '2026-11-28', lastCount: 2000, offline: false, unsynced: 0},
  {id: 'outlet-store', name: 'Outlet store', branch: 'alexandria', business: 'retail', status: 'in-use', cashier: 'Salma Nabil', shiftStart: '10:00', orderTypes: ['in-store'], lastClosing: '2026-11-28', lastCount: 1250, offline: false, unsynced: 0},
]

/* Order statuses: open (in progress), hold (held, keeps its table), paid and
   canceled. A cancelled order stays listed, with who cancelled it and when,
   so a manager can review it. A return is the record of a return or an
   exchange, listed on its own. Badge tones are the shared `.badge` variants. */
export const POS_ORDER_STATUSES = {
  open: {label: 'In progress', tone: 'fix'},
  hold: {label: 'Held', tone: 'warn'},
  paid: {label: 'Paid', tone: 'ok'},
  canceled: {label: 'Cancelled', tone: 'gray'},
  return: {label: 'Return', tone: 'gray'},
}

/* A paid order with returned items reads Partly returned or Returned,
   beside its Paid status, so the Paid filter still finds it. */
export const POS_RETURN_STATES = {
  partly: {label: 'Partly returned', tone: 'warn'},
  full: {label: 'Returned', tone: 'gray'},
}

// Retail items can be returned for 14 days after payment, as Egyptian
// consumer law allows. Why items are returned; "Other" asks for a note.
export const POS_RETURN_DAYS = 14
export const POS_RETURN_REASONS = [
  {id: 'wrong-size', label: 'Wrong size'},
  {id: 'defective', label: 'Defective'},
  {id: 'changed-mind', label: 'Customer changed their mind'},
  {id: 'other', label: 'Other'},
]

/* The restaurant floors. A table spans `w` columns and `h` rows of the
   8-column floor grid. `reservation` is today's booking, if any: one per
   table. */
export const POS_FLOORS = [
  {id: 'first', label: '1st floor'},
  {id: 'second', label: '2nd floor'},
  {id: 'out', label: 'Out area'},
]

/* Today's bookings are placed relative to the moment the prototype loads, so
   the tables always show one booking close to its time, one later and one
   past it. `HH:MM` on the 24-hour clock. */
const clockIn = minutes => {
  const date = new Date(Date.now() + minutes * 60000)
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}

export const POS_TABLE_PLAN = [
  {id: 'A1', floor: 'first', col: 1, row: 1, w: 2, h: 1, seats: 4},
  {id: 'A2', floor: 'first', col: 4, row: 1, w: 1, h: 1, seats: 2},
  {id: 'A3', floor: 'first', col: 5, row: 1, w: 2, h: 1, seats: 4},
  {id: 'A4', floor: 'first', col: 7, row: 1, w: 2, h: 1, seats: 4, reservation: {name: 'Nour Ali', time: clockIn(-20), guests: '2', phone: '', note: ''}},
  {id: 'A5', floor: 'first', col: 1, row: 2, w: 1, h: 1, seats: 2},
  {id: 'A6', floor: 'first', col: 2, row: 2, w: 2, h: 1, seats: 4},
  {id: 'A7', floor: 'first', col: 4, row: 2, w: 2, h: 1, seats: 4},
  {id: 'A8', floor: 'first', col: 6, row: 2, w: 1, h: 1, seats: 2},
  {id: 'A9', floor: 'first', col: 7, row: 2, w: 2, h: 1, seats: 6, reservation: {name: 'Heba Mostafa', time: clockIn(30), guests: '6', phone: '0100 234 5678', note: 'Birthday, a cake at 21:00'}},
  {id: 'A10', floor: 'first', col: 1, row: 3, w: 2, h: 1, seats: 4, needsCleaning: true},
  {id: 'A11', floor: 'first', col: 3, row: 3, w: 1, h: 2, seats: 6},
  {id: 'A12', floor: 'first', col: 4, row: 3, w: 2, h: 1, seats: 4},
  {id: 'B1', floor: 'second', col: 1, row: 1, w: 2, h: 1, seats: 4},
  {id: 'B2', floor: 'second', col: 3, row: 1, w: 2, h: 1, seats: 4, reservation: {name: 'Karim Adel', time: clockIn(120), guests: '4', phone: '', note: ''}},
  {id: 'B3', floor: 'second', col: 5, row: 1, w: 2, h: 1, seats: 4},
  {id: 'B4', floor: 'second', col: 1, row: 2, w: 1, h: 2, seats: 6},
  {id: 'B5', floor: 'second', col: 3, row: 2, w: 2, h: 1, seats: 4},
  {id: 'B6', floor: 'second', col: 6, row: 2, w: 2, h: 2, seats: 8},
  {id: 'O1', floor: 'out', col: 1, row: 1, w: 2, h: 1, seats: 4},
  {id: 'O2', floor: 'out', col: 4, row: 1, w: 1, h: 1, seats: 2},
  {id: 'O3', floor: 'out', col: 1, row: 2, w: 2, h: 1, seats: 4},
  {id: 'O4', floor: 'out', col: 4, row: 2, w: 2, h: 1, seats: 4},
]

/* Orders that are already open when the prototype starts, for the main hall. */
export const POS_SEED_ORDERS = [
  {number: 1041, pointId: 'main-hall', type: 'dine-in', table: 'A3', guests: '4', waiter: 'Omar Hassan', customer: 'Walk-in customer', status: 'open', minutesAgo: 35, lines: [{itemId: 'kofta', size: 'regular', addons: ['rice'], qty: 2}, {itemId: 'lemon-mint', size: 'large', addons: [], qty: 2}]},
  {number: 1042, pointId: 'main-hall', type: 'dine-in', table: 'A7', guests: '2', waiter: 'Mona Adel', billPrinted: true, customer: 'Walk-in customer', status: 'open', minutesAgo: 12, lines: [{itemId: 'shakshuka', size: '', addons: [], qty: 1}, {itemId: 'tea', size: '', addons: [], qty: 2}]},
  {number: 1043, pointId: 'main-hall', type: 'takeaway', table: '', guests: '1', customer: 'Ahmed Samir', status: 'hold', minutesAgo: 8, lines: [{itemId: 'koshari', size: 'regular', addons: ['crispy-onion'], qty: 1}, {itemId: 'water', size: '', addons: [], qty: 1}]},
  {number: 1040, pointId: 'main-hall', type: 'takeaway', table: '', guests: '1', customer: 'Walk-in customer', status: 'canceled', minutesAgo: 52, canceledMinutesAgo: 47, cancelReason: 'changed-mind', lines: [{itemId: 'tea', size: '', addons: [], qty: 3}]},
  /* Delivery orders at the delivery desk, one in each stage. `delivery` holds
     what the Chef display cannot say: where to, and for the stages after the
     kitchen, which driver and since when. Cash on delivery orders are still
     open; prepaid ones are paid by card. */
  {number: 1051, pointId: 'delivery-desk', type: 'delivery', customer: 'Ahmed Samir', status: 'open', minutesAgo: 10, delivery: {area: 'Heliopolis', address: '12 El Nozha Street'}, lines: [{itemId: 'koshari', qty: 2, kitchenStatus: 'preparing'}, {itemId: 'tea', qty: 1}]},
  {number: 1052, pointId: 'delivery-desk', type: 'delivery', customer: 'Nour El-Din', status: 'paid', minutesAgo: 14, delivery: {area: 'Nasr City', address: '5 Abbas El Akkad Street'}, lines: [{itemId: 'koshari', qty: 1, kitchenStatus: 'preparing'}, {itemId: 'water', qty: 1}], payments: [{method: 'card', amount: 85.5}]},
  {number: 1053, pointId: 'delivery-desk', type: 'delivery', customer: 'Heba Mostafa', status: 'open', minutesAgo: 25, delivery: {area: 'Maadi', address: '9 Road 233'}, lines: [{itemId: 'shakshuka', qty: 2, kitchenStatus: 'ready'}, {itemId: 'tea', qty: 2, kitchenStatus: 'ready'}]},
  {number: 1054, pointId: 'delivery-desk', type: 'delivery', customer: 'Ahmed Samir', status: 'paid', minutesAgo: 55, delivery: {area: 'Heliopolis', address: '12 El Nozha Street'}, lines: [{itemId: 'kofta', qty: 1, kitchenStatus: 'ready'}, {itemId: 'tea', qty: 1, kitchenStatus: 'ready'}], payments: [{method: 'card', amount: 233.7}]},
  {number: 1055, pointId: 'delivery-desk', type: 'delivery', customer: 'Heba Mostafa', status: 'open', minutesAgo: 40, delivery: {area: 'New Cairo', address: '21 South Teseen Street', driverId: 'hassan', stage: 'out', outMinutesAgo: 15}, lines: [{itemId: 'koshari', qty: 1, kitchenStatus: 'ready'}, {itemId: 'water', qty: 2, kitchenStatus: 'ready'}]},
  {number: 1056, pointId: 'delivery-desk', type: 'delivery', customer: 'Nour El-Din', status: 'paid', minutesAgo: 70, delivery: {area: 'Zamalek', address: '3 Brazil Street', driverId: 'mahmoud', stage: 'out', outMinutesAgo: 50}, lines: [{itemId: 'shakshuka', qty: 1, kitchenStatus: 'ready'}, {itemId: 'tea', qty: 2, kitchenStatus: 'ready'}], payments: [{method: 'card', amount: 108.3}]},
  {number: 1057, pointId: 'delivery-desk', type: 'delivery', customer: 'Ahmed Samir', status: 'open', minutesAgo: 95, delivery: {area: 'Heliopolis', address: '12 El Nozha Street', driverId: 'youssef', stage: 'delivered', outMinutesAgo: 60}, lines: [{itemId: 'koshari', qty: 2, kitchenStatus: 'ready'}]},
  {number: 1058, pointId: 'delivery-desk', type: 'delivery', customer: 'Heba Mostafa', status: 'open', minutesAgo: 80, delivery: {area: 'Dokki', address: '14 Tahrir Street', driverId: 'hassan', stage: 'failed', reason: 'no-answer', outMinutesAgo: 45}, lines: [{itemId: 'shakshuka', qty: 1, kitchenStatus: 'ready'}]},
  /* Paid orders of the clothing store, to return or exchange: by cash, by
     card with an order discount, split over card and cash, and one paid
     too long ago to return. Their items already left the stock counts. */
  {number: 1036, pointId: 'clothing-store', type: 'in-store', customer: 'Walk-in customer', status: 'paid', minutesAgo: 120, lines: [{itemId: 'polo-shirt', color: 'navy', size: 'M', qty: 1}, {itemId: 'chino-trousers', color: 'beige', size: '32', qty: 1}], payments: [{method: 'card', amount: 700}, {method: 'cash', amount: 500}]},
  {number: 1033, pointId: 'clothing-store', type: 'in-store', customer: 'Nour El-Din', status: 'paid', daysAgo: 1, minutesAgo: 0, discount: {type: 'percent', value: 10}, lines: [{itemId: 'slim-jeans', color: 'denim', size: '32', qty: 1}, {itemId: 'cotton-socks', qty: 1}], payments: [{method: 'card', amount: 909}]},
  {number: 1031, pointId: 'clothing-store', type: 'in-store', customer: 'Heba Mostafa', status: 'paid', daysAgo: 3, minutesAgo: 0, lines: [{itemId: 'oxford-shirt', color: 'white', size: 'M', qty: 1}, {itemId: 'basic-tee', color: 'black', size: 'L', qty: 2}], payments: [{method: 'cash', amount: 1150, tendered: 1200, change: 50}]},
  // The sales that the sample returns below were made from.
  {number: 1003, pointId: 'clothing-store', type: 'in-store', customer: 'Ahmed Samir', status: 'paid', daysAgo: 3, minutesAgo: 0, lines: [{itemId: 'basic-tee', color: 'black', size: 'M', qty: 1}], payments: [{method: 'card', amount: 250}]},
  {number: 1006, pointId: 'clothing-store', type: 'in-store', customer: 'Nour El-Din', status: 'paid', daysAgo: 1, minutesAgo: 0, lines: [{itemId: 'slim-jeans', color: 'denim', size: '32', qty: 1}], payments: [{method: 'card', amount: 890}]},
  {number: 1020, pointId: 'clothing-store', type: 'in-store', customer: 'Walk-in customer', status: 'paid', daysAgo: 20, minutesAgo: 0, lines: [{itemId: 'linen-shirt', color: 'beige', size: 'M', qty: 1}], payments: [{method: 'cash', amount: 720}]},
]

// The drivers of the delivery desk. Their list will be kept in the POS
// settings; until that screen exists these are sample drivers.
export const POS_DRIVERS = [
  {id: 'hassan', name: 'Hassan Ali'},
  {id: 'mahmoud', name: 'Mahmoud Saad'},
  {id: 'youssef', name: 'Youssef Nabil'},
]

// Why a delivery failed. "Other" asks for a note.
export const POS_DELIVERY_FAILURES = [
  {id: 'no-answer', label: 'No answer'},
  {id: 'wrong-address', label: 'Wrong address'},
  {id: 'refused', label: 'Customer refused'},
  {id: 'other', label: 'Other'},
]

// A delivery order not handed to a driver or delivered this many minutes after it was taken is late.
export const POS_DELIVERY_LATE_MINUTES = 45

// Why an order was cancelled. "Other" asks for a note.
export const POS_CANCEL_REASONS = [
  {id: 'changed-mind', label: 'Customer changed their mind'},
  {id: 'wrong-order', label: 'Order entered by mistake'},
  {id: 'long-wait', label: 'Waited too long'},
  {id: 'unavailable', label: 'Item not available'},
  {id: 'other', label: 'Other'},
]

// Where a sent item is cooked. The Chef display can show one station at a
// time; an item belongs to the station of its menu category.
export const POS_STATIONS = [
  {id: 'grill', label: 'Grill', categories: ['grills']},
  {id: 'hot', label: 'Hot kitchen', categories: ['breakfast', 'mains']},
  {id: 'cold', label: 'Cold and desserts', categories: ['desserts']},
  {id: 'drinks', label: 'Drinks', categories: ['drinks']},
]

export const POS_CUSTOMERS = ['Walk-in customer', 'Ahmed Samir', 'Nour El-Din', 'Heba Mostafa']
// Sample contact details, shown beside the bill during a payment.
export const POS_CUSTOMER_DETAILS = {
  'Ahmed Samir': {mobile: '0100 765 4321', address: '12 El Nozha Street, Heliopolis'},
  'Nour El-Din': {mobile: '0101 555 0192'},
  'Heba Mostafa': {mobile: '0100 234 5678'},
}

// Why cash is put into or taken out of the drawer outside a sale.
export const POS_CASH_REASONS = {
  in: [
    {id: 'change', label: 'Change added to the drawer'},
    {id: 'other', label: 'Other'},
  ],
  out: [
    {id: 'expense', label: 'Expense'},
    {id: 'safe', label: 'Moved to the safe'},
    {id: 'other', label: 'Other'},
  ],
}

// Why the cash of a return is paid later.
export const POS_DEFER_REASONS = [
  {id: 'no-cash', label: 'Not enough cash in the drawer'},
  {id: 'customer-later', label: 'Customer collects it later'},
  {id: 'other', label: 'Other'},
]

// A credit receipt from an earlier return, partly spent.
export const POS_SEED_CREDIT_RECEIPTS = [{code: '290000000001', amount: 500, balance: 300, number: null}]

// Sample returns. Their numbers and refunds match the two deferred refunds below,
// so POS Return and Cash payment for returns name the same returns.
export const POS_SEED_RETURNS = [
  {number: 1011, returnOf: 1003, pointId: 'clothing-store', type: 'in-store', customer: 'Ahmed Samir', status: 'return', daysAgo: 3, minutesAgo: 95, waiter: 'Salma Nabil', lines: [], returned: [{key: 'basic-tee|black|M||', itemId: 'basic-tee', color: 'black', size: 'M', addons: [], note: '', qty: 1, refund: 220, restock: true}], returnReason: {reason: 'changed-mind', note: ''}},
  {number: 1014, returnOf: 1006, pointId: 'clothing-store', type: 'in-store', customer: 'Nour El-Din', status: 'return', daysAgo: 1, minutesAgo: 210, waiter: 'Salma Nabil', lines: [], returned: [{key: 'slim-jeans|denim|32||', itemId: 'slim-jeans', color: 'denim', size: '32', addons: [], note: '', qty: 1, refund: 450, restock: true}], returnReason: {reason: 'wrong-size', note: ''}},
]

// Refunds that were not paid at the return: one still to pay, one paid.
export const POS_SEED_DEFERRED_REFUNDS = [
  {number: 1014, original: 1006, customer: 'Nour El-Din', pointId: 'clothing-store', amount: 450, reason: 'no-cash', daysAgo: 1, by: 'Salma Nabil'},
  {number: 1011, original: 1003, customer: 'Ahmed Samir', pointId: 'clothing-store', amount: 220, reason: 'customer-later', daysAgo: 3, by: 'Salma Nabil', paidDaysAgo: 2},
]

export const POS_CATEGORIES = [
  {id: 'all', label: 'All', icon: 'i-grid'},
  {id: 'favorite', label: 'Favorite', icon: 'i-star'},
  {id: 'breakfast', label: 'Breakfast', icon: 'i-sun'},
  {id: 'grills', label: 'Grills', icon: 'i-flame'},
  {id: 'mains', label: 'Main dishes', icon: 'i-bowl'},
  {id: 'desserts', label: 'Desserts', icon: 'i-cake'},
  {id: 'drinks', label: 'Drinks', icon: 'i-cup'},
]

const SIZES = [
  {id: 'regular', label: 'Regular', delta: 0},
  {id: 'large', label: 'Large', delta: 25},
]
const DRINK_SIZES = [
  {id: 'small', label: 'Small', delta: 0},
  {id: 'medium', label: 'Medium', delta: 10},
  {id: 'large', label: 'Large', delta: 20},
]
const GRILL_ADDONS = [
  {id: 'rice', label: 'Rice', price: 30},
  {id: 'fries', label: 'Fries', price: 35},
  {id: 'tahini', label: 'Tahini', price: 15},
]

export const POS_ITEMS = [
  {id: 'foul', image: 'assets/pos/foul.webp', name: 'Foul medames', category: 'breakfast', price: 35, favorite: true},
  {id: 'taameya', name: 'Taameya plate', category: 'breakfast', price: 30},
  {id: 'shakshuka', image: 'assets/pos/shakshuka.webp', name: 'Shakshuka', category: 'breakfast', price: 55},
  {id: 'feteer', name: 'Feteer with honey', category: 'breakfast', price: 90, soldOut: true},
  {id: 'kofta', image: 'assets/pos/kofta.webp', name: 'Kofta', category: 'grills', price: 185, favorite: true, options: {sizes: SIZES, addons: GRILL_ADDONS}},
  {id: 'chicken-grill', name: 'Grilled chicken', category: 'grills', price: 160, options: {sizes: SIZES, addons: GRILL_ADDONS}},
  {id: 'mixed-grill', name: 'Mixed grill', category: 'grills', price: 320, options: {sizes: SIZES, addons: GRILL_ADDONS}},
  {id: 'koshari', image: 'assets/pos/koshari.webp', name: 'Koshari', category: 'mains', price: 60, favorite: true, options: {sizes: SIZES, addons: [{id: 'crispy-onion', label: 'Extra crispy onion', price: 10}, {id: 'hot-sauce', label: 'Hot sauce', price: 5}]}},
  {id: 'molokhia', name: 'Molokhia with rice', category: 'mains', price: 95},
  {id: 'fattah', name: 'Fattah', category: 'mains', price: 140},
  {id: 'shawarma', name: 'Chicken shawarma', category: 'mains', price: 85, favorite: true},
  {id: 'om-ali', name: 'Om Ali', category: 'desserts', price: 65},
  {id: 'basbousa', name: 'Basbousa', category: 'desserts', price: 40},
  {id: 'rice-pudding', name: 'Rice pudding', category: 'desserts', price: 35},
  {id: 'lemon-mint', image: 'assets/pos/lemon-mint.webp', name: 'Lemon mint', category: 'drinks', price: 45, favorite: true, options: {sizes: DRINK_SIZES, addons: []}},
  {id: 'mango', name: 'Mango juice', category: 'drinks', price: 55, options: {sizes: DRINK_SIZES, addons: []}},
  {id: 'turkish-coffee', name: 'Turkish coffee', category: 'drinks', price: 40},
  {id: 'tea', name: 'Tea', category: 'drinks', price: 20},
  {id: 'water', name: 'Mineral water', category: 'drinks', price: 15},
]

/* The clothing store. Categories have no icon: product types read better
   as words, as in Square and Shopify POS. */
export const POS_RETAIL_CATEGORIES = [
  {id: 'all', label: 'All', icon: 'i-grid'},
  {id: 'favorite', label: 'Favorite', icon: 'i-star'},
  {id: 'shirts', label: 'Shirts'},
  {id: 't-shirts', label: 'T-shirts'},
  {id: 'trousers', label: 'Trousers'},
  {id: 'jackets', label: 'Jackets'},
  {id: 'accessories', label: 'Accessories'},
]

/* Product colours. `swatch` is the colour of the cloth, shown as a dot
   beside its name; it is product data, not an interface colour. */
const COLORS = {
  white: {id: 'white', label: 'White', swatch: '#f7f7f5'},
  black: {id: 'black', label: 'Black', swatch: '#1f1f1f'},
  navy: {id: 'navy', label: 'Navy', swatch: '#1f2f4d'},
  'sky-blue': {id: 'sky-blue', label: 'Sky blue', swatch: '#8fb3d9'},
  denim: {id: 'denim', label: 'Denim blue', swatch: '#3d5a80'},
  beige: {id: 'beige', label: 'Beige', swatch: '#d8c6a5'},
  olive: {id: 'olive', label: 'Olive', swatch: '#6b6b3a'},
}
const LETTER_SIZES = ['S', 'M', 'L', 'XL'].map(id => ({id, label: id}))
const WAIST_SIZES = ['30', '32', '34', '36'].map(id => ({id, label: id}))

/* A product with variants has colours and sizes, and `stock` gives the
   count on hand per colour, one number per size in size order. Each
   variant's barcode is the product `code` followed by the colour and size
   positions (see posVariants). A product without variants has one stock
   count and its `code` is its barcode. Prices include VAT. */
const variants = (colors, sizes, stock) => ({options: {colors: colors.map(id => COLORS[id]), sizes}, stock})

export const POS_RETAIL_ITEMS = [
  {id: 'oxford-shirt', name: 'Oxford shirt', category: 'shirts', price: 650, favorite: true, code: '62210010010', ...variants(['white', 'sky-blue'], LETTER_SIZES, {white: [3, 6, 4, 0], 'sky-blue': [2, 0, 5, 1]})},
  {id: 'linen-shirt', name: 'Linen shirt', category: 'shirts', price: 720, code: '62210010020', ...variants(['beige', 'olive'], LETTER_SIZES, {beige: [1, 2, 0, 0], olive: [0, 1, 1, 0]})},
  {id: 'basic-tee', name: 'Basic T-shirt', category: 't-shirts', price: 250, favorite: true, code: '62210020010', ...variants(['white', 'black', 'navy'], LETTER_SIZES, {white: [8, 12, 10, 4], black: [6, 9, 7, 3], navy: [0, 5, 4, 2]})},
  {id: 'polo-shirt', name: 'Polo shirt', category: 't-shirts', price: 420, code: '62210020020', ...variants(['navy', 'white'], LETTER_SIZES, {navy: [2, 4, 3, 1], white: [1, 3, 0, 2]})},
  {id: 'slim-jeans', name: 'Slim jeans', category: 'trousers', price: 890, favorite: true, code: '62210030010', ...variants(['denim', 'black'], WAIST_SIZES, {denim: [2, 5, 4, 1], black: [0, 3, 2, 2]})},
  {id: 'chino-trousers', name: 'Chino trousers', category: 'trousers', price: 780, code: '62210030020', ...variants(['beige', 'navy'], WAIST_SIZES, {beige: [1, 4, 3, 0], navy: [2, 2, 0, 1]})},
  {id: 'denim-jacket', name: 'Denim jacket', category: 'jackets', price: 1450, code: '62210040010', ...variants(['denim'], LETTER_SIZES, {denim: [1, 2, 2, 1]})},
  {id: 'puffer-jacket', name: 'Puffer jacket', category: 'jackets', price: 1950, code: '62210040020', ...variants(['black', 'olive'], LETTER_SIZES, {black: [0, 0, 0, 0], olive: [0, 0, 0, 0]})},
  {id: 'leather-belt', name: 'Leather belt', category: 'accessories', price: 350, code: '6221005001000', stock: 12},
  {id: 'cotton-socks', name: 'Cotton socks, 3 pairs', category: 'accessories', price: 120, favorite: true, code: '6221005002000', stock: 2},
  {id: 'tote-bag', name: 'Canvas tote bag', category: 'accessories', price: 280, code: '6221005003000', stock: 9},
]

/** Every sellable unit of a retail product: {color, size, stock, barcode}. */
export function posVariants(item) {
  if (!item.options?.colors) return [{color: '', size: '', stock: item.stock, barcode: item.code}]
  return item.options.colors.flatMap((color, colorIndex) =>
    item.options.sizes.map((size, sizeIndex) => ({
      color: color.id,
      size: size.id,
      stock: item.stock[color.id][sizeIndex],
      barcode: `${item.code}${colorIndex + 1}${sizeIndex + 1}`,
    }))
  )
}

// A code the prototype's "Scan an unknown code" sends.
export const POS_UNKNOWN_BARCODE = '6229999999999'
