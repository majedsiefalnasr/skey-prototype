import {encodeHtml, uiLocale} from '../../core/locale.js'
import {animateKanbanDropRefusal} from '../../core/item-motion.js'
import {DATA_LIST_CONFIG} from '../../components/data-list/columns.js'
import {STATUSES, INVOICE_TRANSITIONS, statusKeyFromLabel} from '../../prototype/fixtures/invoices.js'

const DATA_KANBAN_IDENTITY_CLASS =
  'data-record-card-identity flex min-w-0 flex-1 cursor-pointer items-start gap-2 overflow-hidden rounded border-0 bg-transparent p-0 text-start font-[inherit] text-inherit focus-visible:outline-2 focus-visible:outline-offset-[3px] focus-visible:outline-accent [&>div]:min-w-0 [&_span]:block [&_span]:truncate [&_span]:text-small [&_span]:text-muted [&_strong]:block [&_strong]:truncate [&_strong]:text-dense [&_strong]:text-ink hover:[&_strong]:text-accent hover:[&_strong]:underline'
// A card whose title does not open anything must not look like a link on hover.
const DATA_KANBAN_PLAIN_IDENTITY_CLASS = DATA_KANBAN_IDENTITY_CLASS.replace(' hover:[&_strong]:text-accent hover:[&_strong]:underline', '').replace('cursor-pointer', 'cursor-default')

/** Owns kanban state and its DOM bindings. */
// `kanbanFaces` maps a context other than the invoice to a function that turns
// one of its rows into the face of a board card: {title, subtitle, total, facts}.
// A face may also set `plain` (the title is not a button, as the card opens
// nothing) and `action` (markup for the card's own button, under the facts).
export function createKanban({trapFocus, releaseFocus, toast, renderDataList, renderDataListRowActions, kanbanFaces = {}} = {}) {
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

  function invoiceFace(row) {
    return {
      title: uiLocale.tr('Sales Invoice {no}', {no: row.no}),
      subtitle: row.seq,
      total: `${row.currency} ${row.total}`,
      facts: [
        [uiLocale.t('Customer'), row.custName],
        [uiLocale.t('Date'), row.date],
        [uiLocale.t('Payment'), uiLocale.t(row.pay)],
      ],
    }
  }

  // Invoices move between columns by drag. Another context drags only when its config says so.
  const canDrag = (context, config) => context === 'invoice' || Boolean(config.kanbanMoves)

  function renderDataListKanbanCard(context, row, config, listState) {
    const key = String(row[config.key])
    const selected = listState.selected.has(key)
    const face = context === 'invoice' ? invoiceFace(row) : kanbanFaces[context](row)
    const drag = canDrag(context, config)
    return `<article class="data-kanban-card grid ${drag ? 'cursor-grab ' : ''}gap-2 rounded-lg border border-line bg-surface p-2 transition-[box-shadow] duration-[150ms] ease-[ease] hover:[box-shadow:var(--shadow-1)]" role="listitem" draggable="${drag}" data-list-row-key="${encodeHtml(key)}" data-kanban-status="${encodeHtml(row.status)}" aria-selected="${selected}"><header class="flex items-start justify-between gap-1.5">${face.plain ? `<div class="${DATA_KANBAN_PLAIN_IDENTITY_CLASS}"><div><strong>${encodeHtml(face.title)}</strong><span>${encodeHtml(face.subtitle)}</span></div></div>` : `<button class="${DATA_KANBAN_IDENTITY_CLASS}" type="button" data-list-open-record="${encodeHtml(key)}" aria-label="${encodeHtml(uiLocale.tr('Open {noun} {id}', {noun: uiLocale.t(config.singular), id: key}))}"><div><strong>${encodeHtml(face.title)}</strong><span>${encodeHtml(face.subtitle)}</span></div></button>`}${context === 'invoice' ? renderDataListRowActions('invoice', row, config, 'kanban') : ''}</header><div class="data-kanban-card-total text-subtitle font-bold text-accent">${encodeHtml(face.total)}</div><dl class="data-kanban-card-meta m-0! grid gap-1 [&>div]:flex [&>div]:justify-between [&>div]:gap-2 [&_dd]:m-0! [&_dd]:text-small [&_dd]:font-semibold [&_dd]:text-ink [&_dt]:text-small [&_dt]:text-muted">${face.facts.map(([label, value]) => `<div><dt>${encodeHtml(label)}</dt><dd>${encodeHtml(value)}</dd></div>`).join('')}${face.statusBadge ? `<div><dt>${encodeHtml(uiLocale.t('Order status'))}</dt><dd>${face.statusBadge}</dd></div>` : ''}</dl>${face.action ?? ''}</article>`
  }

  // The invoice board has a column per lifecycle status. Any other list that
  // supports Kanban gets a column per status filter but "All", in the colour
  // its filter names.
  function kanbanColumns(context, config) {
    if (context === 'invoice') {
      return INVOICE_KANBAN_COLUMNS.map(status => ({
        key: status,
        tone: invoiceStatusKey(status),
        label: uiLocale.t('Invoice status: ' + status, status),
        empty: uiLocale.t('No invoices'),
        aria: `${status} invoices`,
      }))
    }
    return config.filters
      .filter(filter => filter.key !== 'all')
      .map(filter => ({
        key: filter.key,
        tone: filter.tone,
        label: uiLocale.t(filter.label),
        empty: uiLocale.t('Nothing here yet.'),
        aria: uiLocale.t(filter.label),
      }))
  }

  function renderDataListKanban(context, rows, config, listState) {
    if (context !== 'invoice' && !kanbanFaces[context]) return ''
    const columns = kanbanColumns(context, config).map(column => {
      const columnRows = rows.filter(row => row.status === column.key)
      const cards = columnRows
        .map(row => renderDataListKanbanCard(context, row, config, listState))
        .join('')
      return `<div class="data-kanban-column flex w-[280px] min-w-[280px] flex-col gap-2 rounded-xl bg-bg p-2" data-kanban-column="${encodeHtml(column.key)}"><header class="data-kanban-column-header flex items-center gap-2 rounded-md px-2 py-1.5 text-dense font-bold text-muted data-[s=open]:bg-[var(--st-open-bg)] data-[s=open]:text-[var(--st-open-ink)] data-[s=draft]:bg-[var(--st-draft-bg)] data-[s=draft]:text-[var(--st-draft-ink)] data-[s=pending]:bg-[var(--st-pend-bg)] data-[s=pending]:text-[var(--st-pend-ink)] data-[s=posted]:bg-[var(--st-post-bg)] data-[s=posted]:text-[var(--st-post-ink)] data-[s=returned]:bg-[var(--st-retn-bg)] data-[s=returned]:text-[var(--st-retn-ink)] data-[s=canceled]:bg-[var(--st-canc-bg)] data-[s=canceled]:text-[var(--st-canc-ink)]" data-s="${encodeHtml(column.tone)}"><span class="stdot size-[7px] [width:8px] [height:8px] rounded-full [background:currentColor]"></span><strong>${encodeHtml(column.label)}</strong><span class="data-kanban-move data-kanban-move-allowed badge ok whitespace-nowrap">${encodeHtml(uiLocale.t('Move here'))}</span><span class="data-kanban-move data-kanban-move-blocked badge warn whitespace-nowrap">${encodeHtml(uiLocale.t("Can't move here"))}</span><span class="data-kanban-count ms-auto font-normal opacity-75">${columnRows.length}</span></header><div class="data-kanban-drop grid min-h-20 flex-1 content-start gap-2 rounded-lg p-0.5 transition-[background-color] duration-[150ms] ease-[ease]" data-kanban-drop="${encodeHtml(column.key)}" role="list" aria-label="${encodeHtml(column.aria)}">${cards || `<p class="data-kanban-empty m-0! px-1.5 py-2 text-center text-small text-muted">${encodeHtml(column.empty)}</p>`}</div></div>`
    }).join('')
    const note = context !== 'invoice' ? '' : `<p class="data-kanban-note m-0! px-1.5 py-2 text-small text-muted">${encodeHtml(uiLocale.t('Deactivated invoices are not shown on the board.', 'Deactivated invoices are not shown on the board.'))}</p>`
    return `${note}<div class="data-kanban-board flex gap-3 overflow-x-auto p-3">${columns}</div>`
  }

  // `allowed` lists the columns the record can move to, as {tone, label}.
  function openKanbanBlockedDialog({body, allowed}) {
    document.getElementById('kanban-blocked-body').textContent = body
    const allowedBlock = document.getElementById('kanban-blocked-allowed')
    const allowedList = document.getElementById('kanban-blocked-allowed-list')
    if (allowed.length) {
      allowedList.innerHTML = allowed
        .map(
          ({tone, label}) =>
            `<span class="stpill inline-flex items-center [gap:var(--ds-space-100)] whitespace-nowrap rounded-lg [padding:var(--ds-space-050)_var(--ds-space-150)] font-semibold! [font-size:13px]! [&[data-s=open]]:[background:var(--st-open-bg)]! [&[data-s=open]]:[color:var(--st-open-ink)]! [&[data-s=pending]]:[background:var(--st-pend-bg)]! [&[data-s=pending]]:[color:var(--st-pend-ink)]! [&[data-s=posted]]:[background:var(--st-post-bg)]! [&[data-s=posted]]:[color:var(--st-post-ink)]! [&[data-s=returned]]:[background:var(--st-retn-bg)]! [&[data-s=returned]]:[color:var(--st-retn-ink)]! [&[data-s=canceled]]:[background:var(--st-canc-bg)]! [&[data-s=canceled]]:[color:var(--st-canc-ink)]! [&[data-s=inactive]]:[background:var(--st-inac-bg)]! [&[data-s=inactive]]:[color:var(--st-inac-ink)]! [&[data-s=draft]]:[background:var(--st-draft-bg)]! [&[data-s=draft]]:[color:var(--st-draft-ink)]! [.d4_.cpanel_&]:w-full [.d4_.cpanel_&]:justify-start [.d4_.cpanel_&]:[gap:var(--ds-space-075)] [.d4_.cpanel_&]:[padding:var(--ds-space-050)_var(--ds-space-100)]" data-s="${tone}"><span class="stdot [width:8px] [height:8px] rounded-full [background:currentColor]"></span><span class="nm">${encodeHtml(label)}</span></span>`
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
      animateKanbanDropRefusal(document, key, toStatus)
      const label = status => uiLocale.t('Invoice status: ' + status, status)
      openKanbanBlockedDialog({
        body: uiLocale.tr("Sales Invoice {no} is {from} and can't move directly to {to}. It must follow the document status flow.", {
          no: row.no,
          from: label(fromStatus),
          to: label(toStatus),
        }),
        allowed: (INVOICE_STATUS_TRANSITIONS[fromStatus] || []).map(status => ({tone: invoiceStatusKey(status), label: label(status)})),
      })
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

  return {INVOICE_STATUS_TRANSITIONS, invoiceStatusKey, renderDataListKanban, openKanbanBlockedDialog, closeKanbanBlockedDialog, moveInvoiceKanbanCard, kanbanBlockedScrim}
}
