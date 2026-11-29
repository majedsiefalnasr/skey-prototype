// Point of Sale money rules, kept free of the DOM so they can be tested:
// line prices from options, line discounts, order totals (order discount,
// then VAT on top or VAT inside a shelf price) and payments (several
// methods, partial amounts, cash change), and returns (what a returned
// unit refunds, where the refund goes, and the totals of an exchange).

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

/**
 * What each line of a paid order cost the customer: its share of the
 * total, after its line discount, the order discount and VAT. The shares
 * add up to the total exactly; the last line takes the rounding.
 */
export function lineShares(lines, totals) {
  let given = 0
  return lines.map((line, index) => {
    const share =
      index === lines.length - 1
        ? round(totals.total - given)
        : totals.subtotal
          ? round((lineTotal(line) * totals.total) / totals.subtotal)
          : 0
    given = round(given + share)
    return share
  })
}

/**
 * The refund for `qty` more units of a line whose share is `share` for
 * `lineQty` units, after `already` units came back. It is the difference
 * of two rounded amounts, so the refunds of every unit add up to the share.
 */
export function refundAmount(share, lineQty, already, qty) {
  return round(round((share * (already + qty)) / lineQty) - round((share * already) / lineQty))
}

/**
 * Splits a refund over the methods the order was paid with, up to what
 * each method paid less what was already refunded to it. Card and
 * e-wallet come first: money goes back where it came from, and a card
 * purchase never turns into cash from the drawer. Returns [{method, amount}].
 */
export function refundSplit(amount, payments, refunded = []) {
  const left = new Map()
  payments.forEach(payment => left.set(payment.method, round((left.get(payment.method) || 0) + payment.amount)))
  refunded.forEach(refund => left.set(refund.method, round((left.get(refund.method) || 0) - refund.amount)))
  const methods = [...left.keys()].sort((first, second) => Number(first === 'cash') - Number(second === 'cash'))
  let rest = round(amount)
  const split = []
  for (const method of methods) {
    const take = round(Math.min(rest, Math.max(0, left.get(method))))
    if (take > 0) {
      split.push({method, amount: take})
      rest = round(rest - take)
    }
  }
  if (rest > 0) {
    const cash = split.find(entry => entry.method === 'cash')
    if (cash) cash.amount = round(cash.amount + rest)
    else split.push({method: 'cash', amount: rest})
  }
  return split
}

/**
 * Totals of an exchange: the new items' totals less the refund for the
 * returned ones. The refund includes VAT, so its VAT comes off the VAT.
 * A negative total is owed to the customer.
 */
export function exchangeTotals(saleTotals, refund, vatRate) {
  const returned = round(refund)
  const refundVat = round(returned - returned / (1 + vatRate))
  return {...saleTotals, returned, vat: round(saleTotals.vat - refundVat), total: round(saleTotals.total - returned)}
}
