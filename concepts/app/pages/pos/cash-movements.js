// Cash Receipt Pos and Cash Payment Pos: the cash put into or taken out of a
// drawer outside a sale, from every shift, read only. One factory serves both:
// `type` is 'in' for receipts and 'out' for payments. Cash in / out is
// recorded on the point of sale (pages/pos/pos.js).
import {POS_CASH_REASONS, POS_POINTS} from '../../prototype/fixtures/pos.js'
import {escapeHtml} from '../../components/collab/fields.js'
import {intlLocale} from '../../core/locale.js'
import {createDialogShell, redrawDialogIn} from './dialog-shell.js'
import {pageHead} from '../../components/page-head.js'
import {getShifts} from './shift-store.js'

const SCREENS = {
  in: {id: 'pos-cash-receipts', context: 'posCashReceipts', title: 'Cash Receipt Pos', note: 'Cash put into a drawer outside a sale.'},
  out: {id: 'pos-cash-payments', context: 'posCashPayments', title: 'Cash Payment Pos', note: 'Cash taken out of a drawer outside a sale.'},
}

export function createCashMovements({type, t, locale, formatCurrency, formatDate = value => value, trapFocus, releaseFocus, listInstance}) {
  const screen = SCREENS[type]
  const dialogShell = createDialogShell(t)
  const root = document.createElement('div')
  root.className = `${screen.id.slice(4)}-view flex min-h-0 flex-1 flex-col gap-3`
  root.innerHTML = `
    <header data-cash-head></header>
    <div class="canvas" id="${screen.id}-canvas"></div>
    <div class="fnav fnav-list" id="${screen.id}-fnav"></div>
    <div data-cash-dialog></div>`
  const head = root.querySelector('[data-cash-head]')
  const canvas = root.querySelector('.canvas')
  const footer = root.querySelector('.fnav')
  const dialogHost = root.querySelector('[data-cash-dialog]')
  let mounted = false
  let unsubscribeLocale = null
  let dialog = null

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
        menu: [{command: 'details', icon: 'i-external', label: t('Details')}],
        actionHtml: `<button type="button" class="lbtn out justify-center touch:min-h-11" data-action="details" data-record="${id}" aria-label="${escapeHtml(`${t('Details')}: ${reasonOf(entry)}, ${formatCurrency(entry.amount)}, ${moment(entry.time)}`)}">${t('Details')}</button>`,
      }))
  }

  function detailsMarkup(row) {
    const pair = (label, value) => `<div class="flex items-baseline justify-between gap-3"><dt class="min-w-0 text-body text-muted">${escapeHtml(t(label))}</dt><dd class="m-0 min-w-0 text-body text-ink [overflow-wrap:anywhere]">${escapeHtml(value || '—')}</dd></div>`
    return dialogShell({
      title: escapeHtml(t(screen.title)),
      subtitle: escapeHtml(row.amount),
      body: `<dl class="m-0 grid gap-2">${pair('Reason', row.reason)}${pair('POS point', row.point)}${pair('Cashier', row.cashier)}${pair('Recorded on', row.recorded)}${pair('Note', row.note)}</dl>`,
      footer: `<span class="ms-auto"><button type="button" class="lbtn out touch:min-h-11" data-action="dialog-close">${t('Close')}</button></span>`,
      size: 'small',
    })
  }

  function openDetails(id) {
    const row = rows().find(entry => entry.id === id)
    if (!row) return
    dialog = {id, opener: document.activeElement}
    dialogHost.innerHTML = detailsMarkup(row)
    trapFocus?.(dialogHost.querySelector('.dlg'))
    dialogHost.querySelector('[data-action="dialog-close"]').focus()
  }

  // A language change redraws the open dialog in the new language.
  function redrawDialog() {
    if (!dialog) return
    const row = rows().find(entry => entry.id === dialog.id)
    if (row) redrawDialogIn(dialogHost, detailsMarkup(row), trapFocus)
    else closeDialog()
  }

  function closeDialog() {
    if (!dialog) return
    const {opener} = dialog
    dialog = null
    dialogHost.innerHTML = ''
    releaseFocus?.()
    if (opener?.isConnected) opener.focus()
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

  root.addEventListener('click', event => {
    if (event.target.closest('[data-action="details"]')) openDetails(event.target.closest('[data-action="details"]').dataset.record)
  })
  dialogHost.addEventListener('click', event => {
    if (event.target.matches('[data-pos-dialog-scrim]') || event.target.closest('[data-action="dialog-close"]')) closeDialog()
  })
  dialogHost.addEventListener('keydown', event => {
    if (event.key === 'Escape') closeDialog()
  })
  document.addEventListener('pos:row-action', ({detail}) => {
    if (detail.context === screen.context && detail.command === 'details') openDetails(String(detail.key))
  })

  function deactivate() {
    if (!mounted) return
    closeDialog()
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
      unsubscribeLocale ??= locale.subscribe(() => {
        render()
        redrawDialog()
      })
      render()
    },
    deactivate,
    dispose: deactivate,
  }
}
