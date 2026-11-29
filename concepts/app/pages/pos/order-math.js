// Point of Sale money rules, kept free of the DOM so they can be tested:
// line prices from options, order totals (order discount, then VAT on top)
// and payments (several methods, partial amounts, cash change).

export const round = value => Math.round((Number(value) + Number.EPSILON) * 100) / 100

/** Unit price of one item with its chosen size and add-ons. */
export function unitPrice(item, {size = '', addons = []} = {}) {
  const sizeDelta = item.options?.sizes?.find(option => option.id === size)?.delta || 0
  const addonTotal = addons.reduce(
    (sum, id) => sum + (item.options?.addons?.find(option => option.id === id)?.price || 0),
    0
  )
  return round(item.price + sizeDelta + addonTotal)
}

/** Order discount in money: a percent of the subtotal or a fixed amount,
 *  never more than the subtotal. */
export function discountAmount(subtotal, discount) {
  const value = Math.max(0, Number(discount?.value) || 0)
  const amount = discount?.type === 'percent' ? (subtotal * Math.min(value, 100)) / 100 : value
  return round(Math.min(amount, subtotal))
}

/** Totals for a list of {unit, qty} lines. VAT is charged after the discount. */
export function orderTotals(lines, {discount = null, vatRate = 0} = {}) {
  const subtotal = round(lines.reduce((sum, line) => sum + line.unit * line.qty, 0))
  const off = discountAmount(subtotal, discount)
  const vat = round((subtotal - off) * vatRate)
  const total = round(subtotal - off + vat)
  const count = lines.reduce((sum, line) => sum + line.qty, 0)
  return {subtotal, discount: off, vat, total, count}
}

export function paidAmount(payments) {
  return round(payments.reduce((sum, payment) => sum + payment.amount, 0))
}

export function remainingAmount(total, payments) {
  return Math.max(0, round(total - paidAmount(payments)))
}

/**
 * Checks one payment against the remaining amount. Cash may be more than
 * the remaining amount (the difference is change); card and e-wallet may
 * not. Returns {ok, applied, tendered, change} or {ok: false, reason}.
 */
export function takePayment(remaining, method, entered) {
  const amount = round(entered)
  if (!(amount > 0)) return {ok: false, reason: 'empty'}
  if (remaining <= 0) return {ok: false, reason: 'settled'}
  if (method !== 'cash' && amount > remaining) return {ok: false, reason: 'over'}
  const applied = Math.min(amount, remaining)
  return {ok: true, applied, tendered: amount, change: round(amount - applied)}
}
