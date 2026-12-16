// POS Sales Clearance: the accountant's side of a closed shift. Waiting
// shifts are listed oldest first with their age. The accountant sees what
// the drawer should have held against what the cashier counted, corrects a
// wrong opening or closing count with a recorded reason, and approves the
// clearance. A shift closed offline can be read but not acted on until it
// syncs. Cleared shifts are read-only.
// Card, e-wallet and credit receipts are checked per method: approving asks
// what was received for each, against what the shift took, and a note on any
// difference. Cash is checked by the count, which stays blind to the cashier.
import {POS_BRANCHES, POS_CASH_REASONS, POS_CURRENT_CASHIER, POS_POINTS} from '../../prototype/fixtures/pos.js'
import {
  escapeHtml,
  field,
  selectInput,
  setFieldError,
  textarea,
  textInput,
  icon,
} from '../../components/collab/fields.js'
import {createConfirm} from '../../components/collab/panel.js'
import {intlLocale} from '../../core/locale.js'
import {pageHead} from '../../components/page-head.js'
import {TOUCH, createDialogShell, redrawDialogIn} from './dialog-shell.js'
import {differenceText, waitingLabel} from './shift-views.js'
import {approveClearance, correctCount, getShift, getShifts, nonCashMethods, standingCount, standingDifference, standingExpected} from './shift-store.js'
import {round} from './order-math.js'

const ROOT_CLASS = 'clearance-view flex min-h-0 flex-1 flex-col gap-3'
const COUNT_LABELS = {opening: 'Opening count', closing: 'Closing count'}
const METHOD_LABELS = {card: 'Card', wallet: 'E-wallet', credit: 'Credit receipt'}
const RECEIVED_LABELS = {card: 'Card received', wallet: 'E-wallet received', credit: 'Credit receipts collected'}

export function createClearance({t, locale, formatCurrency, formatDate = value => value, toast, trapFocus, releaseFocus, listInstance}) {
  const confirm = createConfirm()
  const root = document.createElement('div')
  root.className = ROOT_CLASS
  root.innerHTML = `
    <p class="sr-only" aria-live="polite" data-clearance-live></p>
    <header data-clearance-head></header>
    <div class="canvas" id="clearance-canvas"></div>
    <div class="fnav fnav-list" id="clearance-fnav"></div>
    <div data-clearance-dialog></div>`
  const head = root.querySelector('[data-clearance-head]')
  const canvas = root.querySelector('#clearance-canvas')
  const footer = root.querySelector('#clearance-fnav')
  const dialogHost = root.querySelector('[data-clearance-dialog]')
  const live = root.querySelector('[data-clearance-live]')
  const dialogShell = createDialogShell(t)

  const state = {correcting: null, methodsFor: null, detailsFor: null}
  let unsubscribeLocale = null
  let mounted = false

  const esc = value => escapeHtml(String(value ?? ''))
  const tr = (key, values = {}) =>
    Object.entries(values).reduce((text, [name, value]) => text.replaceAll(`{${name}}`, String(value)), t(key))
  const money = value => formatCurrency(value)
  const moment = time => {
    const date = new Date(time)
    return `${formatDate(date.toLocaleDateString('en-CA'))} ${date.toLocaleTimeString(intlLocale(locale.getLocale?.()), {hour: '2-digit', minute: '2-digit'})}`
  }
  const pointOf = shift => POS_POINTS.find(point => point.id === shift.pointId)
  const pointName = shift => t(pointOf(shift).name)

  const closedShifts = () => getShifts().filter(shift => shift.closedAt)
  const waitingShifts = () => closedShifts().filter(shift => !shift.clearance).sort((first, second) => first.closedAt - second.closedAt)
  const clearedShifts = () => closedShifts().filter(shift => shift.clearance).sort((first, second) => second.clearance.time - first.clearance.time)

  function announce(message) {
    live.textContent = ''
    requestAnimationFrame(() => (live.textContent = message))
  }

  function headMarkup() {
    return pageHead({
      t,
      section: t('POS System Management'),
      title: t('POS Sales Clearance'),
      context: 'posClearance',
    })
  }

  const fact = (label, value, {note = '', tone = 'text-ink'} = {}) =>
    `<div class="min-w-0"><dt class="mb-0.5! text-small text-muted">${esc(t(label))}</dt><dd class="m-0! text-body font-semibold tabular-nums [overflow-wrap:anywhere] ${tone}">${esc(value)}${note ? `<span class="block text-small font-normal text-muted">${esc(note)}</span>` : ''}</dd></div>`

  const was = (shift, count) =>
    standingCount(shift, count) === shift[count].counted ? '' : tr('Cashier counted {amount}', {amount: money(shift[count].counted)})

  const differenceTone = difference => (difference ? 'text-[color:var(--danger)]' : 'text-[var(--st-post-ink)]')

  function notesMarkup(shift) {
    const notes = [
      ['Opening note', shift.opening.note],
      ['Closing note', shift.closing.note],
    ].filter(([, note]) => note)
    const corrections = shift.corrections.map(entry =>
      tr('{count} changed from {from} to {to} by {name} at {time}: {reason}', {
        count: t(COUNT_LABELS[entry.count]),
        from: money(entry.from),
        to: money(entry.to),
        name: entry.by,
        time: moment(entry.time),
        reason: entry.reason,
      })
    )
    const movements = shift.movements.map(entry =>
      tr(entry.type === 'in' ? 'Cash added: {amount} by {name} at {time}: {reason}' : 'Cash taken out: {amount} by {name} at {time}: {reason}', {
        amount: money(entry.amount),
        name: entry.by,
        time: moment(entry.time),
        reason: entry.reason === 'other' ? t(entry.note) : [t(POS_CASH_REASONS[entry.type].find(option => option.id === entry.reason).label), entry.note && t(entry.note)].filter(Boolean).join(' · '),
      })
    )
    const deferred = shift.deferredPaid.map(entry =>
      tr('Return {number} paid later: {amount} by {name} at {time}', {number: entry.number, amount: money(entry.amount), name: entry.by, time: moment(entry.time)})
    )
    const list = (items, label) =>
      items.length ? `<ul class="m-0 grid list-none gap-1 p-0" aria-label="${esc(t(label))}">${items.map(text => `<li>${esc(text)}</li>`).join('')}</ul>` : ''
    if (!notes.length && !corrections.length && !movements.length && !deferred.length && !shift.transferred.length) return ''
    return `<div class="grid gap-1 border-t border-line pt-2 text-small text-muted [overflow-wrap:anywhere]">
      ${notes.map(([label, note]) => `<p class="m-0"><strong class="font-semibold text-ink">${esc(t(label))}:</strong> <bdi>${esc(t(note))}</bdi></p>`).join('')}
      ${shift.transferred.length ? `<p class="m-0">${esc(tr('Orders going to the next shift: {count}', {count: shift.transferred.length}))}</p>` : ''}
      ${list(movements, 'Cash in and out')}
      ${list(deferred, 'Returns paid later')}
      ${list(corrections, 'Corrections')}
    </div>`
  }

  // What the shift took by card, e-wallet and credit receipt. A cleared shift
  // also shows what was received, any difference and its note.
  function methodsMarkup(shift) {
    const used = nonCashMethods(shift)
    if (!used.length) return ''
    const byMethod = shift.clearance?.byMethod
    const facts = used
      .map(method => {
        const entry = byMethod?.[method]
        const note = entry
          ? [tr('Received {amount}', {amount: money(entry.received)}), differenceText(entry.difference, {t, tr, money}), entry.note].filter(Boolean).join(' · ')
          : ''
        return fact(METHOD_LABELS[method], money(shift.methods[method]), {note})
      })
      .join('')
    return `<div class="border-t border-line pt-2">
      <h3 class="m-0 mb-2 text-small font-semibold text-ink">${esc(t('Other payment methods (expected)'))}</h3>
      <dl class="m-0! grid grid-cols-2 gap-3">${facts}</dl>
    </div>`
  }

  const clearedBy = shift => tr('Cleared by {name} at {time}', {name: shift.clearance.by, time: moment(shift.clearance.time)})

  function footerMarkup(shift) {
    const name = tr('{point}, shift closed {time}', {point: pointName(shift), time: moment(shift.closedAt)})
    const details = `<button type="button" class="lbtn out ${TOUCH}${shift.clearance ? '' : ' max-sm:hidden!'}" data-action="details" data-id="${shift.id}" aria-label="${esc(`${t('Details')}: ${name}`)}">${esc(t('Details'))}</button>`
    if (shift.clearance) return `<p class="m-0 text-small text-muted">${esc(clearedBy(shift))}</p><span class="ms-auto flex">${details}</span>`
    const blocked = shift.pendingSync
    const reasonId = `clearance-sync-${shift.id}`
    const attributes = blocked ? ` disabled aria-describedby="${reasonId}"` : ''
    return `${blocked ? `<p class="m-0 text-small text-muted max-sm:basis-full" id="${reasonId}">${esc(t('This shift has not synced yet. Clear it after the point is back online.'))}</p>` : ''}
      <span class="ms-auto flex flex-wrap gap-2">
        ${details}
        <button type="button" class="lbtn out ${TOUCH} max-sm:hidden!" data-action="correct" data-id="${shift.id}" aria-label="${esc(`${t('Correct a count')}: ${name}`)}"${attributes}>${icon('i-edit', 14)}${esc(t('Correct a count'))}</button>
        <button type="button" class="lbtn pri ${TOUCH}" data-action="approve" data-id="${shift.id}" aria-label="${esc(`${t('Approve clearance')}: ${name}`)}"${attributes}>${icon('i-check', 14)}${esc(t('Approve clearance'))}</button>
      </span>`
  }

  // One row of the shared list per closed shift. The row's status is waiting or
  // cleared; the card (pages/pos/clearance-card.js) lays out the prepared parts.
  function shiftRow(shift) {
    const point = pointOf(shift)
    const difference = standingDifference(shift)
    const openingDifference = round(standingCount(shift, 'opening') - shift.opening.previous)
    const cleared = Boolean(shift.clearance)
    const branch = t(POS_BRANCHES.find(entry => entry.id === point.branch).label)
    const statusLabel = cleared ? t('Cleared') : t(shift.pendingSync ? 'Provisional' : 'Awaiting clearance')
    const waiting = cleared ? '' : waitingLabel(shift.closedAt, {t, tr})
    return {
      id: String(shift.id),
      pointId: shift.pointId,
      name: pointName(shift),
      branchLabel: branch,
      cashier: shift.cashier,
      openedLabel: moment(shift.openedAt),
      closedLabel: moment(shift.closedAt),
      waitingLabel: waiting,
      expected: money(standingExpected(shift)),
      counted: money(standingCount(shift)),
      differenceLabel: differenceText(difference, {t, tr, money}),
      differenceValue: difference,
      differenceTone: differenceTone(difference),
      status: cleared ? 'cleared' : 'waiting',
      statusLabel,
      statusTone: cleared ? 'ok' : 'warn',
      sortOrder: cleared ? `1${String(9e15 - shift.clearance.time).padStart(16, '0')}` : `0${String(shift.closedAt).padStart(16, '0')}`,
      factsHtml: [
        fact('Opening count', money(standingCount(shift, 'opening')), {note: was(shift, 'opening') || (openingDifference ? differenceText(openingDifference, {t, tr, money}) : '')}),
        fact('Cash received', money(shift.cashIn)),
        fact('Cash refunded', money(shift.cashOut)),
        shift.movedIn ? fact('Cash added', money(shift.movedIn)) : '',
        shift.movedOut ? fact('Cash taken out', money(shift.movedOut)) : '',
      ].join(''),
      countedNote: was(shift, 'closing'),
      methodsHtml: methodsMarkup(shift),
      notesHtml: notesMarkup(shift),
      footerHtml: footerMarkup(shift),
      menu: [
        {command: 'details', icon: 'i-external', label: t('Details')},
        ...(!cleared && shift.pendingSync ? [{id: `clearance-sync-${shift.id}`, note: t('This shift has not synced yet. Clear it after the point is back online.')}] : []),
        ...(cleared ? [] : [['correct', 'i-edit', 'Correct a count'], ['approve', 'i-check', 'Approve clearance']]).map(([command, icon, label]) => ({
          command, icon, label: t(label), disabled: Boolean(shift.pendingSync), describedBy: shift.pendingSync ? `clearance-sync-${shift.id}` : '',
        })),
      ],
    }
  }

  function render() {
    head.innerHTML = headMarkup()
    listInstance.setRows([...waitingShifts(), ...clearedShifts()].map(shiftRow))
    listInstance.activate({root: canvas, footer})
  }

  function correctionMarkup() {
    const shift = getShift(state.correcting.id)
    const options = Object.entries(COUNT_LABELS).map(([count, label]) => [count, `${t(label)} (${money(standingCount(shift, count))})`])
    return dialogShell({
      title: esc(t('Correct a count')),
      subtitle: esc(`${pointName(shift)} · ${shift.cashier}`),
      body: `${field({id: 'clearance-count', label: 'Count to correct', control: selectInput({id: 'clearance-count', value: state.correcting.count, options})})}
        ${field({id: 'clearance-amount', label: 'Correct amount', required: true, control: textInput({id: 'clearance-amount', required: true, extra: {inputmode: 'decimal', dir: 'ltr', autocomplete: 'off'}})})}
        ${field({id: 'clearance-reason', label: 'Reason for the correction', required: true, control: textarea({id: 'clearance-reason', rows: 2})})}
        <p class="m-0 text-body text-muted">${esc(t('The cashier’s count stays on record, with your name and the time of the change.'))}</p>`,
      footer: `<span class="ms-auto flex flex-wrap gap-2"><button type="button" class="lbtn out ${TOUCH}" data-action="dialog-close">${esc(t('Cancel'))}</button><button type="button" class="lbtn pri ${TOUCH}" data-action="save-correction">${esc(t('Save correction'))}</button></span>`,
    })
  }

  // The same parts as the card, read only: nothing here corrects or approves.
  function detailsMarkup(shift) {
    const row = shiftRow(shift)
    return dialogShell({
      title: esc(row.name),
      subtitle: esc(`${t('POS Sales Clearance')} · ${row.statusLabel}`),
      body: `<p class="m-0 text-body text-muted">${esc(row.branchLabel)} · <bdi>${esc(row.cashier)}</bdi></p>
        <dl class="m-0! grid grid-cols-2 gap-3">${fact('Opened at', row.openedLabel)}${fact('Closed at', row.closedLabel)}${fact('Expected', row.expected)}${fact('Counted', row.counted, {note: row.countedNote})}${fact('Difference', row.differenceLabel, {tone: row.differenceTone})}${row.factsHtml}</dl>
        ${row.methodsHtml}${row.notesHtml}
        ${shift.clearance ? `<p class="m-0 text-small text-muted">${esc(clearedBy(shift))}</p>` : ''}`,
      footer: `<span class="ms-auto"><button type="button" class="lbtn out ${TOUCH}" data-action="dialog-close">${esc(t('Close'))}</button></span>`,
      size: 'medium',
    })
  }

  function openDetails(id) {
    const shift = getShift(id)
    if (!shift?.closedAt) return
    state.detailsFor = {id}
    dialogHost.innerHTML = detailsMarkup(shift)
    trapFocus?.(dialogHost.querySelector('.dlg'))
    dialogHost.querySelector('.dfoot [data-action="dialog-close"]').focus()
  }

  function openCorrection(id) {
    state.correcting = {id, count: 'closing'}
    dialogHost.innerHTML = correctionMarkup()
    trapFocus?.(dialogHost.querySelector('.dlg'))
    dialogHost.querySelector('#clearance-amount').focus()
  }

  // A language change redraws the open dialog in the new language, with what was typed.
  function redrawDialog() {
    if (state.detailsFor) {
      const shift = getShift(state.detailsFor.id)
      if (shift) redrawDialogIn(dialogHost, detailsMarkup(shift), trapFocus)
    } else if (state.correcting) redrawDialogIn(dialogHost, correctionMarkup(), trapFocus)
    else if (state.methodsFor) {
      redrawDialogIn(dialogHost, methodsDialogMarkup(), trapFocus)
      syncMethods()
    }
  }

  function closeDialog() {
    if (!state.correcting && !state.methodsFor && !state.detailsFor) return
    state.detailsFor = null
    state.correcting = null
    state.methodsFor = null
    dialogHost.innerHTML = ''
    releaseFocus?.()
  }

  function saveCorrection() {
    const {id} = state.correcting
    const shift = getShift(id)
    const value = selector => dialogHost.querySelector(selector).value.trim()
    const count = value('#clearance-count')
    const amount = value('#clearance-amount')
    const reason = value('#clearance-reason')
    const amountError = !/^\d+(\.\d{1,2})?$/.test(amount)
      ? 'Enter an amount, with up to two decimals.'
      : Number(amount) === standingCount(shift, count)
        ? 'This is already the recorded amount.'
        : ''
    const reasonError = reason ? '' : 'Enter the reason.'
    setFieldError(dialogHost, 'clearance-amount', amountError)
    setFieldError(dialogHost, 'clearance-reason', reasonError)
    if (amountError || reasonError) return dialogHost.querySelector(amountError ? '#clearance-amount' : '#clearance-reason').focus()
    if (!correctCount(id, {count, counted: Number(amount), reason, by: POS_CURRENT_CASHIER})) return
    closeDialog()
    render()
    toast({tone: 'ok', title: 'Count corrected', body: pointName(shift)})
    canvas.querySelector(`[data-action="approve"][data-id="${id}"]`)?.focus()
  }

  function openMethodsDialog(id) {
    state.methodsFor = {id}
    dialogHost.innerHTML = methodsDialogMarkup()
    trapFocus?.(dialogHost.querySelector('.dlg'))
    const first = dialogHost.querySelector('[id^="clearance-received-"]')
    first.focus()
    first.select()
    syncMethods()
  }

  function methodsDialogMarkup() {
    const shift = getShift(state.methodsFor.id)
    const rows = nonCashMethods(shift)
      .map(
        method => `<div class="grid gap-2 rounded-md border border-line p-3" data-method="${method}">
          <div class="flex flex-wrap items-baseline justify-between gap-2">
            <strong class="text-body font-semibold text-ink">${esc(t(METHOD_LABELS[method]))}</strong>
            <span class="text-small text-muted tabular-nums">${esc(tr('Expected {amount}', {amount: money(shift.methods[method])}))}</span>
          </div>
          ${field({id: `clearance-received-${method}`, label: RECEIVED_LABELS[method], required: true, control: textInput({id: `clearance-received-${method}`, value: String(shift.methods[method]), required: true, extra: {inputmode: 'decimal', dir: 'ltr', autocomplete: 'off'}})})}
          <p class="m-0 text-small tabular-nums" data-method-difference="${method}"></p>
          <div data-method-note="${method}" hidden>${field({id: `clearance-note-${method}`, label: 'Note on the difference', required: true, control: textarea({id: `clearance-note-${method}`, rows: 2})})}</div>
        </div>`
      )
      .join('')
    return dialogShell({
      title: esc(t('Approve this clearance?')),
      subtitle: esc(`${pointName(shift)} · ${shift.cashier}`),
      body: `<p class="m-0 text-body text-muted">${esc(
        tr('Cash: counted {counted}, expected {expected} ({difference}).', {
          counted: money(standingCount(shift)),
          expected: money(standingExpected(shift)),
          difference: differenceText(standingDifference(shift), {t, tr, money}),
        })
      )}</p>
        ${rows}
        <p class="m-0 text-body text-muted">${esc(t('Enter what the machine, the provider or the receipts show. A cleared shift cannot be changed.'))}</p>`,
      footer: `<span class="ms-auto flex flex-wrap gap-2"><button type="button" class="lbtn out ${TOUCH}" data-action="dialog-close">${esc(t('Cancel'))}</button><button type="button" class="lbtn pri ${TOUCH}" data-action="save-methods">${esc(t('Approve clearance'))}</button></span>`,
    })
  }

  const amountPattern = /^\d+(\.\d{1,2})?$/

  // Shows the difference under each field as it is typed, and asks for a
  // note only where there is one.
  function syncMethods() {
    const shift = getShift(state.methodsFor.id)
    for (const method of nonCashMethods(shift)) {
      const raw = dialogHost.querySelector(`#clearance-received-${method}`).value.trim()
      const valid = amountPattern.test(raw)
      const difference = valid ? round(Number(raw) - shift.methods[method]) : 0
      const line = dialogHost.querySelector(`[data-method-difference="${method}"]`)
      line.textContent = valid ? differenceText(difference, {t, tr, money}) : ''
      line.className = `m-0 text-small tabular-nums ${differenceTone(difference)}`
      dialogHost.querySelector(`[data-method-note="${method}"]`).hidden = !difference
    }
  }

  function saveMethods() {
    const {id} = state.methodsFor
    const shift = getShift(id)
    const received = {}
    let invalid = null
    for (const method of nonCashMethods(shift)) {
      const input = dialogHost.querySelector(`#clearance-received-${method}`)
      const noteInput = dialogHost.querySelector(`#clearance-note-${method}`)
      const raw = input.value.trim()
      const amountError = amountPattern.test(raw) ? '' : 'Enter an amount, with up to two decimals.'
      const difference = amountError ? 0 : round(Number(raw) - shift.methods[method])
      const noteError = difference && !noteInput.value.trim() ? 'Say why it differs.' : ''
      setFieldError(dialogHost, input.id, amountError)
      setFieldError(dialogHost, noteInput.id, noteError)
      if (!invalid && (amountError || noteError)) invalid = amountError ? input : noteInput
      received[method] = {received: Number(raw), note: noteInput.value}
    }
    if (invalid) return invalid.focus()
    if (!approveClearance(id, {by: POS_CURRENT_CASHIER, received})) return
    closeDialog()
    render()
    announce(tr('Shift cleared at {point}', {point: pointName(shift)}))
    toast({tone: 'ok', title: 'Shift cleared', body: pointName(shift)})
    ;(canvas.querySelector('[data-action="approve"]:not(:disabled)') || canvas.querySelector('details:has([data-list-filter]) > summary'))?.focus()
  }

  async function approve(id) {
    const shift = getShift(id)
    if (nonCashMethods(shift).length) return openMethodsDialog(id)
    const difference = standingDifference(shift)
    const confirmed = await confirm({
      title: 'Approve this clearance?',
      body: tr('{point}: counted {counted}, expected {expected} ({difference}). A cleared shift cannot be changed.', {
        point: pointName(shift),
        counted: money(standingCount(shift)),
        expected: money(standingExpected(shift)),
        difference: differenceText(difference, {t, tr, money}),
      }),
      confirmLabel: 'Approve clearance',
      cancelLabel: 'Cancel',
    })
    if (!confirmed || !approveClearance(id, {by: POS_CURRENT_CASHIER})) return
    render()
    announce(tr('Shift cleared at {point}', {point: pointName(shift)}))
    toast({tone: 'ok', title: 'Shift cleared', body: pointName(shift)})
    ;(canvas.querySelector('[data-action="approve"]:not(:disabled)') || canvas.querySelector('details:has([data-list-filter]) > summary'))?.focus()
  }

  root.addEventListener('click', event => {
    if (event.target.matches('[data-pos-dialog-scrim]')) return closeDialog()
    const control = event.target.closest('[data-action]')
    if (!control) return
    const {action, id} = control.dataset
    if (action === 'dialog-close') return closeDialog()
    if (action === 'save-correction') return saveCorrection()
    if (action === 'save-methods') return saveMethods()
    if (action === 'details') return openDetails(Number(id))
    if (action === 'correct') return openCorrection(Number(id))
    if (action === 'approve') return approve(Number(id))
  })
  document.addEventListener('pos:row-action', ({detail}) => {
    if (detail.context !== 'posClearance') return
    if (detail.command === 'details') openDetails(Number(detail.key))
    else if (detail.command === 'correct') openCorrection(Number(detail.key))
    else if (detail.command === 'approve') approve(Number(detail.key))
  })
  root.addEventListener('input', event => {
    const {id} = event.target
    if (['clearance-amount', 'clearance-reason'].includes(id) || /^clearance-(received|note)-/.test(id)) setFieldError(dialogHost, id, '')
    if (id.startsWith('clearance-received-')) syncMethods()
  })
  root.addEventListener('keydown', event => {
    if (event.key !== 'Enter') return
    if (event.target.id.startsWith('clearance-received-')) {
      event.preventDefault()
      return saveMethods()
    }
    if (event.target.id !== 'clearance-amount') return
    event.preventDefault()
    saveCorrection()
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
    id: 'pos-clearance',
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
