// Point of Sale sample data for a restaurant: the POS points a cashier
// chooses from and the menu the order screen sells. Read-only; the page
// copies what it changes. Prices exclude VAT; VAT is added on top.
import {CURRENT_USER} from './profile.js'

export const POS_VAT_RATE = 0.14
export const POS_CURRENCY = 'EGP'
export const POS_CURRENT_CASHIER = CURRENT_USER.name

export const POS_BRANCHES = [
  {id: 'cairo', label: 'Cairo'},
  {id: 'october', label: '6th of October'},
  {id: 'alexandria', label: 'Alexandria'},
]

export const POS_ORDER_TYPES = [
  {id: 'dine-in', label: 'Dine in'},
  {id: 'takeaway', label: 'Takeaway'},
  {id: 'delivery', label: 'Delivery'},
]

/* A point is available (no open shift), mine (the current user's shift),
   in use (another cashier's shift) or closed (closed by a manager).
   Badge tones are the shared `.badge` variants. */
export const POS_POINT_STATUSES = {
  available: {label: 'Available', tone: 'ok'},
  mine: {label: 'Your shift', tone: 'fix'},
  'in-use': {label: 'In use', tone: 'gray'},
  closed: {label: 'Closed', tone: 'danger'},
}

export const POS_POINTS = [
  {id: 'main-hall', name: 'Main hall', branch: 'cairo', status: 'mine', cashier: POS_CURRENT_CASHIER, shiftStart: '08:30', orderTypes: ['dine-in', 'takeaway'], lastClosing: '2026-11-28', cashBalance: 1500, offline: false, unsynced: 0},
  {id: 'terrace', name: 'Terrace', branch: 'cairo', status: 'available', cashier: '', shiftStart: '', orderTypes: ['dine-in'], lastClosing: '2026-11-28', cashBalance: 1000, offline: false, unsynced: 0},
  {id: 'takeaway-counter', name: 'Takeaway counter', branch: 'cairo', status: 'in-use', cashier: 'Mona Hassan', shiftStart: '09:00', orderTypes: ['takeaway', 'delivery'], lastClosing: '2026-11-28', cashBalance: 2350, offline: false, unsynced: 0},
  {id: 'cafe-bar', name: 'Café bar', branch: 'cairo', status: 'closed', cashier: '', shiftStart: '', orderTypes: ['dine-in', 'takeaway'], lastClosing: '2026-11-26', cashBalance: 0, offline: false, unsynced: 0},
  {id: 'drive-thru', name: 'Drive-thru', branch: 'october', status: 'available', cashier: '', shiftStart: '', orderTypes: ['takeaway'], lastClosing: '2026-11-27', cashBalance: 800, offline: true, unsynced: 3},
  {id: 'family-hall', name: 'Family hall', branch: 'october', status: 'closed', cashier: '', shiftStart: '', orderTypes: ['dine-in', 'takeaway'], lastClosing: '2026-11-25', cashBalance: 0, offline: false, unsynced: 0},
  {id: 'sea-view', name: 'Sea view', branch: 'alexandria', status: 'in-use', cashier: 'Karim Adel', shiftStart: '11:00', orderTypes: ['dine-in', 'takeaway', 'delivery'], lastClosing: '2026-11-28', cashBalance: 3100, offline: false, unsynced: 0},
  {id: 'delivery-desk', name: 'Delivery desk', branch: 'alexandria', status: 'available', cashier: '', shiftStart: '', orderTypes: ['delivery'], lastClosing: '2026-11-28', cashBalance: 500, offline: false, unsynced: 0},
]

/* Order statuses: open (in progress), hold (held, keeps its table), paid and
   canceled. A cancelled order stays listed, with who cancelled it and when,
   so a manager can review it. Badge tones are the shared `.badge` variants. */
export const POS_ORDER_STATUSES = {
  open: {label: 'In progress', tone: 'fix'},
  hold: {label: 'Held', tone: 'warn'},
  paid: {label: 'Paid', tone: 'ok'},
  canceled: {label: 'Cancelled', tone: 'danger'},
}

/* The restaurant floors. A table spans `w` columns and `h` rows of the
   8-column floor grid. `reservation` is today's booking, if any: one per
   table. */
export const POS_FLOORS = [
  {id: 'first', label: '1st floor'},
  {id: 'second', label: '2nd floor'},
  {id: 'out', label: 'Out area'},
]

export const POS_TABLE_PLAN = [
  {id: 'A1', floor: 'first', col: 1, row: 1, w: 2, h: 1, seats: 4},
  {id: 'A2', floor: 'first', col: 4, row: 1, w: 1, h: 1, seats: 2},
  {id: 'A3', floor: 'first', col: 5, row: 1, w: 2, h: 1, seats: 4},
  {id: 'A4', floor: 'first', col: 7, row: 1, w: 2, h: 1, seats: 4},
  {id: 'A5', floor: 'first', col: 1, row: 2, w: 1, h: 1, seats: 2},
  {id: 'A6', floor: 'first', col: 2, row: 2, w: 2, h: 1, seats: 4},
  {id: 'A7', floor: 'first', col: 4, row: 2, w: 2, h: 1, seats: 4},
  {id: 'A8', floor: 'first', col: 6, row: 2, w: 1, h: 1, seats: 2},
  {id: 'A9', floor: 'first', col: 7, row: 2, w: 2, h: 1, seats: 6, reservation: {name: 'Heba Mostafa', time: '20:30', guests: '6', phone: '0100 234 5678', note: 'Birthday, a cake at 21:00'}},
  {id: 'A10', floor: 'first', col: 1, row: 3, w: 2, h: 1, seats: 4},
  {id: 'A11', floor: 'first', col: 3, row: 3, w: 1, h: 2, seats: 6},
  {id: 'A12', floor: 'first', col: 4, row: 3, w: 2, h: 1, seats: 4},
  {id: 'B1', floor: 'second', col: 1, row: 1, w: 2, h: 1, seats: 4},
  {id: 'B2', floor: 'second', col: 3, row: 1, w: 2, h: 1, seats: 4, reservation: {name: 'Karim Adel', time: '21:00', guests: '4', phone: '', note: ''}},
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
  {number: 1041, pointId: 'main-hall', type: 'dine-in', table: 'A3', guests: '4', customer: 'Walk-in customer', status: 'open', minutesAgo: 35, lines: [{itemId: 'kofta', size: 'regular', addons: ['rice'], qty: 2}, {itemId: 'lemon-mint', size: 'large', addons: [], qty: 2}]},
  {number: 1042, pointId: 'main-hall', type: 'dine-in', table: 'A7', guests: '2', customer: 'Walk-in customer', status: 'open', minutesAgo: 12, lines: [{itemId: 'shakshuka', size: '', addons: [], qty: 1}, {itemId: 'tea', size: '', addons: [], qty: 2}]},
  {number: 1043, pointId: 'main-hall', type: 'takeaway', table: '', guests: '1', customer: 'Ahmed Samir', status: 'hold', minutesAgo: 8, lines: [{itemId: 'koshari', size: 'regular', addons: ['crispy-onion'], qty: 1}, {itemId: 'water', size: '', addons: [], qty: 1}]},
  {number: 1040, pointId: 'main-hall', type: 'takeaway', table: '', guests: '1', customer: 'Walk-in customer', status: 'canceled', minutesAgo: 52, canceledMinutesAgo: 47, cancelReason: 'changed-mind', lines: [{itemId: 'tea', size: '', addons: [], qty: 3}]},
]

// Why an order was cancelled. "Other" asks for a note.
export const POS_CANCEL_REASONS = [
  {id: 'changed-mind', label: 'Customer changed their mind'},
  {id: 'wrong-order', label: 'Order entered by mistake'},
  {id: 'long-wait', label: 'Waited too long'},
  {id: 'unavailable', label: 'Item not available'},
  {id: 'other', label: 'Other'},
]

export const POS_CUSTOMERS = ['Walk-in customer', 'Ahmed Samir', 'Nour El-Din', 'Heba Mostafa']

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
  {id: 'foul', name: 'Foul medames', category: 'breakfast', price: 35, favorite: true},
  {id: 'taameya', name: 'Taameya plate', category: 'breakfast', price: 30},
  {id: 'shakshuka', name: 'Shakshuka', category: 'breakfast', price: 55},
  {id: 'feteer', name: 'Feteer with honey', category: 'breakfast', price: 90, soldOut: true},
  {id: 'kofta', name: 'Kofta', category: 'grills', price: 185, favorite: true, options: {sizes: SIZES, addons: GRILL_ADDONS}},
  {id: 'chicken-grill', name: 'Grilled chicken', category: 'grills', price: 160, options: {sizes: SIZES, addons: GRILL_ADDONS}},
  {id: 'mixed-grill', name: 'Mixed grill', category: 'grills', price: 320, options: {sizes: SIZES, addons: GRILL_ADDONS}},
  {id: 'koshari', name: 'Koshari', category: 'mains', price: 60, favorite: true, options: {sizes: SIZES, addons: [{id: 'crispy-onion', label: 'Extra crispy onion', price: 10}, {id: 'hot-sauce', label: 'Hot sauce', price: 5}]}},
  {id: 'molokhia', name: 'Molokhia with rice', category: 'mains', price: 95},
  {id: 'fattah', name: 'Fattah', category: 'mains', price: 140},
  {id: 'shawarma', name: 'Chicken shawarma', category: 'mains', price: 85, favorite: true},
  {id: 'om-ali', name: 'Om Ali', category: 'desserts', price: 65},
  {id: 'basbousa', name: 'Basbousa', category: 'desserts', price: 40},
  {id: 'rice-pudding', name: 'Rice pudding', category: 'desserts', price: 35},
  {id: 'lemon-mint', name: 'Lemon mint', category: 'drinks', price: 45, favorite: true, options: {sizes: DRINK_SIZES, addons: []}},
  {id: 'mango', name: 'Mango juice', category: 'drinks', price: 55, options: {sizes: DRINK_SIZES, addons: []}},
  {id: 'turkish-coffee', name: 'Turkish coffee', category: 'drinks', price: 40},
  {id: 'tea', name: 'Tea', category: 'drinks', price: 20},
  {id: 'water', name: 'Mineral water', category: 'drinks', price: 15},
]
