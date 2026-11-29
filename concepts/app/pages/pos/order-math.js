// Point of Sale money rules, kept free of the DOM so they can be tested:
// line prices from options, line discounts, order totals (order discount,
// then VAT on top or VAT inside a shelf price) and payments (several
// methods, partial amounts, cash change).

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

/** One line after its own discount, if it has one. */
export function lineTotal(line) {
  const gross = round(line.unit * line.qty)
  return round(gross - discountAmount(gross, line.discount))
}

/** Totals for a list of {unit, qty, discount?} lines. Line discounts come
 *  first, then the order discount. VAT is charged on what is left, or, when
 *  prices include VAT, is the part of the total that is VAT. */
export function orderTotals(lines, {discount = null, vatRate = 0, vatIncluded = false} = {}) {
  const subtotal = round(lines.reduce((sum, line) => sum + lineTotal(line), 0))
  const off = discountAmount(subtotal, discount)
  const net = round(subtotal - off)
  const vat = vatIncluded ? round(net - net / (1 + vatRate)) : round(net * vatRate)
  const total = vatIncluded ? net : round(net + vat)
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
