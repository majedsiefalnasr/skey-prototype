// What the shared data-list needs to show POS orders the way it shows invoices:
// the face of a Kanban card (pages/invoices/kanban.js) and the statistics cards.

import {encodeHtml} from '../../core/locale.js'
import {POS_ORDER_STATUSES} from '../../prototype/fixtures/pos.js'

/** The face of one order on the Kanban board, shaped like the invoice card. */
export function posOrderFace(row, t) {
  const status = POS_ORDER_STATUSES[row.status]
  return {
    title: row.numberLabel,
    subtitle: `${row.typeLabel} · ${row.place}`,
    total: row.total,
    statusBadge: `<span class="badge ${status.tone}" data-state-indicator>${encodeHtml(t(status.label))}</span>`,
    facts: [
      [t('Items'), String(row.items)],
      [t('Time'), row.time],
      [t('Cashier'), row.cashier],
    ],
  }
}

export function createPosOrderStatistics({dataListPercent, formatCurrency, sourceCount} = {}) {
  function posOrderStatistics(rows, config, total) {
    const all = sourceCount()
    const count = status => rows.filter(row => row.status === status).length
    const open = count('open')
    const held = count('hold')
    const openRate = dataListPercent(open, total)
    const heldRate = dataListPercent(held, total)
    const paidValue = rows
      .filter(row => row.status === 'paid')
      .reduce((sum, row) => sum + row.amount, 0)
    return [
      {
        label: 'Orders in view',
        value: rows.length,
        support: `of ${all} total orders`,
        supportAr: `من إجمالي ${all} طلب`,
        icon: 'i-doc',
        tone: 'information',
        progress: dataListPercent(rows.length, all),
        operation: 'Review the current order queue',
        benchmark: `${dataListPercent(rows.length, all)}% of all orders`,
        trend: [40, 48, 45, 58, 62, 70],
        trendLabel: 'Current filtered scope',
        trendTone: 'neutral',
      },
      {
        label: 'In progress',
        value: open,
        support: `${openRate}% of this view`,
        supportAr: `${openRate}% من هذا العرض`,
        icon: 'i-clock',
        tone: 'information',
        progress: openRate,
        operation: 'Review orders still being served',
        benchmark: `${openRate}% of this view`,
        trend: [20, 28, 35, 30, 38, openRate],
        trendLabel: 'Current filtered scope',
        trendTone: 'neutral',
      },
      {
        label: 'Held',
        value: held,
        support: `${heldRate}% need attention`,
        supportAr: `${heldRate}% تحتاج إلى مراجعة`,
        icon: 'i-lock',
        tone: 'warning',
        progress: heldRate,
        operation: 'Review held orders',
        benchmark: 'Threshold 15%',
        trend: [30, 27, 24, 21, 18, heldRate],
        trendLabel: heldRate <= 15 ? 'Within threshold' : `${heldRate - 15} pts above threshold`,
        trendTone: heldRate <= 15 ? 'success' : 'warning',
        attention: true,
        attentionLabel: 'Held orders',
        attentionValue: held,
        attentionSupport: `${heldRate}% of the current view needs review`,
      },
      {
        label: 'Paid value',
        value: formatCurrency(paidValue),
        support: 'Paid orders in the current view',
        supportAr: 'الطلبات المدفوعة في العرض الحالي',
        icon: 'i-check',
        tone: 'success',
        progress: 100,
        operation: 'Review paid orders',
        benchmark: `${rows.filter(row => row.status === 'paid').length} paid orders`,
        trend: [42, 49, 47, 58, 71, 78],
        trendLabel: 'Current filtered scope',
        trendTone: 'neutral',
      },
    ]
  }

  return {posOrderStatistics}
}
