// The statistics cards of the POS lists, in the shape the shared list expects.
export function createPosListStatistics({t, dataListPercent, formatCurrency, sourceCount} = {}) {
  const sum = (rows, key) => rows.reduce((total, row) => total + Number(row[key] || 0), 0)
  const where = (rows, test) => rows.filter(test)

  function card(label, value, support, supportAr, {icon = 'i-doc', tone = 'information', progress = 100, attention = false} = {}) {
    return {
      label: t(label),
      value,
      support,
      supportAr,
      icon,
      tone,
      progress,
      operation: t(label),
      benchmark: support,
      trend: [40, 48, 45, 58, 62, progress],
      trendLabel: 'Current filtered scope',
      trendTone: 'neutral',
      ...(attention ? {attention: true, attentionLabel: t(label), attentionValue: value, attentionSupport: support} : {}),
    }
  }

  // The first card of every list: how much of the list is in view.
  function inView(context, label, rows) {
    const all = sourceCount(context)
    return card(label, rows.length, `of ${all} in total`, `من إجمالي ${all}`, {progress: dataListPercent(rows.length, all)})
  }

  // A count of some of the rows, with its share of the view.
  function share(label, rows, part, options) {
    const rate = dataListPercent(part.length, rows.length)
    return card(label, part.length, `${rate}% of this view`, `${rate}% من هذا العرض`, {progress: rate, ...options})
  }

  const money = (label, value, options) =>
    card(label, formatCurrency(value), 'Across the current view', 'في العرض الحالي', {icon: 'i-cash', tone: 'neutral', ...options})

  const done = {icon: 'i-check', tone: 'success'}
  const waiting = {icon: 'i-clock', tone: 'warning', attention: true}

  const cashMovements = (context, label, totalLabel) => rows => [
    inView(context, label, rows),
    money('Average amount', rows.length ? sum(rows, 'amountValue') / rows.length : 0),
    money(totalLabel, sum(rows, 'amountValue')),
  ]

  return {
    posCashReceipts: cashMovements('posCashReceipts', 'Receipts in view', 'Added value'),
    posCashPayments: cashMovements('posCashPayments', 'Payments in view', 'Taken out value'),
    posInvoices: rows => [
      inView('posInvoices', 'Invoices in view', rows),
      share('With returns', rows, where(rows, row => row.returnLabel), {icon: 'i-refresh', tone: 'warning', attention: true}),
      money('Average invoice', rows.length ? sum(rows, 'amountValue') / rows.length : 0),
      money('Sold value', sum(rows, 'amountValue'), done),
    ],
    posReturns: rows => [
      inView('posReturns', 'Returns in view', rows),
      money('Average return', rows.length ? sum(rows, 'amountValue') / rows.length : 0),
      money('Refunded value', sum(rows, 'amountValue')),
    ],
    posRefunds: rows => [
      inView('posRefunds', 'Refunds in view', rows),
      share('To pay', rows, where(rows, row => row.status === 'due'), waiting),
      money('Amount to pay', sum(where(rows, row => row.status === 'due'), 'amountValue')),
      money('Paid out', sum(where(rows, row => row.status === 'paid'), 'amountValue'), done),
    ],
    posReservations: rows => [
      inView('posReservations', 'Bookings in view', rows),
      card('Guests', sum(rows, 'guests'), 'Across the current view', 'في العرض الحالي', {icon: 'i-user'}),
      share('Table occupied', rows, where(rows, row => row.occupied), waiting),
    ],
    posClearance: rows => [
      inView('posClearance', 'Shifts in view', rows),
      share('Waiting for clearance', rows, where(rows, row => row.status === 'waiting'), waiting),
      share('Cleared', rows, where(rows, row => row.status === 'cleared'), done),
      share('With a difference', rows, where(rows, row => row.differenceValue), {tone: 'warning', icon: 'i-cash'}),
    ],
    deliveryOrders: rows => [
      inView('deliveryOrders', 'Orders in view', rows),
      share('Out for delivery', rows, where(rows, row => row.status === 'out')),
      share('Late', rows, where(rows, row => row.late), waiting),
      money('Cash to collect', sum(where(rows, row => row.paymentKey === 'cod' && row.status !== 'delivered'), 'totalValue')),
    ],
    posWaiter: rows => [
      inView('posWaiter', 'Tables in view', rows),
      card('Items to serve', sum(rows, 'count'), 'Across the current view', 'في العرض الحالي', {icon: 'i-check', tone: 'success'}),
    ],
    kitchen: rows => [
      inView('kitchen', 'Orders in view', rows),
      share('Pending', rows, where(rows, row => row.status === 'pending'), waiting),
      share('Preparing', rows, where(rows, row => row.status === 'preparing')),
      share('Ready', rows, where(rows, row => row.status === 'ready'), done),
    ],
  }
}
