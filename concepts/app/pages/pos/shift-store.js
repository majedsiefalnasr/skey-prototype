// Shifts of the points of sale: the opening count, the cash taken and given
// back, cash put in or taken out of the drawer, the blind closing count and
// the accountant's clearance. Shared by the point of sale, the clearance
// screen and the return payments.
import {POS_SEED_SHIFTS, POS_SETUP_ISSUES} from '../../prototype/fixtures/pos.js'
import {round} from './order-math.js'

const DAY = 86400000

// The methods the accountant checks against a report from outside the
// drawer: the card machine, the wallet provider, the receipts collected.
// Cash is checked by the count.
export const NON_CASH_METHODS = ['card', 'wallet', 'credit']
const noMethods = () => Object.fromEntries(NON_CASH_METHODS.map(id => [id, 0]))

function seededShift(seed, index) {
  const time = daysAgo => Date.now() - daysAgo * DAY
  // A sample movement was recorded by the shift's cashier an hour before closing.
  const movements = (seed.movements || []).map(entry => ({note: '', ...entry, by: seed.cashier, time: time(seed.closedDaysAgo + 0.04)}))
  const moved = type => round(movements.reduce((total, entry) => total + (entry.type === type ? entry.amount : 0), 0))
  const expected = round(seed.opening + seed.cashIn - seed.cashOut + moved('in') - moved('out'))
  return {
    id: index + 1,
    pointId: seed.pointId,
    cashier: seed.cashier,
    openedAt: seed.openedMinutesAgo ? Date.now() - seed.openedMinutesAgo * 60000 : time(seed.closedDaysAgo + 0.3),
    opening: {counted: seed.opening, previous: seed.opening, difference: 0, note: ''},
    cashIn: seed.cashIn,
    cashOut: seed.cashOut,
    methods: {...noMethods(), ...seed.methods},
    movedIn: moved('in'),
    movedOut: moved('out'),
    movements,
    deferredPaid: [],
    closing: seed.counted === undefined ? null : {counted: seed.counted, expected, difference: round(seed.counted - expected), note: seed.note || '', time: time(seed.closedDaysAgo)},
    closedAt: seed.counted === undefined ? null : time(seed.closedDaysAgo),
    transferred: [],
    pendingSync: false,
    corrections: [],
    clearance: seed.clearedBy ? {by: seed.clearedBy, time: time(seed.closedDaysAgo - 1), byMethod: byMethodOf(seed.methods, seed.byMethod)} : null,
  }
}

// What was expected and received per non-cash method, and any difference.
function byMethodOf(methods = {}, received = {}) {
  return Object.fromEntries(
    NON_CASH_METHODS.filter(id => methods[id]).map(id => {
      const counted = received[id]?.received ?? methods[id]
      return [id, {expected: methods[id], received: counted, difference: round(counted - methods[id]), note: received[id]?.note || ''}]
    })
  )
}

const shifts = POS_SEED_SHIFTS.map(seededShift)

export const getShifts = () => shifts
export const getShift = id => shifts.find(shift => shift.id === id)
export const activeShift = pointId => shifts.find(shift => shift.pointId === pointId && !shift.closedAt)
// The shift a cashier is in, at whatever point. A shift whose count is
// confirmed counts until it is closed.
export const openShiftOf = cashier => shifts.find(shift => shift.cashier === cashier && !shift.closedAt)
export const lastClosedShift = pointId =>
  shifts.filter(shift => shift.pointId === pointId && shift.closedAt).sort((first, second) => second.closedAt - first.closedAt)[0]

// What the drawer should hold. Never shown to the cashier before the count
// is confirmed.
export const expectedCash = shift =>
  round(shift.opening.counted + shift.cashIn - shift.cashOut + shift.movedIn - shift.movedOut)

// The non-cash methods a shift took anything by.
export const nonCashMethods = shift => NON_CASH_METHODS.filter(id => shift.methods[id])

// A count that stands ('opening' or 'closing'): the accountant's latest
// correction of it, else what the cashier confirmed. A corrected opening
// count moves what the drawer should have held at closing.
export const standingCount = (shift, count = 'closing') =>
  shift.corrections.findLast(entry => entry.count === count)?.to ?? shift[count].counted
export const standingExpected = shift => round(shift.closing.expected + standingCount(shift, 'opening') - shift.opening.counted)
export const standingDifference = shift => round(standingCount(shift) - standingExpected(shift))
export const lastCount = (pointId, fallback) => {
  const last = lastClosedShift(pointId)
  return last ? standingCount(last) : fallback
}

const validCount = counted => Number.isFinite(counted) && counted >= 0

// A cashier holds one open shift. A count that differs from the last closing
// one needs a note.
export function openShift({pointId, cashier, counted, previous, note = '', offline = false, time = Date.now()}) {
  const difference = round(counted - previous)
  if (activeShift(pointId) || openShiftOf(cashier) || !validCount(counted) || (difference && !note.trim())) return null
  const shift = {
    id: shifts.length + 1,
    pointId,
    cashier,
    openedAt: time,
    opening: {counted, previous, difference, note: note.trim()},
    cashIn: 0,
    cashOut: 0,
    methods: noMethods(),
    movedIn: 0,
    movedOut: 0,
    movements: [],
    deferredPaid: [],
    closing: null,
    closedAt: null,
    transferred: [],
    pendingSync: offline,
    corrections: [],
    clearance: null,
  }
  shifts.push(shift)
  return shift
}

// `deferred` names a refund paid later, which leaves this drawer.
// `methods` is what the sale took by each non-cash method, net of refunds.
export function recordCash(pointId, {received = 0, refunded = 0, offline = false, deferred = null, methods = {}}) {
  const shift = activeShift(pointId)
  if (!shift || shift.closing) return false
  shift.cashIn = round(shift.cashIn + received)
  shift.cashOut = round(shift.cashOut + refunded)
  NON_CASH_METHODS.forEach(id => (shift.methods[id] = round(shift.methods[id] + (methods[id] || 0))))
  if (deferred) shift.deferredPaid.push(deferred)
  shift.pendingSync ||= offline
  return true
}

// Cash put into or taken out of the drawer outside a sale. It is not
// checked against what the drawer holds, which would reveal it.
export function moveCash(pointId, {type, amount, reason, note = '', by, offline = false, time = Date.now()}) {
  const shift = activeShift(pointId)
  const value = round(amount)
  if (!shift || shift.closing || !['in', 'out'].includes(type) || !(value > 0)) return null
  if (!reason || (reason === 'other' && !note.trim())) return null
  const field = type === 'in' ? 'movedIn' : 'movedOut'
  const movement = {type, amount: value, reason, note: note.trim(), by, time}
  shift[field] = round(shift[field] + value)
  shift.movements.push(movement)
  shift.pendingSync ||= offline
  return movement
}

// The confirmed count is locked: a second confirm changes nothing.
export function confirmCount(pointId, {counted, offline = false, transferred = [], time = Date.now()}) {
  const shift = activeShift(pointId)
  if (!shift || shift.closing || !validCount(counted)) return null
  const expected = expectedCash(shift)
  shift.closing = {counted, expected, difference: round(counted - expected), note: '', time}
  shift.transferred = [...transferred]
  shift.pendingSync ||= offline
  return shift
}

export function closeShift(pointId, {note = '', time = Date.now()} = {}) {
  const shift = activeShift(pointId)
  if (!shift?.closing || (shift.closing.difference && !note.trim())) return null
  shift.closing.note = note.trim()
  shift.closedAt = time
  return shift
}

export function syncShifts() {
  const waiting = shifts.filter(shift => shift.pendingSync)
  waiting.forEach(shift => (shift.pendingSync = false))
  return waiting.length
}

// An accountant can act on a closed shift that has synced and is not cleared.
const clearable = shift => Boolean(shift?.closedAt) && !shift.clearance && !shift.pendingSync

export function correctCount(id, {count = 'closing', counted, reason, by, time = Date.now()}) {
  const shift = getShift(id)
  if (!clearable(shift) || !validCount(counted) || counted === standingCount(shift, count) || !reason.trim()) return null
  shift.corrections.push({count, from: standingCount(shift, count), to: counted, reason: reason.trim(), by, time})
  return shift
}

// Approving needs what was received for every method the shift took anything
// by, and a note wherever it differs from what was expected.
// `received` maps a method to {received, note}.
export function approveClearance(id, {by, time = Date.now(), received = {}}) {
  const shift = getShift(id)
  if (!clearable(shift)) return null
  const byMethod = {}
  for (const method of nonCashMethods(shift)) {
    const entry = received[method]
    if (!validCount(entry?.received)) return null
    const difference = round(entry.received - shift.methods[method])
    const note = (entry.note || '').trim()
    if (difference && !note) return null
    byMethod[method] = {expected: shift.methods[method], received: entry.received, difference, note}
  }
  shift.clearance = {by, time, byMethod}
  return shift
}

// What a point is missing before it can open or take a payment method.
export function pointReadiness(point) {
  const issues = (point.issues || []).map(id => ({id, ...POS_SETUP_ISSUES[id]}))
  return {
    issues,
    canOpen: !issues.some(issue => issue.blocks === 'open'),
    blockedMethods: Object.fromEntries(issues.filter(issue => issue.blocks !== 'open').map(issue => [issue.blocks, issue])),
  }
}
