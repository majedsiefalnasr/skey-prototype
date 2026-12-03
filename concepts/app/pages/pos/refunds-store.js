// Money a return gives back later or as credit: cash that could not be
// handed over at the return (a deferred refund), and credit receipts, which
// are spent in parts. Sample data in memory, shared by the point of sale and
// the return payments screen.
import {POS_SEED_CREDIT_RECEIPTS, POS_SEED_DEFERRED_REFUNDS} from '../../prototype/fixtures/pos.js'
import {round} from './order-math.js'
import {openShiftOf, recordCash} from './shift-store.js'

export const CREDIT_CODE_LENGTH = 12

const daysAgo = days => Date.now() - days * 86400000
const deferred = POS_SEED_DEFERRED_REFUNDS.map(({daysAgo: returned, paidDaysAgo, ...entry}) => ({
  note: '',
  ...entry,
  time: daysAgo(returned),
  paid: paidDaysAgo === undefined ? null : {by: entry.by, pointId: entry.pointId, time: daysAgo(paidDaysAgo)},
}))
const receipts = POS_SEED_CREDIT_RECEIPTS.map(receipt => ({...receipt}))

export const getDeferredRefunds = () => deferred
export const getDeferredRefund = number => deferred.find(entry => entry.number === number)

export function deferRefund({number, original, customer, pointId, amount, reason, note = '', by, time = Date.now()}) {
  if (getDeferredRefund(number) || !(amount > 0)) return null
  const entry = {number, original, customer, pointId, amount: round(amount), reason, note: note.trim(), by, time, paid: null}
  deferred.push(entry)
  return entry
}

// Paid once, from the cashier's open shift. It needs a connection, so two
// devices never pay the same refund.
export function payDeferredRefund(number, {cashier, offline = false, time = Date.now()}) {
  const entry = getDeferredRefund(number)
  const shift = openShiftOf(cashier)
  if (!entry || entry.paid || offline || !shift || shift.closing) return null
  recordCash(shift.pointId, {refunded: entry.amount, deferred: {number, amount: entry.amount, by: cashier, time}})
  entry.paid = {by: cashier, pointId: shift.pointId, time}
  return entry
}

export const getCreditReceipts = () => receipts
export const getCreditReceipt = code => receipts.find(receipt => receipt.code === code)

/** A typed or scanned receipt code: Latin digits only, at most its length. */
export const cleanCreditCode = text =>
  String(text)
    .replace(/[٠-٩]/g, digit => digit.charCodeAt(0) - 0x660)
    .replace(/\D/g, '')
    .slice(0, CREDIT_CODE_LENGTH)

export function issueCreditReceipt({amount, number, time = Date.now()}) {
  const last = Math.max(...receipts.map(receipt => Number(receipt.code)))
  const receipt = {code: String(last + 1), amount: round(amount), balance: round(amount), number, time}
  receipts.push(receipt)
  return receipt
}

export function spendCreditReceipt(code, amount) {
  const receipt = getCreditReceipt(code)
  if (!receipt || !(amount > 0) || round(amount) > receipt.balance) return false
  receipt.balance = round(receipt.balance - amount)
  return true
}

// A return of a purchase paid by credit receipt puts the money back on it.
export function restoreCreditReceipt(code, amount) {
  const receipt = getCreditReceipt(code)
  if (!receipt || !(amount > 0)) return false
  receipt.balance = Math.min(receipt.amount, round(receipt.balance + amount))
  return true
}
