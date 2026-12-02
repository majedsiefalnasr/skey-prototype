// Cash payment for returns: refunds that could not be paid at the return,
// listed on the shared data-list with what was paid, when and by whom. A
// cashier pays one from their open shift, once, and only online. The rules
// are in docs/design-rationale/point-of-sale.md.
import {POS_CURRENT_CASHIER, POS_DEFER_REASONS, POS_POINTS} from '../../prototype/fixtures/pos.js'
import {escapeHtml} from '../../components/collab/fields.js'
import {createConfirm} from '../../components/collab/panel.js'
import {intlLocale} from '../../core/locale.js'
import {TOUCH} from './dialog-shell.js'
import {getDeferredRefund, getDeferredRefunds, payDeferredRefund} from './refunds-store.js'
import {openShiftOf} from './shift-store.js'
import {paidAmount} from './order-math.js'

const ROOT_CLASS = 'return-payments-view flex min-h-0 flex-1 flex-col gap-3 pb-4'

export function createReturnPayments({t, locale, formatCurrency, formatDate = value => value, toast, navigate, listInstance}) {
  const confirm = createConfirm()
  const root = document.createElement('div')
  root.className = ROOT_CLASS
  root.innerHTML = `
    <p class="sr-only" aria-live="polite" data-refunds-live></p>
    <header data-refunds-head></header>
    <div data-refunds-notice></div>
    <div class="canvas" id="pos-refunds-canvas"></div>
    <div class="fnav fnav-list" id="pos-refunds-fnav"></div>`
  const head = root.querySelector('[data-refunds-head]')
  const notice = root.querySelector('[data-refunds-notice]')
  const canvas = root.querySelector('#pos-refunds-canvas')
  const footer = root.querySelector('#pos-refunds-fnav')
  const live = root.querySelector('[data-refunds-live]')
  let mounted = false
  let unsubscribeLocale = null
  let keyAbort = null

  const esc = value => escapeHtml(String(value ?? ''))
  const tr = (key, values = {}) =>
    Object.entries(values).reduce((text, [name, value]) => text.replaceAll(`{${name}}`, String(value)), t(key))
  const money = value => formatCurrency(value)
  const moment = time => {
    const date = new Date(time)
    return `${formatDate(date.toLocaleDateString('en-CA'))} ${date.toLocaleTimeString(intlLocale(locale.getLocale?.()), {hour: '2-digit', minute: '2-digit'})}`
  }
  const pointName = id => t(POS_POINTS.find(point => point.id === id).name)
  const offline = () => Boolean(document.getElementById('pos-offline')?.checked)
  const payingShift = () => {
    const shift = openShiftOf(POS_CURRENT_CASHIER)
    return shift && !shift.closing ? shift : null
  }

  // Why nothing can be paid now, or ''.
  function blockedText() {
    if (offline()) return t('Paying a refund needs a connection, so it is never paid twice on two devices.')
    return payingShift() ? '' : t('Start a shift to pay refunds. The cash leaves your drawer.')
  }

  function row(entry, blocked) {
    const reason = entry.reason === 'other' ? entry.note : t(POS_DEFER_REASONS.find(option => option.id === entry.reason).label)
    return {
      id: String(entry.number),
      number: tr('Return #{number}', {number: entry.number}),
      original: tr('Order #{number}', {number: entry.original}),
      customer: t(entry.customer),
      amount: money(entry.amount),
      reason,
      returned: `${moment(entry.time)} · ${entry.by}`,
      point: pointName(entry.pointId),
      status: entry.paid ? 'paid' : 'due',
      statusLabel: t(entry.paid ? 'Paid' : 'To pay'),
      paidLabel: entry.paid ? tr('{time} by {name}', {time: moment(entry.paid.time), name: entry.paid.by}) : '',
      payLabel: tr('Pay {amount}', {amount: money(entry.amount)}),
      blocked,
    }
  }

  function headMarkup() {
    const due = getDeferredRefunds().filter(entry => !entry.paid)
    const shift = payingShift()
    const summary = [
      tr('To pay: {count} · {amount}.', {count: due.length, amount: money(paidAmount(due))}),
      shift ? tr('Cash leaves your drawer at {point}.', {point: pointName(shift.pointId)}) : '',
    ]
    return `<div class="phead flex items-start gap-5 px-4 [.d1_&]:[padding:var(--ds-space-150)_0] flex-wrap">
      <div class="l min-w-0 flex-[1_1_20rem]">
        <nav class="crumbs" aria-label="${esc(t('Breadcrumb'))}"><a href="/" data-home-link>${esc(t('Home'))}</a><span class="sep">›</span><span>${esc(t('POS System Management'))}</span><span class="sep">›</span><span aria-current="page">${esc(t('Cash payment for returns'))}</span></nav>
        <div class="mt-2"><h1 class="text-page-title font-semibold leading-tight text-ink [body.density-compact_&]:text-title">${esc(t('Cash payment for returns'))}</h1></div>
        <p class="mt-0.5 text-body text-muted">${esc(summary.filter(Boolean).join(' '))}</p>
      </div>
    </div>`
  }

  function noticeMarkup(blocked) {
    if (!blocked) return ''
    const action = offline() ? '' : `<button type="button" class="lbtn out ${TOUCH}" data-action="points">${esc(t('Go to POS points'))}</button>`
    return `<aside role="note" class="flex flex-wrap items-center gap-3 rounded-md bg-[var(--warn-bg)] p-3 text-body text-[var(--warn-ink)]">
      <p class="m-0 min-w-0 flex-1" id="pos-refunds-blocked">${esc(blocked)}</p>${action}
    </aside>`
  }

  function render() {
    const blocked = blockedText()
    head.innerHTML = headMarkup()
    notice.innerHTML = noticeMarkup(blocked)
    listInstance.setRows(getDeferredRefunds().map(entry => row(entry, Boolean(blocked))))
    listInstance.activate({root: canvas, footer})
  }

  async function pay(number) {
    const entry = getDeferredRefund(number)
    const shift = payingShift()
    if (!entry || entry.paid || !shift || offline()) return
    const confirmed = await confirm({
      title: 'Pay this refund?',
      body: tr('Give {amount} in cash to {customer} for return number {number}. It leaves your drawer at {point}.', {
        amount: money(entry.amount),
        customer: t(entry.customer),
        number: entry.number,
        point: pointName(shift.pointId),
      }),
      confirmLabel: 'Pay in cash',
      cancelLabel: 'Cancel',
    })
    if (!confirmed || !mounted) return
    if (!payDeferredRefund(number, {cashier: POS_CURRENT_CASHIER, offline: offline()})) {
      render()
      toast({tone: 'bad', title: 'The refund was not paid'})
      return
    }
    render()
    const body = `${tr('Return #{number}', {number})} · ${money(entry.amount)}`
    live.textContent = body
    toast({tone: 'ok', title: 'Refund paid', body})
    ;(canvas.querySelector('[data-pos-pay-refund]:not(:disabled)') || canvas.querySelector('input, button'))?.focus()
  }

  root.addEventListener('click', event => {
    if (event.target.closest('[data-action="points"]')) navigate('pos')
  })
  const onPayRefund = event => mounted && pay(Number(event.detail.id))
  document.addEventListener('pos:pay-refund', onPayRefund)
  document.getElementById('pos-offline')?.addEventListener('change', () => mounted && render())

  function deactivate() {
    if (!mounted) return
    unsubscribeLocale?.()
    unsubscribeLocale = null
    keyAbort.abort()
    listInstance.deactivate()
    mounted = false
    root.remove()
  }

  return {
    id: 'pos-return-payments',
    get roots() {
      return mounted ? [root] : []
    },
    activate() {
      if (!root.isConnected) document.querySelector('.page-content').append(root)
      root.hidden = false
      mounted = true
      unsubscribeLocale ??= locale.subscribe(() => render())
      // A held Enter never runs on into the confirmation and pays.
      keyAbort?.abort()
      keyAbort = new AbortController()
      document.addEventListener('keydown', event => event.repeat && event.key === 'Enter' && event.preventDefault(), {capture: true, signal: keyAbort.signal})
      render()
    },
    deactivate,
    dispose() {
      deactivate()
      document.removeEventListener('pos:pay-refund', onPayRefund)
    },
  }
}
