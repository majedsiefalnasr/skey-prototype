import {encodeHtml, uiLocale} from '../../core/locale.js'
import {DATA_LIST_CONFIG} from './columns.js'
import {DATA_LIST_VALID_VIEWS} from './model.js'
import {POS_ORDER_STATUSES, POS_POINT_STATUSES, POS_RETURN_STATES} from '../../prototype/fixtures/pos.js'
import {notificationActionButtons} from '../notifications/actions.js'
import {renderDataListRowActions as renderSharedDataListRowActions, renderDataListAdaptiveFooterActions as renderSharedDataListAdaptiveFooterActions, renderDataListHeader as renderSharedDataListHeader, renderDataListRecordRows as renderSharedDataListRecordRows, renderDataListBody as renderSharedDataListBody, renderDataListCards as renderSharedDataListCards, renderDataListAdaptiveRecord as renderSharedDataListAdaptiveRecord, dataListDetailsId as sharedDataListDetailsId} from './views.js'
import {renderDataListSelectionActions as sharedRenderDataListSelectionActions, DATA_MENU_POPOVER_CLASS} from './list.js'

/** Owns list views state and its DOM bindings. */
export function createListViews({t, computeDataListLayoutDirty, getDataListState, dataListIcon, dataListRows, invoiceStatusBadge, renderDataRecordCard, refreshDataListForContext, renderCustomerAvatar, invoiceStatusTransitions} = {}) {
  function renderDataListSelectionActions(config, listState) {
    return sharedRenderDataListSelectionActions(config, listState, {t, dataListIcon})
  }

  // Organization Center's status badge: the default/active state renders
  // nothing (the user asked twice not to show "Active" as a badge or
  // text), only Locked/Dormant/Current/Protected/Waiting-etc. states get
  // a badge — same rule the org page's row data carries via
  // canPerformOrganizationAction()-driven flags (access.js), computed
  // once in organization.js's getData() before rows reach the data-list
  // engine, not re-derived here.
  function orgStatusBadge(value, tone) {
    if (!value || value === 'Active') return ''
    return `<span class="badge ${tone}">${encodeHtml(t(String(value)))}</span>`
  }

  function orgText(value) {
    const text = String(value ?? '')
    const minutes = text.match(/^(\d+) min ago$/)
    if (minutes) return uiLocale.tr('{n} min ago', {n: minutes[1]})
    const days = text.match(/^(\d+) days? ago$/)
    if (days) return uiLocale.tr('{n} days ago', {n: days[1]})
    const blockedBy = text.match(/^Blocked by (.+)$/)
    if (blockedBy) return uiLocale.tr('Blocked by {id}', {id: blockedBy[1]})
    const blocks = text.match(/^Blocks (\d+) sessions?$/)
    if (blocks) return uiLocale.tr(blocks[1] === '1' ? 'Blocks {n} session' : 'Blocks {n} sessions', {n: blocks[1]})
    return t(text)
  }

  // Revoke/Terminate render as ordinary "State" column cell content —
  // noRowActions:true contexts (orgAppSessions/orgDbSessions, like
  // journal/screenParameters) have no engine-native actions column, so
  // the button lives here instead. row.canRevoke/row.canTerminate are
  // precomputed in organization.js via canPerformOrganizationAction
  // before the rows reach this table, keeping that access-policy import
  // out of this shared components/ module.
  function orgSessionStateCell(context, row) {
    const kind = context === 'orgAppSessions' ? 'revoke' : 'terminate'
    const allowed = context === 'orgAppSessions' ? row.canRevoke : row.canTerminate
    const stateBadge =
      context === 'orgAppSessions'
        ? row.current
          ? '<span class="badge ok" data-i18n="Current">' + t('Current') + '</span>'
          : row.protected
            ? '<span class="badge gray" data-i18n="Protected">' + t('Protected') + '</span>'
            : ''
        : `<span class="badge ${row.state === 'Waiting' ? 'warn' : 'ok'}">${encodeHtml(t(String(row.state)))}</span>`
    if (!allowed) {
      const reason =
        context === 'orgAppSessions'
          ? row.current
            ? 'Current session'
            : row.protected
              ? 'System session'
              : 'Restricted'
          : row.current
            ? 'Current connection'
            : 'Protected'
      return `<div class="flex items-center justify-between gap-2">${stateBadge}<span class="text-xs text-muted">${encodeHtml(t(reason))}</span></div>`
    }
    const label = kind === 'revoke' ? 'Revoke' : 'Terminate'
    return `<div class="flex items-center justify-between gap-2">${stateBadge}<button type="button" class="lbtn out" data-organization-session-action="${kind}" data-session-id="${encodeHtml(String(row.id))}">${t(label)}</button></div>`
  }

  /* Columns whose values are fixed system choices, not text a user typed. */
  const SYSTEM_VALUE_COLUMNS = {invoice: ['pay'], customer: ['customerType', 'customerGroup'], geo: ['type']}

  function renderDataListCell(context, row, column) {
    const value = row[column.key]
    if (context === 'people' && column.key === 'avatar') {
      return renderCustomerAvatar({customerName: row.nameEn || row.nameAr, customerNo: row.id, photo: row.photo}, {
        encodeHtml,
        imageData: photo => photo?.src ? {src: photo.src, alt: photo.alt || row.nameEn, fit: photo.fit === 'contain' ? 'contain' : 'cover'} : null,
      })
    }
    if (context === 'people' && column.key === 'nameEn') return `<button type="button" class="border-0 bg-transparent p-0 text-start font-semibold text-accent hover:underline focus-visible:outline-2 focus-visible:outline-[var(--focus)]" data-list-open-record="${encodeHtml(row.id)}" data-row-open="${encodeHtml(row.id)}"><span dir="auto">${encodeHtml(row.nameEn)}</span>${row.nameAr ? `<small class="block text-xs font-normal text-muted" dir="rtl" lang="ar">${encodeHtml(row.nameAr)}</small>` : ''}</button>`
    if (context === 'notifications' && column.key === 'what') {
      const tone = row.unread ? 'font-semibold text-accent' : 'font-medium text-muted'
      return `<button type="button" class="flex w-full min-w-0 items-center gap-2 border-0 bg-transparent p-0 text-start ${tone} hover:underline focus-visible:outline-2 focus-visible:outline-[var(--focus)]" data-list-open-record="${encodeHtml(row.id)}">${row.unread ? `<span class="sr-only">${encodeHtml(t('Unread'))}: </span>` : ''}<span class="min-w-0 whitespace-normal break-words" data-state-indicator>${encodeHtml(row.what)}</span></button>`
    }
    if (context === 'notifications' && column.key === 'source') return encodeHtml(t(String(value ?? '')))
    if (context === 'notifications' && column.key === 'actions') return notificationActionButtons(row)
    if (context === 'people' && column.key === 'lifecycle') return `<span class="flex flex-wrap gap-1"><span class="badge gray">${t(row.lifecycle === 'contact' ? 'Contact' : 'Lead')}</span>${row.conversionLabel ? `<span class="badge ok">${encodeHtml(uiLocale.tr('Converted to {type}', {type: row.conversionLabel}))}</span>` : ''}${row.archived ? `<span class="badge gray">${t('Archived')}</span>` : ''}</span>`
    if (context === 'people' && ['phone', 'email'].includes(column.key)) return `<span dir="ltr">${encodeHtml(value || '—')}</span>`
    if (context === 'customer' && column.key === 'avatar') {
      return renderCustomerAvatar(row, {encodeHtml})
    }
    if (
      (context === 'customer' && column.key === 'customerNo') ||
      (context === 'invoice' && column.key === 'no') ||
      (context === 'geo' && column.key === 'code')
    ) {
      return `<button class="customer-record-link text-accent! [text-decoration:underline] [text-underline-offset:2px] [&:hover]:[color:var(--accent-hover)] [&:focus-visible]:[outline:2px_solid_var(--accent)]" type="button" data-list-open-record="${encodeHtml(String(value))}" aria-label="${encodeHtml(uiLocale.tr('Open {noun} {id}', {noun: uiLocale.t(DATA_LIST_CONFIG[context]?.singular || context), id: value}))}">${encodeHtml(String(value))}</button>`
    }
    if (['customer', 'geo'].includes(context) && column.key === 'active') {
      return value ? '' : `<span class="badge danger">${encodeHtml(uiLocale.t('Inactive'))}</span>`
    }
    if (context === 'invoice' && column.key === 'status') {
      return invoiceStatusBadge(value)
    }
    if (context === 'orgUsers' && column.key === 'name') {
      return `<strong>${encodeHtml(String(value))}</strong><small class="block text-muted">${encodeHtml(orgText(row.team))}</small>`
    }
    if (context === 'orgUsers' && column.key === 'status') {
      return orgStatusBadge(value, value === 'Locked' ? 'danger' : 'gray')
    }
    if (context === 'orgAppSessions' && column.key === 'user') {
      return `<strong>${encodeHtml(String(value))}</strong><small class="block text-muted">${encodeHtml(orgText(row.role))}</small>`
    }
    if (context === 'orgAppSessions' && column.key === 'device') {
      return `${encodeHtml(orgText(value))}<small class="block text-muted">${encodeHtml(orgText(row.location))}</small>`
    }
    if ((context === 'orgAppSessions' || context === 'orgDbSessions') && column.key === 'state') {
      return orgSessionStateCell(context, row)
    }
    if (context === 'orgDbSessions' && column.key === 'id') {
      return `<strong>${encodeHtml(String(value))}</strong><small class="block text-muted">${encodeHtml(String(row.account ?? ''))}</small>`
    }
    if (['orgUsers', 'orgAppSessions'].includes(context) && column.key === 'branch') return encodeHtml(value === 'All branches' ? t(value) : String(value ?? ''))
    if (['orgUsers', 'orgAppSessions', 'orgDbSessions'].includes(context)) return encodeHtml(orgText(value))
    if (context === 'orgAudit' && column.key === 'action') {
      return `<strong>${encodeHtml(String(value))}</strong><small class="block text-muted">${encodeHtml(String(row.object ?? ''))}</small>`
    }
    if (context === 'orgAudit' && column.key === 'result') {
      return `<span class="badge ${value === 'Success' ? 'ok' : value === 'Denied' ? 'danger' : 'warn'}">${encodeHtml(String(value))}</span>`
    }
    if (context === 'orgStaff' && column.key === 'name') {
      return `<strong>${encodeHtml(String(value))}</strong><small class="block text-muted">${encodeHtml(String(row.team ?? ''))}</small>`
    }
    if (context === 'orgStaff' && column.key === 'slaBreaches') {
      return value ? `<span class="badge warn">${encodeHtml(String(value))}</span>` : '<span class="badge ok">0</span>'
    }
    if (context === 'pos' && column.key === 'name') {
      return `<button type="button" class="border-0 bg-transparent p-0 text-start font-semibold text-accent hover:underline focus-visible:outline-2 focus-visible:outline-[var(--focus)]" data-list-open-record="${encodeHtml(row.id)}">${encodeHtml(String(value))}</button>`
    }
    if (context === 'pos' && column.key === 'statusLabel') {
      const status = POS_POINT_STATUSES[row.status]
      const offline = row.offline ? ` <span class="badge warn">${encodeHtml(row.offlineLabel)}</span>` : ''
      return `<span class="badge ${row.blocked ? 'warn' : status.tone}">${encodeHtml(String(value))}</span>${offline}`
    }
    if (context === 'posOrders' && column.key === 'number') {
      return `<button type="button" class="border-0 bg-transparent p-0 text-start font-semibold text-accent hover:underline focus-visible:outline-2 focus-visible:outline-[var(--focus)]" data-list-open-record="${encodeHtml(row.id)}">${encodeHtml(String(value))}</button>`
    }
    if (context === 'posOrders' && column.key === 'statusLabel') {
      const returned = row.returnState ? ` <span class="badge ${POS_RETURN_STATES[row.returnState].tone}">${encodeHtml(row.returnStateLabel)}</span>` : ''
      return `<span class="badge ${POS_ORDER_STATUSES[row.status].tone}" data-state-indicator>${encodeHtml(String(value))}</span>${returned}`
    }
    // Kitchen rows carry the badge tone and the order's buttons (pages/pos/kitchen.js).
    if (context === 'kitchen' && column.key === 'statusLabel') {
      return `<span class="badge ${row.statusTone}">${encodeHtml(String(value))}</span>`
    }
    // Delivery rows carry the stage badge tone, the driver picker and why a delivery failed (pages/pos/delivery-orders.js).
    if (context === 'deliveryOrders' && column.key === 'statusLabel') {
      const reason = row.failureReason ? ` <span class="text-muted">${encodeHtml(row.failureReason)}</span>` : ''
      return `<span class="badge ${row.statusTone}" data-state-indicator>${encodeHtml(String(value))}</span>${reason}`
    }
    if (context === 'deliveryOrders' && column.key === 'driverName' && row.driverPickerHtml) return `<div class="[&_.rec-field]:min-w-36">${row.driverPickerHtml}</div>`
    if (context === 'deliveryOrders' && column.key === 'ageLabel') {
      const late = row.late ? ` <span class="badge warn">${encodeHtml(t('Late'))}</span>` : ''
      return `${encodeHtml(String(value))}${late}`
    }
    // The waiting time ticks without a redraw (pages/pos/waiter-display.js).
    if (context === 'posWaiter' && column.key === 'waitingLabel') return `<span data-waiting data-since="${row.waitingSince}">${encodeHtml(String(value))}</span>`
    if (context === 'posRefunds' && column.key === 'statusLabel') return `<span class="badge ${row.status === 'due' ? 'warn' : 'ok'}">${encodeHtml(String(value))}</span>`
    // A booking's phone and status (pages/pos/reservations.js).
    if (context === 'posReservations' && column.key === 'phone') return row.phone ? `<span dir="ltr">${encodeHtml(row.phone)}</span>` : '—'
    if (context === 'posReservations' && column.key === 'statusLabel') return row.occupied ? `<span class="badge warn" id="res-occupied-${encodeHtml(String(row.id))}">${encodeHtml(String(value))}</span>` : ''
    // A shift's status (pages/pos/clearance.js).
    if (context === 'posClearance' && column.key === 'statusLabel') return `<span class="badge ${row.statusTone}">${encodeHtml(String(value))}</span>`
    if (SYSTEM_VALUE_COLUMNS[context]?.includes(column.key)) return encodeHtml(t(String(value ?? '')))
    return encodeHtml(String(value ?? ''))
  }

  function customerStatusMenuItem(row) {
    return row.active
      ? `<button class="text-danger" type="button" role="menuitem" data-list-row-action="change-status">${dataListIcon('i-archive')} ${t('Deactivate customer', 'Deactivate customer')}</button>`
      : `<button type="button" role="menuitem" data-list-row-action="change-status">${dataListIcon('i-check')} ${t('Activate customer', 'Activate customer')}</button>`
  }

  function geoStatusMenuItem(row) {
    return row.active
      ? `<button class="text-danger" type="button" role="menuitem" data-list-row-action="change-status">${dataListIcon('i-archive')} ${t('Deactivate', 'Deactivate')}</button>`
      : `<button type="button" role="menuitem" data-list-row-action="change-status">${dataListIcon('i-check')} ${t('Activate', 'Activate')}</button>`
  }

  function invoiceStatusMenuItem(row) {
    /* Every lifecycle target from the one status table (kanban.js derives it from
       fixtures/invoices.js). Posting and cancellation collect fields a row does not
       carry, so choosing them opens the record's own dialog (actions.js). */
    const next = (invoiceStatusTransitions?.() || {})[row.status] || []
    if (!next.length) return ''
    const options = next
      .map(
        status =>
          `<button type="button" role="menuitem" data-list-row-action="change-status" data-status-target="${encodeHtml(status)}">${encodeHtml(t('Invoice status: ' + status, status))}</button>`
      )
      .join('')
    return `<details class="data-menu data-manage-submenu relative"><summary class="flex w-full min-h-[32px] items-center gap-2 rounded-md px-2 py-1.5 text-subtitle! font-normal whitespace-normal text-ink cursor-pointer list-none [&::-webkit-details-marker]:hidden [&_svg:last-child]:ms-auto [&_svg:last-child]:text-muted rtl:[&_svg:last-child]:scale-x-[-1]">${dataListIcon('i-flow', 14)}<span>${t('Change status', 'Change status')}</span>${dataListIcon('i-next', 10)}</summary><div class="${DATA_MENU_POPOVER_CLASS} min-w-[160px] gap-0.5" role="menu">${options}</div></details>`
  }

  // A POS row lists its own actions in `row.menu` (pages/pos); a `note` says why they are off.
  function pageMenuItems(row) {
    return (row.menu || [])
      .map(item => item.note
        ? `<p class="m-0 max-w-60 px-2 py-1 text-xs text-muted" id="${encodeHtml(item.id)}">${encodeHtml(item.note)}</p>`
        : `<button type="button" role="menuitem" data-list-row-action="page" data-command="${item.command}"${item.disabled ? ' disabled' : ''}${item.describedBy ? ` aria-describedby="${encodeHtml(item.describedBy)}"` : ''}>${dataListIcon(item.icon)} ${encodeHtml(item.label)}</button>`)
      .join('')
  }

  function rowMenuItems(context, row, view) {
    if (DATA_LIST_CONFIG[context]?.rowMenu) return pageMenuItems(row)
    // `contextMenu` lists offer their row's menu on right-click only: no "..." cell, no card menu.
    if (DATA_LIST_CONFIG[context]?.contextMenu) return view === 'context' ? pageMenuItems(row) : ''
    if (context === 'people') return `<button type="button" role="menuitem" data-list-row-action="display">${dataListIcon('i-external')} ${t('Display')}</button><button type="button" role="menuitem" data-list-row-action="modify">${dataListIcon('i-edit')} ${t('Modify')}</button><div class="data-menu-separator"></div><button class="text-danger" type="button" role="menuitem" data-list-row-action="delete">${dataListIcon('i-trash')} ${t('Delete')}</button>`
    if (view === 'adaptive-footer') {
      const contextActions =
        context === 'customer'
          ? `<button type="button" role="menuitem" data-list-row-action="accounts-movement">${dataListIcon('i-flow')} ${t('Accounts movement', 'Accounts movement')}</button>${customerStatusMenuItem(row)}`
          : context === 'invoice'
            ? `<button type="button" role="menuitem" data-list-row-action="user-log">${dataListIcon('i-user')} ${t('User log', 'User log')}</button><button type="button" role="menuitem" data-list-row-action="documents-flow">${dataListIcon('i-flow')} ${t('Documents flow', 'Documents flow')}</button>${invoiceStatusMenuItem(row)}`
            : context === 'geo'
              ? `<button type="button" role="menuitem" data-list-row-action="view-hierarchy">${dataListIcon('i-flow')} ${t('View in hierarchy', 'View in hierarchy')}</button>${geoStatusMenuItem(row)}`
              : ''
      const deleteAction = `<button class="text-danger" type="button" role="menuitem" data-list-row-action="delete"${context === 'invoice' && ['Posted', 'Canceled', 'Deactivated'].includes(row.status) ? ' disabled' : ''}>${dataListIcon('i-trash')} ${t('Delete', 'Delete')}</button>`
      return `${contextActions}<div class="data-menu-separator"></div>${deleteAction}`
    }
    const quickViewDisabled = view === 'kanban'
    const commonActions = `<button type="button" role="menuitem" data-list-row-action="quick-view"${quickViewDisabled ? ` disabled aria-disabled="true" title="${encodeHtml(uiLocale.t('Switch out of Kanban to jump to a single record'))}"` : ''}>${dataListIcon('i-panel')} ${t('Open in Adaptive view', 'Open in Adaptive view')}</button><button type="button" role="menuitem" data-list-row-action="display">${dataListIcon('i-external')} ${t('Display', 'Display')}</button><button type="button" role="menuitem" data-list-row-action="modify">${dataListIcon('i-edit')} ${t('Modify', 'Modify')}</button>`
    const recordActions =
      context === 'customer'
        ? `<button type="button" role="menuitem" data-list-row-action="accounts-movement">${dataListIcon('i-flow')} ${t('Accounts movement', 'Accounts movement')}</button>${customerStatusMenuItem(row)}`
        : context === 'geo'
          ? `<button type="button" role="menuitem" data-list-row-action="view-hierarchy">${dataListIcon('i-flow')} ${t('View in hierarchy', 'View in hierarchy')}</button>${geoStatusMenuItem(row)}`
          : `<button type="button" role="menuitem" data-list-row-action="print">${dataListIcon('i-print')} ${t('Print', 'Print')}</button><button type="button" role="menuitem" data-list-row-action="user-log">${dataListIcon('i-user')} ${t('User log', 'User log')}</button><button type="button" role="menuitem" data-list-row-action="documents-flow">${dataListIcon('i-flow')} ${t('Documents flow', 'Documents flow')}</button>${invoiceStatusMenuItem(row)}`
    const deleteAction = `<button class="text-danger" type="button" role="menuitem" data-list-row-action="delete"${context === 'invoice' && ['Posted', 'Canceled', 'Deactivated'].includes(row.status) ? ' disabled' : ''}>${dataListIcon('i-trash')} ${t('Delete', 'Delete')}</button>`
    return `${commonActions}<div class="data-menu-separator"></div>${recordActions}<div class="data-menu-separator"></div>${deleteAction}`
  }

  function groupValueLabel(context, column, groupValue) {
    if (column.key === 'active') return groupValue ? 'Active' : 'Inactive'
    return String(groupValue ?? 'Not set') || 'Not set'
  }

  const sharedViewDeps = {
    t,
    encodeHtml,
    dataListIcon,
    renderCell: (context, row, column) => renderDataListCell(context, row, column),
    renderFieldValue: (context, row, column) => renderQuickViewFieldValue(context, row, column),
    groupValueLabel,
    rowMenuItems,
    renderCard: (context, row, config, listState) =>
      renderDataRecordCard(context, row, config, listState),
  }

  function renderDataListAdaptiveFooterActions(context, row, config) {
    return renderSharedDataListAdaptiveFooterActions(context, row, config, sharedViewDeps)
  }

  function renderDataListRowActions(context, row, config, view = 'list') {
    return renderSharedDataListRowActions(context, row, config, view, sharedViewDeps)
  }

  function renderDataListHeader(visibleColumns, listState) {
    return renderSharedDataListHeader(visibleColumns, listState, sharedViewDeps)
  }

  function dataListDetailsId(context, key) {
    return sharedDataListDetailsId(context, key)
  }

  function renderDataListRecordRows(row, tableContext) {
    return renderSharedDataListRecordRows(row, tableContext, sharedViewDeps)
  }

  function renderDataListBody(rows, tableContext) {
    return renderSharedDataListBody(rows, tableContext, sharedViewDeps)
  }

  function renderQuickViewFieldValue(context, row, column) {
    const value = row[column.key]
    if (context === 'customer' && column.key === 'avatar')
      return renderCustomerAvatar(row, {encodeHtml})
    if (['customer', 'geo'].includes(context) && column.key === 'active')
      return `<span class="badge ${value ? 'ok' : 'gray'}">${value ? 'Active' : 'Inactive'}</span>`
    return encodeHtml(String(value === '' || value == null ? '—' : value))
  }

  function openQuickView(context, key) {
    if (!(DATA_LIST_VALID_VIEWS[context] || ['list']).includes('adaptive')) return
    const listState = getDataListState()[context]
    const filteredRows = dataListRows(context)
    const config = DATA_LIST_CONFIG[context]
    const index = filteredRows.findIndex(row => String(row[config.key]) === key)
    if (index < 0) return
    listState.view = 'adaptive'
    listState.page = index + 1
    computeDataListLayoutDirty(listState)
    refreshDataListForContext(context)
  }

  function renderDataListCards(context, rows, config, listState) {
    return renderSharedDataListCards(context, rows, config, listState, sharedViewDeps)
  }

  function renderDataListAdaptiveRecord(context, row, config, filteredCount = 0) {
    const listState = getDataListState()[context]
    return renderSharedDataListAdaptiveRecord(
      context,
      row,
      config,
      listState,
      filteredCount,
      sharedViewDeps
    )
  }

  return {renderDataListSelectionActions, rowMenuItems, sharedViewDeps, renderDataListAdaptiveFooterActions, renderDataListRowActions, renderDataListHeader, renderDataListBody, openQuickView, renderDataListCards, renderDataListAdaptiveRecord}
}
