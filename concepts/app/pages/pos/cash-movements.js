// Cash Receipt Pos and Cash Payment Pos: the cash put into or taken out of a
// drawer outside a sale, from every shift, read only. One factory serves both:
// `type` is 'in' for receipts and 'out' for payments. Cash in / out is
// recorded on the point of sale (pages/pos/pos.js).
import {POS_CASH_REASONS, POS_POINTS} from '../../prototype/fixtures/pos.js'
import {intlLocale} from '../../core/locale.js'
import {pageHead} from '../../components/page-head.js'
import {getShifts} from './shift-store.js'

const SCREENS = {
  in: {id: 'pos-cash-receipts', context: 'posCashReceipts', title: 'Cash Receipt Pos', note: 'Cash put into a drawer outside a sale.'},
  out: {id: 'pos-cash-payments', context: 'posCashPayments', title: 'Cash Payment Pos', note: 'Cash taken out of a drawer outside a sale.'},
}

export function createCashMovements({type, t, locale, formatCurrency, formatDate = value => value, listInstance}) {
  const screen = SCREENS[type]
  const root = document.createElement('div')
  root.className = `${screen.id.slice(4)}-view flex min-h-0 flex-1 flex-col gap-3`
  root.innerHTML = `
    <header data-cash-head></header>
    <div class="canvas" id="${screen.id}-canvas"></div>
    <div class="fnav fnav-list" id="${screen.id}-fnav"></div>`
  const head = root.querySelector('[data-cash-head]')
  const canvas = root.querySelector('.canvas')
  const footer = root.querySelector('.fnav')
  let mounted = false
  let unsubscribeLocale = null

  const moment = time => {
    const date = new Date(time)
    return `${formatDate(date.toLocaleDateString('en-CA'))} ${date.toLocaleTimeString(intlLocale(locale.getLocale?.()), {hour: '2-digit', minute: '2-digit'})}`
  }
  const reasonOf = entry => t(POS_CASH_REASONS[type].find(option => option.id === entry.reason).label)

  function rows() {
    return getShifts()
      .flatMap(shift => shift.movements.map((entry, index) => ({entry, shift, id: `${shift.id}-${index}`})))
      .filter(({entry}) => entry.type === type)
      .map(({entry, shift, id}) => ({
        id,
        time: entry.time,
        recorded: moment(entry.time),
        point: t(POS_POINTS.find(point => point.id === shift.pointId).name),
        cashier: entry.by,
        status: entry.reason,
        reason: reasonOf(entry),
        note: entry.note ? t(entry.note) : '',
        amount: formatCurrency(entry.amount),
        amountValue: entry.amount,
      }))
  }

  function render() {
    head.innerHTML = pageHead({
      t,
      section: t('POS System Management'),
      title: t(screen.title),
      context: screen.context,
      note: t(screen.note),
    })
    listInstance.setRows(rows())
    listInstance.activate({root: canvas, footer})
  }

  function deactivate() {
    if (!mounted) return
    unsubscribeLocale?.()
    unsubscribeLocale = null
    listInstance.deactivate()
    mounted = false
    root.remove()
  }

  return {
    id: screen.id,
    get roots() {
      return mounted ? [root] : []
    },
    activate() {
      if (!root.isConnected) document.querySelector('.page-content').append(root)
      root.hidden = false
      mounted = true
      unsubscribeLocale ??= locale.subscribe(() => render())
      render()
    },
    deactivate,
    dispose: deactivate,
  }
}
