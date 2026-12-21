import {uiLocale} from '../../core/locale.js'
import {LIST_ROWS, INVOICE_TRANSITIONS, invoiceHeaderFromRow, statusKeyFromLabel} from '../../prototype/fixtures/invoices.js'
import {createRecordPager} from '../../components/record-pager/pager.js'
import {fadeStateIndicator, fadeInMessage, reducedMotion} from '../../core/state-fade.js'
import {createRecordStatus} from '../../components/record-status.js'
import {saveWaveEligible} from '../../core/save-wave.js'
import {recordSaveWave} from '../../core/record-save-wave.js'
import {registerLocaleRedraw} from '../../components/dialog/locale-redraw.js'

/* Edits that never fire a field input/change (rows added or removed, cells pasted or
   duplicated) call this after changing the open document; createInvoiceOperations listens
   and arms the same unsaved-changes state a typed edit does. */
const INVOICE_EDITED = 'invoice:edited'
export const notifyInvoiceEdited = () => document.dispatchEvent(new Event(INVOICE_EDITED))

export function createInvoiceOperations({t, trapFocus, state, releaseFocus, closeAllMenus, closeSearch, getLocale, encodeHtml, blocked, toast, runWork, doPrint, openSearch, STATUSES, CHAIN, reached, editable, LOCK_COPY, pop, renderPop, drawer, renderCards, renderSearch, openScreenParameters, journalEntryTable, completionWave = null}) {
const pageAbort = new AbortController()
/* the payment type the markup ships with (the kit's selected option): what Create starts from */
const templatePay = [...document.getElementById('pay').options].find(option => option.defaultSelected).value
let editSnapshot = null
const captureEditSnapshot = () => {
  const root = document.getElementById('canvas-root')
  return {
    groups: [...root.querySelectorAll('#items-body, #payment-rows, #invoice-adjustment-list, .rec-payment-extra')]
      .map(element => ({element, children: [...element.childNodes]})),
    fields: [...root.querySelectorAll('input, select, textarea')]
      .map(element => ({element, value: element.value, checked: element.checked})),
  }
}
const invoiceHasChanged = creating => {
  if (creating) return true
  if (!editSnapshot) return state.dirty
  const fieldsChanged = editSnapshot.fields.some(({element, value, checked}) =>
    element.value !== value || (typeof checked === 'boolean' && element.checked !== checked)
  )
  const groupsChanged = editSnapshot.groups.some(({element, children}) =>
    element.childNodes.length !== children.length || [...element.childNodes].some((node, index) => node !== children[index])
  )
  return fieldsChanged || groupsChanged
}

const restoreEditSnapshot = () => {
  if (editSnapshot) {
    // Reattach the original nodes so their row handlers remain intact.
    editSnapshot.groups.forEach(({element, children}) => element.replaceChildren(...children))
    editSnapshot.fields.forEach(({element, value, checked}) => {
      element.value = value
      if (typeof checked === 'boolean') element.checked = checked
    })
    document.querySelectorAll('#canvas-root [data-i18n]').forEach(element => {
      element.textContent = t(element.dataset.i18n)
    })
    document.querySelector('#items-body .items-qty')?.dispatchEvent(new Event('input', {bubbles: true}))
    document.getElementById('invoice-discount-value')?.dispatchEvent(new Event('input', {bubbles: true}))
    clearInvoiceLineValidation()
    editSnapshot = null
  }
  bindHeader(state.header)
  state.pay = state.header.pay.toLowerCase()
}

/* The invoice record's own navigator(s): the record footers' .pager, not the customer/geography
   record pagers or the list's adaptive pager (those drive themselves). Its position is the open
   invoice's place among the list rows; arrows open the neighbouring invoice
   within that range, and the total is the real number of rows. */
const openRowPosition = () => Math.max(1, LIST_ROWS.findIndex(row => String(row.no) === String(state.docNo)) + 1)
let pagerDoc = state.docNo
let pagerIndex = openRowPosition()
const recordPagers = new Map(
  [...document.querySelectorAll('.pager')]
    .filter(p => !p.closest('.list-view, .customer-list-view, .customer-record-view, .geo-list-view, .geo-record-view'))
    .map(root => [root, createRecordPager({
      root,
      getPosition: () => ({index: pagerIndex, total: LIST_ROWS.length}),
      onNavigate: value => {
        if (state.mode !== 'record') return
        const row = LIST_ROWS[value - 1]
        if (!row) return
        savedInvoiceNo = null
        state.docNo = String(row.no)
        state.docSeq = row.seq
        state.sourceInvoiceNo = String(row.no)
        state.status = statusKeyFromLabel(row.status)
        state.header = invoiceHeaderFromRow(row)
        state.pay = row.pay.toLowerCase()
        document.getElementById('st').value = state.status
        applyState()
      },
    })])
)

        const rscrim = document.getElementById('rscrim')
        const ACT_DLG = {
          Posting: 'posting',
          'Display Journal Entry': 'journal',
          'Cancel Document': 'cancel',
        }
        /* Status is changed from the record action row, never from the audit pill.
           The menu only exposes the next legitimate document states. */
        const STATUS_TRANSITIONS = INVOICE_TRANSITIONS
        const STATUS_ACTIONS = {
          open: {
            title: () => t('Open invoice {no}').replace('{no}', state.docNo),
            description: 'This makes the invoice available for normal processing again.',
            confirm: 'Open invoice',
            tone: 'default',
          },
          pending: {
            title: () => t('Mark invoice {no} as pending').replace('{no}', state.docNo),
            description: 'Pending invoices stay on hold until the issue below is resolved.',
            confirm: 'Mark as pending',
            tone: 'warning',
            reason: 'Why is this invoice pending?',
          },
          returned: {
            title: () => t('Return invoice {no}').replace('{no}', state.docNo),
            description: 'This records the return and prevents further processing of this invoice.',
            confirm: 'Return invoice',
            tone: 'danger',
            reason: 'Why is this invoice being returned?',
          },
        }
        let pendingStatusAction = null
        const setStatus = status => {
          /* only a saved record changing its own status fades; drafts and navigation do not */
          const changed = state.mode !== 'create' && state.status !== status
          document.getElementById('st').value = status
          state.status = status
          const row = state.sourceInvoiceNo && LIST_ROWS.find(row => String(row.no) === state.sourceInvoiceNo)
          if (row && state.mode !== 'create') row.status = STATUSES[status].label
          applyState()
          if (changed) {
            const pill = [...document.querySelectorAll('.pill-mount .stpill')].find(pill => pill.checkVisibility())
            fadeStateIndicator(pill, document.documentElement.dataset.motion === 'reduced')
          }
        }
        let stopRDlgRedraw = null
        const dlgDone = kind =>
          (kind === 'posting' && state.status === 'posted') || (kind === 'cancel' && state.status === 'canceled')
        const paintRDlgTitle = (dlg, kind) => {
          const done = dlgDone(kind)
          const title = dlg.querySelector('.dhd h3')
          if (kind === 'posting')
            title.textContent = t(done ? 'Posting details · invoice {no}' : 'Post invoice {no}').replace('{no}', state.docNo)
          if (kind === 'cancel')
            title.textContent = t(done ? 'Cancellation details · document {no}' : 'Cancel document {no}').replace('{no}', state.docNo)
          if (kind === 'delete') title.textContent = t('Delete invoice {no}').replace('{no}', state.docNo)
        }
        // Words of the "Change status" step, painted again when the language changes (#190).
        const paintStatusDialog = status => {
          const action = STATUS_ACTIONS[status]
          const dlg = rscrim.querySelector('.dlg[data-dlg="status"]')
          if (!action || !dlg) return
          dlg.querySelector('#sf-title').textContent = action.title()
          dlg.querySelector('#sf-description').textContent = t(action.description)
          dlg.querySelector('#sf-confirm').textContent = t(action.confirm)
          dlg.querySelector('.status-reason label').textContent = action.reason ? t(action.reason) : ''
        }
        const openRDlg = kind => {
          rscrim.querySelectorAll('.dlg').forEach(d => {
            d.hidden = d.dataset.dlg !== kind
            clearInlineError(d)
          })
          rscrim.classList.add('open')
          trapFocus(rscrim.querySelector('.dlg:not([hidden])'))
          const dlg = rscrim.querySelector('.dlg[data-dlg="' + kind + '"]')
          if (!dlg) return
          stopRDlgRedraw?.()
          stopRDlgRedraw = registerLocaleRedraw(() => {
            paintRDlgTitle(dlg, kind)
            if (kind === 'status' && pendingStatusAction) paintStatusDialog(pendingStatusAction)
          })
          if (kind === 'posting') dlg.dataset.tone = 'success'
          if (kind === 'cancel' || kind === 'delete') dlg.dataset.tone = 'danger'
          if (kind === 'journal') {
            journalEntryTable?.activate({
              root: document.getElementById('journal-entry-canvas'),
              footer: document.getElementById('journal-entry-fnav'),
            })
          }
          /* the dialog shows either the operation to perform, or the record of it —
     never a toggle that re-asks for an intent the user already declared */
          const done = dlgDone(kind)
          dlg
            .querySelectorAll('[data-state]')
            .forEach(el => (el.hidden = (el.dataset.state === 'done') !== done))
          paintRDlgTitle(dlg, kind)
          if (kind === 'delete') {
            const warn = document.getElementById('del-unsaved')
            if (warn) warn.hidden = !state.dirty
          }
          if (kind === 'cancel' && !done) {
            const t = document.getElementById('cf-dsc')
            if (t) t.value = ''
          }
          if (kind === 'posting' && !done) {
            const t = document.getElementById('pf-dsc')
            if (t) t.value = ''
          }
          ;['cf-rev', 'pf-rev'].forEach(id => {
            const t = document.getElementById(id)
            if (t) t.value = ''
          })
          validateOps()
        }
        const openStatusDialog = status => {
          if (status === 'posted') return openRDlg('posting')
          if (status === 'canceled') return openRDlg('cancel')
          const action = STATUS_ACTIONS[status]
          if (!action) return
          pendingStatusAction = status
          const dlg = rscrim.querySelector('.dlg[data-dlg="status"]')
          dlg.dataset.tone = action.tone
          paintStatusDialog(status)
          const reason = dlg.querySelector('.status-reason')
          reason.hidden = !action.reason
          const field = reason.querySelector('textarea')
          field.value = ''
          field.required = Boolean(action.reason)
          openRDlg('status')
          field.focus()
        }
        let dialogWorkAbort = null
        const cancelDialogWork = () => {
          dialogWorkAbort?.abort()
          dialogWorkAbort = null
        }
        pageAbort.signal.addEventListener('abort', cancelDialogWork, {once: true})
        const runDialogWork = async (btn, label, ms) => {
          if (dialogWorkAbort) return null
          const controller = new AbortController()
          dialogWorkAbort = controller
          const ok = await runWork(btn, label, ms, {signal: controller.signal})
          if (dialogWorkAbort === controller) dialogWorkAbort = null
          return ok
        }
        const closeRDlg = () => {
          cancelDialogWork()
          if (rscrim.classList.contains('open')) {
            stopRDlgRedraw?.()
            stopRDlgRedraw = null
            rscrim.classList.remove('open')
            releaseFocus()
          }
          const journalDlg = rscrim.querySelector('.dlg[data-dlg="journal"]')
          if (journalDlg && !journalDlg.hidden) journalEntryTable?.deactivate()
        }
        /* every destructive or reversing step needs its reason before it can run */
        const validateOps = () => {
          const pair = [
            ['cf-dsc', 'cf-save'],
            ['cf-rev', 'cf-restore'],
            ['pf-rev', 'pf-unpost'],
          ]
          pair.forEach(([src, btn]) => {
            const t = document.getElementById(src),
              b = document.getElementById(btn)
            if (t && b) b.disabled = !t.value.trim()
          })
        }
        document.addEventListener('input', e => {
          if (['cf-dsc', 'cf-rev', 'pf-rev'].includes(e.target.id)) validateOps()
        }, {signal: pageAbort.signal})
        document.addEventListener('click', e => {
          const statusAction = e.target.closest('[data-status-action]')
          if (statusAction && !statusAction.hidden && !statusAction.disabled) {
            closeAllMenus()
            closeSearch()
            openStatusDialog(statusAction.dataset.statusAction)
            return
          }
          const act = e.target.closest('[data-act]')
          if (act && !act.disabled && ACT_DLG[act.dataset.act]) {
            closeAllMenus()
            closeSearch()
            openRDlg(ACT_DLG[act.dataset.act])
            return
          }
          if (e.target.closest('.r-close') || e.target === rscrim) closeRDlg()
        }, {signal: pageAbort.signal})

        /* ================= shell services: focus, toasts, async work =================
   Everything that takes time has three visible states — working, done, failed —
   and every overlay gives the keyboard back where it found it.                */


        /* ---- failure shown inside the dialog, so nothing typed is lost ---- */
        const showInlineError = (dlg, {title, body, link}) => {
          clearInlineError(dlg)
          if (dlg?.classList.contains('dlg')) dlg.dataset.tone = 'danger'
          const box = document.createElement('div')
          box.className = 'inlineerr'
          box.setAttribute('role', 'alert')
          box.innerHTML = `<svg width="15" height="15"><use href="#i-warn"/></svg>
    <span><b>${title}</b>${body}${link ? ` <a href="#">${link}</a>` : ''}</span>`
          const body_ = dlg.querySelector('.dbody')
          body_.prepend(box)
          box.scrollIntoView({block: 'nearest'})
        }
        const clearInlineError = dlg => dlg?.querySelectorAll('.inlineerr').forEach(b => b.remove())

        /* Invoice line validation — every column with a visible header gets a real
           check here, so an invalid cell can be marked and focused, not just
           reported as an abstract count. Item and Quantity are the two columns a
           line cannot be posted without. */
        function markInvoiceLineError(field, message) {
          field.setAttribute('aria-invalid', 'true')
          field.setAttribute('aria-describedby', 'items-error-summary')
          field.dataset.invoiceError = message
        }

        function clearInvoiceLineError(field) {
          field.removeAttribute('aria-invalid')
          field.removeAttribute('aria-describedby')
          delete field.dataset.invoiceError
        }

        function currentInvoiceLineProblems() {
          return [...document.querySelectorAll('#items-body [aria-invalid="true"]')]
            .map(field => ({field, message: field.dataset.invoiceError || ''}))
        }

        function renderInvoiceLineSummary(problems) {
          const summary = document.getElementById('items-error-summary')
          if (!summary) return false
          if (!problems.length) {
            summary.hidden = true
            summary.innerHTML = ''
            return false
          }
          const appearing = summary.hidden
          summary.hidden = false
          const headline =
            getLocale() === 'ar'
              ? `${problems.length} ${t(problems.length === 1 ? 'required field needs attention' : 'required fields need attention')}`
              : `${problems.length} required ${problems.length === 1 ? 'field needs' : 'fields need'} attention`
          summary.innerHTML = `<svg width="16" height="16" aria-hidden="true"><use href="#i-warn"/></svg><span><b>${encodeHtml(headline)}</b><ul>${problems.map(p => `<li>${encodeHtml(p.message)}</li>`).join('')}</ul></span>`
          if (appearing) fadeInMessage(summary, reducedMotion())
          return true
        }

        function validateInvoiceLines() {
          const rows = [...document.querySelectorAll('#items-body tr[data-item-row]')]
          const problems = []
          rows.forEach((row, index) => {
            const itemField = row.querySelector('[data-i18n-aria-label="Item"]')
            const qtyField = row.querySelector('[data-i18n-aria-label="Quantity"]')
            const rowInvalid = []
            if (itemField && !itemField.value.trim())
              rowInvalid.push([itemField, t('Item is required.', 'Item is required.')])
            if (qtyField && (!qtyField.value || Number(qtyField.value) <= 0))
              rowInvalid.push([qtyField, t('Quantity is required.', 'Quantity is required.')])
            rowInvalid.forEach(([field, message]) => {
              const lineLabel = getLocale() === 'ar' ? `السطر ${index + 1}` : `Line ${index + 1}`
              const lineMessage = `${lineLabel}: ${message}`
              markInvoiceLineError(field, lineMessage)
              problems.push({field, message: lineMessage})
            })
          })
          return problems
        }

        function clearInvoiceLineValidation() {
          document
            .querySelectorAll('#items-body [aria-invalid="true"]')
            .forEach(clearInvoiceLineError)
          const summary = document.getElementById('items-error-summary')
          if (summary) {
            summary.hidden = true
            summary.innerHTML = ''
          }
          syncInvoiceStatus()
        }

        /* Record status (#211): line errors, unsaved changes, and Saved only after a
           confirmed save of the invoice that is open now. */
        let savedInvoiceNo = null
        const invoiceStatus = createRecordStatus('data-invoice-action')
        function syncInvoiceStatus() {
          const editing = state.mode === 'edit' || state.mode === 'create'
          invoiceStatus.sync(document.querySelector('.design.active .badge-mount')?.parentElement, {
            errorCount: editing ? document.querySelectorAll('#items-body [aria-invalid="true"]').length : 0,
            editing,
            dirty: state.dirty,
            saved: savedInvoiceNo !== null && savedInvoiceNo === state.docNo,
          })
        }
        document.addEventListener('click', event => {
          if (!event.target.closest('[data-invoice-action="first-error"]')) return
          const first = document.querySelector('#items-body [aria-invalid="true"]')
          first?.scrollIntoView({block: 'center'})
          first?.focus()
        }, {signal: pageAbort.signal})

        function showInvoiceLineErrors(problems) {
          renderInvoiceLineSummary(problems)
          syncInvoiceStatus()
          const first = problems[0].field
          first.scrollIntoView({block: 'center'})
          first.focus()
        }

        /* clear a cell's invalid state as soon as it has a value, instead of making
           the user save again just to see the marker go away */
        document.addEventListener('input', event => {
          const field = event.target.closest('#items-body [aria-invalid="true"]')
          if (!field) return
          const hasValue =
            field.tagName === 'INPUT' && field.type === 'number'
              ? Number(field.value) > 0
              : Boolean(field.value.trim())
          if (!hasValue) return
          clearInvoiceLineError(field)
          renderInvoiceLineSummary(currentInvoiceLineProblems())
          syncInvoiceStatus()
        }, {signal: pageAbort.signal})

        /* ================= the three operations that take time ================= */
        let nextInvoiceNo = Math.max(...LIST_ROWS.map(row => Number(row.no))) + 1
        const saveHeader = row => {
          const fields = document.querySelectorAll('.design.active [data-invoice-field]')
          const header = Object.fromEntries([...fields].map(field => [field.dataset.invoiceField,
            field.type === 'date' ? field.value.split('-').reverse().join('/') : field.value]))
          header.custNo = (header.custNo || '').split(' - ')[0]
          header.pay = state.pay === 'cash' ? 'Cash' : 'Credit'
          if (header.currency) header.currency = header.currency.split(' - ')[0]
          Object.assign(row, header)
          state.header = invoiceHeaderFromRow(row)
        }

        /* Save — the moment a draft becomes a record with a number */
        let saving = false
        const doSave = async (btn, after) => {
          if (saving || blocked('Save')) return
          const creating = state.mode === 'create'
          const lineProblems = document.getElementById('items-body') ? validateInvoiceLines() : []
          if (lineProblems.length) {
            showInvoiceLineErrors(lineProblems)
            toast({
              tone: 'bad',
              title: 'Could not save the invoice',
              body: uiLocale.t("{v0} line {v1} attention before saving.").replace('{v0}', () => uiLocale.t(String(lineProblems.length))).replace('{v1}', () => uiLocale.t(String(lineProblems.length === 1 ? 'field needs' : 'fields need'))),
            })
            return
          }
          clearInvoiceLineValidation()
          const changed = invoiceHasChanged(creating)
          saving = true
          let ok = null
          try {
            ok = await runWork(btn, creating ? 'Saving…' : 'Saving…', 900, {signal: pageAbort.signal})
          } finally {
            saving = false
          }
          if (ok === null) return
          if (!ok) {
            toast({
              tone: 'bad',
              title: 'Could not save the invoice',
              body: 'The warehouse rejected the quantity on line 1. Fix it and try again.',
            })
            return
          }
          const no = Math.max(nextInvoiceNo, ...LIST_ROWS.map(row => Number(row.no) + 1))
          if (creating) {
            nextInvoiceNo = no + 1
            const row = {no: String(no), seq: String(no), status: 'Open',
              subtype: '', poRef: '', createdBy: '', modifiedAt: '',
              total: document.getElementById('invoice-summary-net').textContent.trim().split(/\s+/)[0],
              taxAmount: '0.00', discount: '0.00'}
            saveHeader(row)
            LIST_ROWS.unshift(row)
            state.docNo = row.no
            state.docSeq = row.seq
            state.sourceInvoiceNo = row.no
            setStatus('open')
            modeSel.value = 'record'
            applyMode('record')
            savedInvoiceNo = state.docNo
          } else {
            const row = LIST_ROWS.find(row => String(row.no) === String(state.sourceInvoiceNo))
            if (row) saveHeader(row)
            state.dirty = false
            document.getElementById('dirty').checked = false
            if (state.mode === 'edit') {
              modeSel.value = 'record'
              applyMode('record')
            } else applyState()
            savedInvoiceNo = state.docNo
          }
          syncInvoiceStatus()
          toast({
            tone: 'ok',
            title: creating ? t('Saved as invoice {no}').replace('{no}', no) : t('Changes saved'),
            body: creating ? 'It now has a number and a place in the list.' : '',
            action: null,
          })
          editSnapshot = null
          after && after()
          if (saveWaveEligible({saved: true, changed})) {
            const body = document.getElementById('canvas-root')?.closest('.canvas')
            if (body) completionWave?.play({}, body, () => recordSaveWave(body))
          }
        }

        /* Posting — the one that can genuinely fail, and says how */
        const doPost = async btn => {
          const dlg = rscrim.querySelector('.dlg[data-dlg=posting]')
          const ok = await runDialogWork(btn, 'Posting…', 1100)
          if (ok === null) return
          if (!ok) {
            showInlineError(dlg, {
              title: 'The journal entry did not balance',
              body: 'Debit 29,780.00 against credit 20,000.00. Nothing was posted and the invoice is unchanged.',
              link: 'Display Journal Entry ( Sales Invoice - Unbalanced )',
            })
            return
          }
          closeRDlg()
          setStatus('posted')
          toast({
            tone: 'ok',
            title: uiLocale.t("Invoice {v0} posted").replace('{v0}', () => uiLocale.t(String(state.docNo))),
            body: 'Journal entry 4521 was created.',
            action: 'Display Journal Entry',
            onAction: () => openRDlg('journal'),
          })
        }

        /* Cancel — destructive, so the confirmation carries the reason */
        const doCancel = async btn => {
          const dlg = rscrim.querySelector('.dlg[data-dlg=cancel]')
          const ok = await runDialogWork(btn, 'Canceling…')
          if (ok === null) return
          if (!ok) {
            showInlineError(dlg, {
              title: 'Could not cancel the document',
              body: 'A receipt voucher is already linked to this invoice. Cancel the voucher first.',
            })
            return
          }
          closeRDlg()
          setStatus('canceled')
          toast({
            tone: 'ok',
            title: uiLocale.t("Document {v0} canceled").replace('{v0}', () => uiLocale.t(String(state.docNo))),
            body: 'Your reason is kept in the Cancellation Data card.',
            action: 'See the record',
            onAction: () => openRDlg('cancel'),
          })
        }

        const doStatusChange = async btn => {
          const status = pendingStatusAction
          const action = STATUS_ACTIONS[status]
          const dlg = rscrim.querySelector('.dlg[data-dlg=status]')
          const reason = dlg.querySelector('#sf-reason')
          if (action.reason && !reason.value.trim()) {
            reason.focus()
            showInlineError(dlg, {
              title: 'A reason is required',
              body: 'Add a short explanation before changing this invoice status.',
            })
            return
          }
          const ok = await runDialogWork(btn, `${t(action.confirm)}…`)
          if (ok === null) return
          if (!ok) {
            showInlineError(dlg, {
              title: uiLocale.t("Could not {v0}").replace('{v0}', () => uiLocale.t(String(action.confirm.toLowerCase()))),
              body: 'The invoice status was not changed. Please try again.',
            })
            return
          }
          closeRDlg()
          setStatus(status)
          toast({
            tone: status === 'returned' ? 'warn' : 'ok',
            title: uiLocale.t("Invoice {v0} is now {v1}").replace('{v0}', () => uiLocale.t(String(state.docNo))).replace('{v1}', () => uiLocale.t(String(STATUSES[status].label.toLowerCase()))),
            body: action.reason
              ? 'Your reason was saved with the status change.'
              : status === 'returned'
                ? 'Returned invoices wait on your changes before they can be posted.'
                : '',
          })
        }

        /* Print — and the count the product already stores */
        /* wire the primary buttons of each dialog */
        document.addEventListener('click', e => {
          const b = e.target.closest('button')
          if (!b || b.disabled) return
          const label = b.textContent.trim()
          if (b.classList.contains('okfill') && label.startsWith('Post')) {
            doPost(b)
            return
          }
          if (b.id === 'cf-save') {
            doCancel(b)
            return
          }
          if (b.id === 'sf-confirm') {
            doStatusChange(b)
            return
          }
          if (b.id === 'del-go') {
            doDelete(b)
            return
          }
          if (b.closest('.dfoot') && label === 'Apply') {
            doPrint(b)
            return
          }
          if (b.dataset.act === 'Save') {
            doSave(b)
            return
          }
          if (b.dataset.save === 'new') {
            doSave(b, () => {
              modeSel.value = 'create'
              applyMode('create')
            })
            return
          }
        }, {signal: pageAbort.signal})

        /* ---- nothing on this shell is a dead click ---- */
        const startCreate = why => {
          const go = () => {
            modeSel.value = 'create'
            applyMode('create')
            toast({
              tone: 'ok',
              title: why || 'New invoice started',
              body: 'It takes its number when you save it.',
            })
          }
          if (atRisk()) askGuard(go, why ? 'copy from another invoice' : 'start another invoice')
          else go()
        }
        const NOT_BUILT = {
          Reports: 'Reports open the reporting screen in the real product.',
          'Lock Screen': 'Locking the screen is part of the session, not this prototype.',
          Clear: 'Clearing empties the form without leaving the record.',
        }
        /* shared so the command row and the search palette trigger the same behaviour */
        const runAction = act => {
          if (act === 'New') {
            startCreate()
            return
          }
          if (act === 'Add From') {
            startCreate('Copied from another invoice')
            return
          }
          if (act === 'New in new tab') {
            closeAllMenus()
            window.open(location.href, '_blank')
            toast({
              tone: 'ok',
              title: 'Opened in a new tab',
              body: 'This invoice stays exactly as it was here.',
            })
            return
          }
          if (act === 'Search') {
            closeAllMenus()
            openSearch()
            return
          }
          if (act === 'Receipt Voucher' || act === 'Sales Return') {
            closeAllMenus()
            toast({
              tone: 'info',
              title: t('Prototype only: {action}').replace('{action}', t(act)),
              body: t('This prototype does not create a related document.'),
            })
            return
          }
          if (act === 'Screen Parameters') {
            closeAllMenus()
            openScreenParameters?.()
            return
          }
          if (NOT_BUILT[act]) {
            closeAllMenus()
            toast({tone: 'info', title: uiLocale.t("{v0} is out of scope here").replace('{v0}', () => uiLocale.t(String(act))), body: NOT_BUILT[act]})
            return
          }
          if (act === 'Modify') {
            modeSel.value = 'edit'
            applyMode('edit')
            toast({
              tone: 'ok',
              title: 'You can edit this invoice now',
              body: 'Change something in the form, then Save. Undo leaves it as it was.',
            })
            return
          }
          if (act === 'Delete') {
            openRDlg('delete')
            return
          }
          if (act === 'Undo' && state.mode === 'edit') {
            restoreEditSnapshot()
            state.dirty = false
            document.getElementById('dirty').checked = false
            modeSel.value = 'record'
            applyMode('record')
            toast({
              tone: 'ok',
              title: 'Changes discarded',
              body: 'The invoice is back to its saved version.',
            })
          }
          if (act === 'Undo' && state.mode === 'create') {
            state.dirty = false
            document.getElementById('dirty').checked = false
            modeSel.value = 'record'
            applyMode('record')
            toast({
              tone: 'ok',
              title: 'New invoice discarded',
              body: 'Nothing was saved, so nothing was kept.',
            })
          }
        }
        document.addEventListener('click', e => {
          const b = e.target.closest('[data-act]')
          if (!b || b.disabled) return
          runAction(b.dataset.act)
        }, {signal: pageAbort.signal})

        /* ---- deleting asks first, and says what cannot be undone ---- */
        const doDelete = async btn => {
          if (blocked('Delete')) return
          const dlg = rscrim.querySelector('.dlg[data-dlg=delete]')
          const ok = await runDialogWork(btn, 'Deleting…')
          if (ok === null) return
          if (!ok) {
            showInlineError(dlg, {
              title: 'Could not delete the invoice',
              body: 'A stock movement is already linked to it. Cancel the movement first.',
            })
            return
          }
          closeRDlg()
          const index = LIST_ROWS.findIndex(row => String(row.no) === String(state.sourceInvoiceNo))
          if (index < 0) return
          LIST_ROWS.splice(index, 1)
          const hadEdits = state.dirty
          state.dirty = false
          document.getElementById('dirty').checked = false
          modeSel.value = 'record'
          applyMode('record')
          toast({
            tone: 'ok',
            title: uiLocale.t("Invoice {v0} deleted").replace('{v0}', () => uiLocale.t(String(state.docNo))),
            body: hadEdits
              ? 'It no longer appears in the list, and the unsaved changes went with it.'
              : 'It no longer appears in the list.',
          })
          document.querySelector('.design.active .record-back')?.click()
        }


        /* The header fields the list row carries (A-13). They are bound when the open
           document changes, not on every applyState, so edits in progress survive a
           status or dirty change. A new invoice gets the template's own defaults. */
        const headerDefaults = new Map()
        let boundHeader
        const isoDate = text => text.split('/').reverse().join('-')
        const headerText = (key, header) =>
          key === 'custNo' ? `${header.custNo} - ${header.custName}` : header[key]
        const bindHeader = header => {
          const fields = [...document.querySelectorAll('[data-invoice-field]:not([data-invoice-field="pay"])')]
          if (!fields.length) return false
          fields.forEach(el => {
            const key = el.dataset.invoiceField
            const isSelect = el.tagName === 'SELECT'
            if (!headerDefaults.has(el)) headerDefaults.set(el, isSelect ? el.innerHTML : el.value)
            if (!header) {
              if (isSelect) el.innerHTML = headerDefaults.get(el)
              else el.value = headerDefaults.get(el)
            } else if (isSelect) el.replaceChildren(new Option(headerText(key, header), headerText(key, header), true, true))
            else el.value = el.type === 'date' ? isoDate(header[key]) : header[key]
          })
          return true
        }

        const applyState = () => {
          const creating = state.mode === 'create'
          const st = state.status,
            info = STATUSES[st]

          const wantedHeader = creating ? null : state.header
          if (wantedHeader !== boundHeader && bindHeader(wantedHeader)) boundHeader = wantedHeader
          /* payment type: the row sets it on open; the Prototype Controls payment select and
             the header select both change the same state afterwards */
          document.querySelectorAll('[data-invoice-field="pay"]').forEach(el => (el.value = state.pay))
          const payControl = document.getElementById('pay')
          if (payControl) payControl.value = state.pay

          // Only the selected row's identity/status is record-specific here.
          document.querySelectorAll('[data-invoice-number], [data-invoice-sequence]').forEach(el => {
            const value = creating ? '' : el.hasAttribute('data-invoice-number') ? state.docNo : state.docSeq
            if (el.tagName === 'INPUT') el.value = value
            else el.textContent = value
          })

          /* identity — a new invoice has no number to show. Skip anything inside the
     email view or list view: they reuse .phead/.tline/.crumbs for a consistent
     look but their breadcrumb and title are their own, not the invoice's. */
          document.querySelectorAll('.d1 .tline h1, .d2 .idty h1').forEach(h => {
            if (
              h.closest(
                '.email-view, .list-view, .customer-list-view, .customer-record-view, .geo-list-view, .geo-record-view, .profile-view, .organization-view, .notifications-list-view'
              )
            )
              return
            h.textContent = creating ? t('New sales invoice') : t('Sales Invoice {no}').replace('{no}', state.docNo)
          })
          document
            .querySelectorAll('.d3 .otitle h1')
            .forEach(
              h =>
                (h.textContent = creating
                  ? t('New sales invoice')
                  : t('Sales Invoice {no} · {seq}').replace('{no}', state.docNo).replace('{seq}', state.docSeq))
            )
          document
            .querySelectorAll('.d2 .idty .cr')
            .forEach(
              c =>
                (c.textContent = creating
                  ? 'Home › Sales Invoice › New'
                  : 'Home › Sales Invoice › All')
            )
          document.querySelectorAll('.crumbs [aria-current=page]').forEach(c => {
            if (
              c.closest(
                '.d2, .email-view, .list-view, .customer-list-view, .customer-record-view, .geo-list-view, .geo-record-view, .profile-view, .organization-view, .foryou-view, .placeholder-view, .notifications-list-view, .pos-view, .kitchen-view, .delivery-orders-view, .pos-return-view, .pos-invoice-view, .reservations-view, .clearance-view, .return-payments-view, .cash-receipts-view, .cash-payments-view, .waiter-display-view, .customer-display-view, .pos-settings-view, .collab-view'
              )
            )
              return
            c.textContent = creating ? t('New') : t('All')
          })

          /* status chip — a draft is not the same thing as a saved invoice with no flags */
          document.querySelectorAll('.stpill').forEach(p => {
            p.dataset.s = creating ? 'draft' : st
            p.querySelector('.nm').textContent = creating ? t('Draft — not saved yet') : t('Invoice status: ' + info.short, info.short)
            const n = CHAIN.filter(c => reached(c.id)).length
            p.querySelector('.segs').innerHTML = creating
              ? ''
              : CHAIN.map(
                  c =>
                    `<i class="seg block h-1 w-2 rounded-sm bg-current ${reached(c.id) ? 'on opacity-100' : 'opacity-[.28]'}"></i>`
                ).join('')
            p.querySelector('.cnt').textContent = creating ? '' : t('{n} of {total}').replace('{n}', n).replace('{total}', CHAIN.length)
          })

          /* payment status is independent of the document lifecycle above --
             a posted invoice can still be unpaid, so it renders as its own
             badge next to the lifecycle pill instead of folding into it. */
          const PAYMENT_STATUS_BADGE = {
            unpaid: {cls: 'danger', label: 'Unpaid'},
            partial: {cls: 'warn', label: 'Partially paid'},
            paid: {cls: 'ok', label: 'Paid'},
          }
          document.querySelectorAll('.badge-mount').forEach(m => {
            const info = PAYMENT_STATUS_BADGE[state.paymentStatus]
            m.innerHTML =
              !creating && info ? `<span class="badge ${info.cls}">${t(info.label)}</span>` : ''
          })
          syncInvoiceStatus()

          /* the record navigator shows where the open invoice sits among the list rows. A draft
     has no position in the list, so the box is blank — and using it asks about the
     unsaved work first. */
          if (state.docNo !== pagerDoc) {
            pagerDoc = state.docNo
            pagerIndex = openRowPosition()
          }
          recordPagers.forEach((pager, p) => {
            p.hidden = false
            const inp = p.querySelector('.pg-i')
            inp.max = String(LIST_ROWS.length)
            p.querySelector('.tot').textContent = `${t('of', 'of')} ${LIST_ROWS.length}`
            pager.sync()
            inp.readOnly = creating
            inp.value = creating ? '' : String(pagerIndex)
            inp.placeholder = creating ? '—' : ''
            inp.title = creating ? 'This invoice has no number until you save it' : ''
            /* keep every arrow clickable in create mode so the guard can catch it */
            p.querySelectorAll('button').forEach(b => {
              if (creating) b.disabled = false
            })
          })
          document.querySelectorAll('.backlist').forEach(b => (b.hidden = true))
          document.querySelectorAll('.pos').forEach(el => {
            if (
              el.closest(
                '.list-view, .customer-list-view, .customer-record-view, .geo-list-view, .geo-record-view'
              )
            )
              return
            el.toggleAttribute('data-unsaved', creating)
            el.textContent = creating
              ? t(
                  'Not saved yet — this invoice takes its number and its place in the list when you save'
                )
              : `${t('Record', 'Record')} ${pagerIndex} ${t('of', 'of')} ${LIST_ROWS.length}`
          })

          /* The invoice record and list canvases hold real fields, and editing them arms the
     unsaved-changes state through the document input/change listener (markEdited) and
     notifyInvoiceEdited, further down. This click-anywhere stand-in is only for the
     placeholder canvases that have no [data-field]; it must not touch the real record, the
     list, or the separately managed Customer/Geography/Profile/Notifications views. */
          document.querySelectorAll('.canvas').forEach(c => {
            if (
              c.closest(
                '.list-view, .customer-list-view, .customer-record-view, .geo-list-view, .geo-record-view, .profile-view, .organization-view, .collab-view, .notifications-list-view, .pos-view, .kitchen-view, .delivery-orders-view, .pos-return-view, .pos-invoice-view, .reservations-view, .clearance-view, .return-payments-view, .cash-receipts-view, .cash-payments-view, .waiter-display-view'
              )
            )
              return
            if (c.querySelector('[data-field]')) return
            const live = state.mode === 'edit' || state.mode === 'create'
            c.style.cursor = live ? 'text' : ''
            if (!c.dataset.wired) {
              c.dataset.wired = '1'
              c.addEventListener('click', () => {
                if (state.mode !== 'edit' && state.mode !== 'create') return
                if (state.dirty && state.missing === 0) return
                state.dirty = true
                document.getElementById('dirty').checked = true
                /* standing in for a field edit also stands in for filling the required ones */
                if (state.mode === 'create') state.missing = 0
                applyState()
                toast({tone: 'ok', title: 'Field changed', body: 'Save and Undo are live now.'})
              }, {signal: pageAbort.signal})
            }
            const base = c.dataset.base || (c.dataset.base = c.textContent.trim())
            c.textContent = live ? base + ' — click here to stand in for editing a field' : base
          })
          /* Record Concept A's real fields: read-only outside an editable status,
     same rule the rest of the record's chrome already follows via editable(state) */
          document.querySelectorAll('.canvas [data-field]').forEach(el => {
            el.disabled = !editable(state)
          })
          document.querySelectorAll('.canvas [data-field-action]').forEach(el => {
            el.disabled = !editable(state)
          })

          /* which record actions belong on screen right now */
          const editing = state.mode === 'edit'
          const showSave = creating || editing
          document.querySelectorAll('[data-act="Modify"]').forEach(b => (b.hidden = showSave))
          /* exactly one primary at a time: Modify while reading, Save while writing.
     Delete is destructive, so it never carries the primary colour. */
          document.querySelectorAll('[data-act="Delete"]').forEach(b => (b.hidden = creating))
          document
            .querySelectorAll('.savewrap, [data-act="Undo"], .reqchip')
            .forEach(el => (el.hidden = !showSave))
          document
            .querySelectorAll('.d3 .fbar [data-act="Save"], .d3 .fbar [data-act="Undo"]')
            .forEach(b => (b.hidden = false))

          /* save split button and the count of what is still missing */
          document.querySelectorAll('.savewrap .car').forEach(c => {
            c.hidden = !creating
            c.disabled = !!blocked('Save')
          })
          document.querySelectorAll('.reqchip').forEach(ch => {
            ch.hidden = !creating
            ch.classList.toggle('ok', state.missing === 0)
            ch.textContent = state.missing
              ? `${state.missing} required ${state.missing === 1 ? 'field' : 'fields'} still empty`
              : 'All required fields filled'
          })
          /* every labelled action */
          document.querySelectorAll('[data-act]').forEach(b => {
            const why = blocked(b.dataset.act)
            b.disabled = !!why
            b.title = why || ''
          })
          /* The audit pill reports history; status movement lives with the record
             commands. Keep unavailable transitions out of the menu entirely. */
          const statusTransitions = STATUS_TRANSITIONS[st] || []
          document.querySelectorAll('.statuswrap').forEach(wrap => {
            wrap.hidden = creating
            const trigger = wrap.querySelector('[data-act="Change status"]')
            trigger.disabled = creating || statusTransitions.length === 0
            trigger.title = creating
              ? 'Save the invoice before changing its status'
              : statusTransitions.length
                ? ''
                : 'This invoice is in a final status'
            wrap.querySelectorAll('[data-status-action]').forEach(item => {
              item.hidden = !statusTransitions.includes(item.dataset.statusAction)
            })
          })
          /* design 4 mini chain */
          document.querySelectorAll('.cp-mini-mount').forEach(m => {
            m.innerHTML = CHAIN.map(c => {
              const on = reached(c.id),
                cur = !creating && c.id === st
              return `<div class="cp-mini ${on ? (cur ? 'cur' : 'done') : 'off'} flex [gap:var(--ds-space-100)] [padding-bottom:var(--ds-space-150)] relative [&:last-child]:[padding-bottom:0]"><span class="cp-dot [width:16px] [height:16px] rounded-full [flex:none] [border:2px_solid_var(--line)] bg-surface [z-index:1] flex items-center justify-center [color:var(--inverse)] [background:var(--accent)] [border-color:var(--accent)]">${on && !cur ? '<svg width="9" height="9"><use href="#i-check"/></svg>' : ''}</span>
        <div><div class="n [.d4_.cp-mini_&]:text-xs [.d4_.cp-mini_&]:font-semibold [.d4_.cp-mini.off_&]:text-muted [.d4_.cp-mini.off_&]:font-normal">${c.name}</div><div class="d [.dcard_&]:text-xs [.dcard_&]:text-muted [.dcard_&]:[line-height:1.35] [.d4_.cp-mini_&]:text-xs [.d4_.cp-mini_&]:text-muted">${on ? c.when || '—' : creating ? 'Not yet' : 'Not recorded'}</div></div></div>`
            }).join('')
          })
          /* a locked record should say why, not just look grey — every status has its
     own copy, whether it's genuinely locked (posted/canceled/inactive) or just
     not yet switched into Edit mode (open/pending/returned) */
          document.querySelectorAll('.lockbanner').forEach(b => {
            const locked = !(creating || (editing && editable(state)))
            b.hidden = !locked
            if (locked) b.querySelector('span').textContent = t(LOCK_COPY[st])
          })

          /* design 4 panel: name the section honestly on a draft */
          document.querySelectorAll('.d4 .cp-sec h4').forEach(h => {
            if (!h.dataset.full) h.dataset.full = h.textContent
            if (h.dataset.full === 'Status')
              h.textContent = creating ? 'Status — nothing recorded yet' : 'Status'
          })

          /* design 3 footer bar + key facts — a draft has nothing in them yet */
          document
            .querySelectorAll('.d3 .fbar')
            .forEach(f => f.classList.toggle('show', state.dirty || creating))
          document.querySelectorAll('.d3 .facts .f b').forEach((b, i) => {
            if (!b.dataset.full) b.dataset.full = b.textContent
            b.textContent = creating ? '—' : b.dataset.full
            b.style.color = creating ? 'var(--faint)' : ''
          })
          document.querySelectorAll('.pay-fact').forEach(f => {
            f.dataset.full = state.pay === 'credit' ? 'Credit (آجل)' : 'Cash (نقد)'
            f.textContent = creating ? '—' : f.dataset.full
          })
          /* design 2 split button primary follows what is available */
          document.querySelectorAll('.d2 .genbtn .main').forEach(b => {
            const rvOk = !blocked('Receipt Voucher')
            b.dataset.act = rvOk ? 'Receipt Voucher' : 'Sales Return'
            b.lastChild.textContent = ' ' + b.dataset.act
            const why = blocked(b.dataset.act)
            b.disabled = !!why
            b.title = why || ''
          })
          if (pop.classList.contains('open')) renderPop()
          if (drawer.classList.contains('open')) renderCards()
          if (document.querySelector('.spanel.open')) renderSearch()
        }

        /* ========== unsaved-work guard ========== */
        const gscrim = document.getElementById('gscrim')
        let guardAfter = null
        const atRisk = () => state.mode === 'create' || (state.mode === 'edit' && state.dirty)
        const askGuard = (whatNext, label) => {
          guardAfter = whatNext
          setTimeout(() => trapFocus(gscrim.querySelector('.dlg')), 0)
          document.getElementById('g-msg').textContent =
            state.mode === 'create'
              ? 'This invoice has never been saved. It gets its number only when you save it.'
              : 'This invoice has changes that were never saved.'
          document.getElementById('g-what').textContent = label
            ? `You were about to: ${label}.`
            : ''
          gscrim.classList.add('open')
        }
        const runGuarded = fn => {
          if (atRisk()) askGuard(fn, null)
          else fn()
        }
        document.getElementById('g-stay').onclick = () => {
          gscrim.classList.remove('open')
          guardAfter = null
          releaseFocus()
        }
        document.getElementById('g-newtab').onclick = () => {
          window.open(location.href, '_blank')
          gscrim.classList.remove('open')
          guardAfter = null
          releaseFocus()
          toast({
            tone: 'ok',
            title: 'Opened in a new tab',
            body: 'This invoice stays exactly as it was here.',
          })
        }
        document.getElementById('g-discard').onclick = () => {
          gscrim.classList.remove('open')
          releaseFocus()
          if (state.mode === 'edit') restoreEditSnapshot()
          const f = guardAfter
          guardAfter = null
          if (f) f()
          else if (state.mode === 'create') {
            modeSel.value = 'record'
            applyMode('record')
          } else {
            state.dirty = false
            document.getElementById('dirty').checked = false
            applyState()
          }
          toast({
            tone: 'ok',
            title: 'Left without saving',
            body: 'Nothing was written, so the invoice list is unchanged.',
          })
        }
        document.getElementById('g-save').onclick = e => {
          gscrim.classList.remove('open')
          releaseFocus()
          const f = guardAfter
          guardAfter = null
          /* the button promises a save, so go through the real Save path —
             doSave assigns the number, validates the lines and only runs
             `after` (the pending leave) once the write has happened */
          const recordSave = document.querySelector('.content .lbtn[data-act="Save"]')
          doSave(recordSave || e.currentTarget, () => {
            modeSel.value = 'record'
            applyMode('record')
            f && f()
          })
        }
        gscrim.addEventListener('click', e => {
          if (e.target === gscrim) document.getElementById('g-stay').click()
        }, {signal: pageAbort.signal})
        /* On a phone Leave without saving and Open in new tab sit in the "…" menu;
           its items hand the click to the real button so each action has one handler. */
        document.addEventListener('click', e => {
          const proxy = e.target.closest('[data-guard-proxy^="g-"]')
          if (!proxy) return
          proxy.closest('.guard-more')?.removeAttribute('open')
          document.getElementById(proxy.dataset.guardProxy).click()
        }, {signal: pageAbort.signal})

        /* anything that would walk away from unsaved work asks first */
        document.addEventListener(
          'click',
          e => {
            const nav = e.target.closest('.pager button, .backlist')
            if (nav && atRisk()) {
              e.preventDefault()
              e.stopPropagation()
              askGuard(
                null,
                nav.classList.contains('backlist')
                  ? 'go back to the invoice list'
                  : 'move to another record'
              )
              return
            }
            const nw = e.target.closest('[data-act="New"]')
            if (nw && !nw.disabled && atRisk()) {
              e.preventDefault()
              e.stopPropagation()
              askGuard(null, 'start another invoice')
            }
          },
          {capture: true, signal: pageAbort.signal}
        )

        const modeSel = document.getElementById('mode')
        const applyMode = m => {
          if (m === 'edit' && state.mode !== 'edit') editSnapshot = captureEditSnapshot()
          state.mode = m
          if (m === 'create') {
            state.sourceInvoiceNo = null
            /* a new invoice starts from the template's payment type, not the previously opened row's */
            state.pay = templatePay
          }
          /* every header field in this template already carries a value, so there is
             no real "still empty" header state to simulate — Save's real gate is the
             line-item validation that runs when Save is actually clicked. */
          state.missing = 0
          /* only an editable document can be in edit mode */
          if (m === 'edit' && !editable(state)) {
            setStatus('open')
          }
          if (m === 'record') state.dirty = false
          savedInvoiceNo = null
          document.getElementById('dirty').checked = state.dirty
          document.getElementById('st').disabled = m === 'create'
          applyState()
        }
        modeSel.addEventListener('change', e => {
          const next = e.target.value
          /* leaving a draft or an edit with unsaved work is the same risk, whatever route you take */
          if (state.mode !== next && atRisk()) {
            e.target.value = state.mode
            askGuard(
              () => {
                modeSel.value = next
                applyMode(next)
              },
              next === 'create' ? 'start a new invoice' : 'leave this invoice'
            )
            return
          }
          applyMode(next)
        }, {signal: pageAbort.signal})
        document.getElementById('st').addEventListener('change', e => {
          setStatus(e.target.value)
        }, {signal: pageAbort.signal})
        document.getElementById('pay').addEventListener('change', e => {
          state.pay = e.target.value
          applyState()
        }, {signal: pageAbort.signal})
        document.addEventListener('change', e => {
          if (!e.target.matches('[data-invoice-field="pay"]')) return
          state.pay = e.target.value
          applyState()
        }, {signal: pageAbort.signal})
        document.getElementById('dirty').addEventListener('change', e => {
          state.dirty = e.target.checked
          applyState()
        }, {signal: pageAbort.signal})
        /* A user's edit in the open record arms the unsaved-changes state. Typed edits arrive as
           the browser's own input/change events: values the page writes itself (binding a row's
           header, syncing the payment select, Create defaults) never fire them. Disabled and
           read-only controls (document number, calculated cells) cannot be edited, and the
           Prototype Controls panel and search boxes sit outside the record root. Structural
           edits (rows added/removed, cells pasted) report themselves through notifyInvoiceEdited. */
        const armDirty = () => {
          if (state.mode === 'record' || state.dirty) return
          state.dirty = true
          document.getElementById('dirty').checked = true
          applyState()
        }
        const markEdited = e => {
          const control = e.target
          if (!control.matches?.('[data-field]') || control.disabled || control.readOnly) return
          if (!control.closest('#canvas-root')) return
          armDirty()
        }
        document.addEventListener(INVOICE_EDITED, armDirty, {signal: pageAbort.signal})
        document.addEventListener('input', markEdited, {signal: pageAbort.signal})
        document.addEventListener('change', markEdited, {signal: pageAbort.signal})

let pendingLeave = null
function requestLeave() {
  pendingLeave?.(false)
  if (!atRisk()) return Promise.resolve(true)
  return new Promise(resolve => {
    const abort = new AbortController()
    const finish = allowed => { abort.abort(); pendingLeave = null; resolve(allowed) }
    pendingLeave = finish
    for (const id of ['g-stay', 'g-newtab']) {
      document.getElementById(id).addEventListener('click', () => finish(false), {signal: abort.signal})
    }
    askGuard(() => finish(true), 'leave this invoice')
  })
}
const canKeyboardSave = () =>
  editable(state) && !saving && !blocked('Save') && (state.mode === 'create' || (state.mode === 'edit' && invoiceHasChanged(false)))

return {actionDialog: action => ACT_DLG[action], dispose: () => { pageAbort.abort(); recordPagers.forEach(pager => pager.dispose()) }, requestLeave, rscrim, openRDlg, closeRDlg, showInlineError, clearInlineError, doSave, canKeyboardSave, isSaving: () => saving, runAction, applyState, gscrim, atRisk, askGuard, runGuarded, modeSel, applyMode}
}
