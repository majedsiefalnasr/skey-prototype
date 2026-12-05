import {encodeHtml, uiLocale} from '../../core/locale.js'
import {DATA_LIST_CONFIG} from '../../components/data-list/columns.js'
import {STATUSES, INVOICE_TRANSITIONS, statusKeyFromLabel} from '../../prototype/fixtures/invoices.js'

const DATA_KANBAN_IDENTITY_CLASS =
  'data-record-card-identity flex min-w-0 flex-1 cursor-pointer items-start gap-2 overflow-hidden rounded border-0 bg-transparent p-0 text-start font-[inherit] text-inherit focus-visible:outline-2 focus-visible:outline-offset-[3px] focus-visible:outline-accent [&>div]:min-w-0 [&_span]:block [&_span]:truncate [&_span]:text-small [&_span]:text-muted [&_strong]:block [&_strong]:truncate [&_strong]:text-dense [&_strong]:text-ink hover:[&_strong]:text-accent hover:[&_strong]:underline'

/** Owns kanban state and its DOM bindings. */
export function createKanban({trapFocus, releaseFocus, toast, renderDataList, renderDataListRowActions} = {}) {
  const statusLabel = key => STATUSES[key].label

  /* Deactivated invoices are terminal and unreachable from any other status, so
     the board has no column for them; it says so instead of silently hiding them. */
  const INVOICE_KANBAN_COLUMNS = Object.keys(STATUSES)
    .filter(key => key !== 'inactive')
    .map(statusLabel)

  /* List rows, the row menu and the board store status labels; the one table is keyed by status key. */
  const INVOICE_STATUS_TRANSITIONS = Object.fromEntries(
    Object.entries(INVOICE_TRANSITIONS).map(([key, targets]) => [statusLabel(key), targets.map(statusLabel)])
  )

  function invoiceStatusKey(status) {
    return statusKeyFromLabel(status) ?? ''
  }

  function renderDataListKanbanCard(row, config, listState) {
    const key = String(row[config.key])
    const selected = listState.selected.has(key)
    return `<article class="data-kanban-card grid cursor-grab gap-2 rounded-lg border border-line bg-surface p-2 transition-[box-shadow] duration-[120ms] ease-[ease] hover:[box-shadow:var(--shadow-1)]" role="listitem" draggable="true" data-list-row-key="${encodeHtml(key)}" data-kanban-status="${encodeHtml(row.status)}" aria-selected="${selected}"><header class="flex items-start justify-between gap-1.5"><button class="${DATA_KANBAN_IDENTITY_CLASS}" type="button" data-list-open-record="${encodeHtml(key)}" aria-label="${encodeHtml(uiLocale.tr('Open {noun} {id}', {noun: uiLocale.t(config.singular), id: key}))}"><div><strong>${encodeHtml(uiLocale.tr('Sales Invoice {no}', {no: row.no}))}</strong><span>${encodeHtml(row.seq)}</span></div></button>${renderDataListRowActions('invoice', row, config, 'kanban')}</header><div class="data-kanban-card-total text-subtitle font-bold text-accent">${encodeHtml(row.currency)} ${encodeHtml(row.total)}</div><dl class="data-kanban-card-meta m-0! grid gap-1 [&>div]:flex [&>div]:justify-between [&>div]:gap-2 [&_dd]:m-0! [&_dd]:text-small [&_dd]:font-semibold [&_dd]:text-ink [&_dt]:text-small [&_dt]:text-muted"><div><dt>${uiLocale.t('Customer')}</dt><dd>${encodeHtml(row.custName)}</dd></div><div><dt>${uiLocale.t('Date')}</dt><dd>${encodeHtml(row.date)}</dd></div><div><dt>${uiLocale.t('Payment')}</dt><dd>${encodeHtml(uiLocale.t(row.pay))}</dd></div></dl></article>`
  }

  function renderDataListKanban(context, rows, config, listState) {
    if (context !== 'invoice') return ''
    const columns = INVOICE_KANBAN_COLUMNS.map(status => {
      const columnRows = rows.filter(row => row.status === status)
      const cards = columnRows
        .map(row => renderDataListKanbanCard(row, config, listState))
        .join('')
      return `<div class="data-kanban-column flex w-[280px] min-w-[280px] flex-col gap-2 rounded-xl bg-bg p-2" data-kanban-column="${encodeHtml(status)}"><header class="data-kanban-column-header flex items-center gap-2 rounded-md px-2 py-1.5 text-dense font-bold text-muted data-[s=open]:bg-[var(--st-open-bg)] data-[s=open]:text-[var(--st-open-ink)] data-[s=draft]:bg-[var(--st-draft-bg)] data-[s=draft]:text-[var(--st-draft-ink)] data-[s=pending]:bg-[var(--st-pend-bg)] data-[s=pending]:text-[var(--st-pend-ink)] data-[s=posted]:bg-[var(--st-post-bg)] data-[s=posted]:text-[var(--st-post-ink)] data-[s=returned]:bg-[var(--st-retn-bg)] data-[s=returned]:text-[var(--st-retn-ink)] data-[s=canceled]:bg-[var(--st-canc-bg)] data-[s=canceled]:text-[var(--st-canc-ink)]" data-s="${invoiceStatusKey(status)}"><span class="stdot size-[7px] [width:8px] [height:8px] rounded-full [background:currentColor]"></span><strong>${encodeHtml(uiLocale.t('Invoice status: ' + status, status))}</strong><span class="data-kanban-count ms-auto font-normal opacity-75">${columnRows.length}</span></header><div class="data-kanban-drop grid min-h-20 gap-2 rounded-lg p-0.5 transition-[background-color] duration-[120ms] ease-[ease]" data-kanban-drop="${encodeHtml(status)}" role="list" aria-label="${encodeHtml(status)} invoices">${cards || `<p class="data-kanban-empty m-0! px-1.5 py-2 text-center text-small text-muted">${uiLocale.t('No invoices')}</p>`}</div></div>`
    }).join('')
    const note = `<p class="data-kanban-note m-0! px-1.5 py-2 text-small text-muted">${encodeHtml(uiLocale.t('Deactivated invoices are not shown on the board.', 'Deactivated invoices are not shown on the board.'))}</p>`
    return `${note}<div class="data-kanban-board flex gap-3 overflow-x-auto p-3">${columns}</div>`
  }

  function openKanbanBlockedDialog(row, fromStatus, toStatus) {
    const allowedFrom = INVOICE_STATUS_TRANSITIONS[fromStatus] || []
    document.getElementById('kanban-blocked-body').textContent =
      uiLocale.tr("Sales Invoice {no} is {from} and can't move directly to {to}. It must follow the document status flow.", {
        no: row.no,
        from: uiLocale.t('Invoice status: ' + fromStatus, fromStatus),
        to: uiLocale.t('Invoice status: ' + toStatus, toStatus),
      })
    const allowedBlock = document.getElementById('kanban-blocked-allowed')
    const allowedList = document.getElementById('kanban-blocked-allowed-list')
    if (allowedFrom.length) {
      allowedList.innerHTML = allowedFrom
        .map(
          status =>
            `<span class="stpill inline-flex items-center [gap:var(--ds-space-100)] whitespace-nowrap rounded-lg [padding:var(--ds-space-050)_var(--ds-space-150)] font-semibold! [font-size:13px]! [&[data-s=open]]:[background:var(--st-open-bg)]! [&[data-s=open]]:[color:var(--st-open-ink)]! [&[data-s=pending]]:[background:var(--st-pend-bg)]! [&[data-s=pending]]:[color:var(--st-pend-ink)]! [&[data-s=posted]]:[background:var(--st-post-bg)]! [&[data-s=posted]]:[color:var(--st-post-ink)]! [&[data-s=returned]]:[background:var(--st-retn-bg)]! [&[data-s=returned]]:[color:var(--st-retn-ink)]! [&[data-s=canceled]]:[background:var(--st-canc-bg)]! [&[data-s=canceled]]:[color:var(--st-canc-ink)]! [&[data-s=inactive]]:[background:var(--st-inac-bg)]! [&[data-s=inactive]]:[color:var(--st-inac-ink)]! [&[data-s=draft]]:[background:var(--st-draft-bg)]! [&[data-s=draft]]:[color:var(--st-draft-ink)]! [.d4_.cpanel_&]:w-full [.d4_.cpanel_&]:justify-start [.d4_.cpanel_&]:[gap:var(--ds-space-075)] [.d4_.cpanel_&]:[padding:var(--ds-space-050)_var(--ds-space-100)]" data-s="${invoiceStatusKey(status)}"><span class="stdot [width:8px] [height:8px] rounded-full [background:currentColor]"></span><span class="nm">${encodeHtml(uiLocale.t('Invoice status: ' + status, status))}</span></span>`
        )
        .join('')
      allowedBlock.hidden = false
    } else {
      allowedList.innerHTML = ''
      allowedBlock.hidden = true
    }
    kanbanBlockedScrim.classList.add('open')
    trapFocus(kanbanBlockedScrim.querySelector('.dlg'))
  }

  function closeKanbanBlockedDialog() {
    kanbanBlockedScrim.classList.remove('open')
    releaseFocus()
  }

  function moveInvoiceKanbanCard(context, key, toStatus) {
    const config = DATA_LIST_CONFIG[context]
    const row = config.rows.find(record => String(record[config.key]) === key)
    if (!row) return
    const fromStatus = row.status
    if (fromStatus === toStatus) return
    const allowed = (INVOICE_STATUS_TRANSITIONS[fromStatus] || []).includes(toStatus)
    if (!allowed) {
      openKanbanBlockedDialog(row, fromStatus, toStatus)
      return
    }
    row.status = toStatus
    renderDataList(context)
    const HOLD_BODY = {
      Pending: 'Pending invoices stay on hold until the issue is resolved.',
      Returned: 'Returned invoices wait on your changes before they can be posted.',
      Canceled: 'Canceled invoices are closed and cannot be reopened.',
    }
    toast({
      tone: HOLD_BODY[toStatus] ? 'warn' : 'ok',
      title: uiLocale.t("Sales Invoice {v0} moved to {v1}").replace('{v0}', () => uiLocale.t(String(row.no))).replace('{v1}', () => uiLocale.t(String(toStatus))),
      body: HOLD_BODY[toStatus] || '',
    })
  }

  const kanbanBlockedScrim = document.getElementById('kanban-blocked-scrim')

  kanbanBlockedScrim.addEventListener('click', event => {
    if (
      event.target === kanbanBlockedScrim ||
      event.target.closest('.kanban-blocked-close')
    ) {
      closeKanbanBlockedDialog()
    }
  })

  return {INVOICE_STATUS_TRANSITIONS, invoiceStatusKey, renderDataListKanban, closeKanbanBlockedDialog, moveInvoiceKanbanCard, kanbanBlockedScrim}
}
