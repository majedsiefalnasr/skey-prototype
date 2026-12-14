import {uiLocale} from '../core/locale.js'
import {DATA_TOOLBAR_BUTTON_CLASS} from '../components/data-list/list.js'
import {renderDataListRowActionMenu as renderSharedDataListRowActionMenu} from '../components/data-list/views.js'
import {encodeHtml} from '../core/locale.js'
import {renderCustomerAvatar} from './customers/images.js'
import {notificationActionButtons} from '../components/notifications/actions.js'
import {renderPosPointCard} from './pos/point-card.js'
import {renderPosOrderCard} from './pos/order-card.js'
import {renderDeliveryOrderCard} from './pos/delivery-card.js'
import {renderPosRefundCard} from './pos/refund-card.js'
import {renderPosReturnCard} from './pos/return-card.js'
import {renderPosCashCard} from './pos/cash-card.js'
import {renderPosInvoiceCard} from './pos/pos-invoice-card.js'
import {renderPosReservationCard} from './pos/reservation-card.js'
import {renderPosClearanceCard} from './pos/clearance-card.js'

export const DATA_RECORD_CARD_CLASS =
  "data-record-card data-record-card-snapshot-layout relative grid min-w-0 gap-5 rounded-lg border border-line bg-surface p-3 transition-[border-color,box-shadow,transform] duration-150 ease-in-out hover:[box-shadow:var(--shadow-1)] [&[aria-selected='true']]:border-accent [&[aria-selected='true']]:bg-[var(--accent-soft)] [&[aria-selected='true']_.data-record-card-select]:bg-surface [body.density-compact_&]:gap-2 [body.density-compact_&]:p-2 [body.density-comfortable_&]:gap-8 [body.density-comfortable_&]:p-4"
export const DATA_RECORD_CARD_IDENTITY_CLASS =
  'data-record-card-identity flex min-w-0 flex-1 cursor-pointer items-start gap-2 overflow-hidden rounded border-0 bg-transparent p-0 text-start font-[inherit] text-inherit focus-visible:outline-2 focus-visible:outline-offset-[3px] focus-visible:outline-accent [&>div]:min-w-0 [&_span]:block [&_span]:truncate [&_strong]:block [&_strong]:truncate [&_strong]:text-sm [&_strong]:text-ink hover:[&_strong]:text-accent hover:[&_strong]:underline'

/** Owns list cards state and its DOM bindings. */
export function createListCards({dataListIcon, getSharedViewDeps, invoiceStatusKey} = {}) {
  function recordStatusBadge(active) {
    return `<span class="badge ${active ? 'ok' : 'gray'}">${encodeHtml(uiLocale.t(active ? 'Active' : 'Inactive'))}</span>`
  }

  function invoiceStatusBadge(status) {
    return `<span data-state-indicator class="badge invoice-status data-[s=open]:bg-[var(--st-open-bg)] data-[s=open]:text-[var(--st-open-ink)] data-[s=draft]:bg-[var(--st-draft-bg)] data-[s=draft]:text-[var(--st-draft-ink)] data-[s=pending]:bg-[var(--st-pend-bg)] data-[s=pending]:text-[var(--st-pend-ink)] data-[s=posted]:bg-[var(--st-post-bg)] data-[s=posted]:text-[var(--st-post-ink)] data-[s=returned]:bg-[var(--st-retn-bg)] data-[s=returned]:text-[var(--st-retn-ink)] data-[s=canceled]:bg-[var(--st-canc-bg)] data-[s=canceled]:text-[var(--st-canc-ink)] data-[s=inactive]:bg-[var(--st-inac-bg)] data-[s=inactive]:text-[var(--st-inac-ink)]" data-s="${encodeHtml(invoiceStatusKey(status))}">${encodeHtml(uiLocale.t('Invoice status: ' + status, status))}</span>`
  }

  function customerRecordCardModel(row) {
    return {
      title: row.customerName,
      subtitle: `${row.customerNo}`,
      badge: recordStatusBadge(row.active),
      factMap: {
        type: ['Customer type', row.customerType],
        group: ['Customer group', row.customerGroup],
        operation: ['Operation unit', row.operationUnit],
        currency: ['Account currency', row.currency],
        location: ['Location', row.country],
        phone: ['Phone', row.phone],
      },
    }
  }

  function invoiceRecordCardModel(row) {
    return {
      title: `Sales Invoice ${row.no}`,
      subtitle: row.seq,
      avatar: dataListIcon('i-doc', 18),
      badge: invoiceStatusBadge(row.status),
      factMap: {
        total: ['Total', `${row.currency} ${row.total}`],
        customer: ['Customer', row.custName],
        date: ['Document date', row.date],
        payment: ['Payment', row.pay],
        subtype: ['Sub-type', row.subtype],
      },
    }
  }

  function geoRecordCardModel(row) {
    const hierarchyPath = row.parent
      ? `${row.parent} › ${row.code} - ${row.name}`
      : `Root › ${row.code} - ${row.name}`
    return {
      title: row.name,
      subtitle: `Location ${row.code}`,
      avatar: dataListIcon('i-flow', 18),
      badge: recordStatusBadge(row.active),
      factMap: {
        hierarchy: ['Hierarchy path', hierarchyPath],
        type: ['Location type', row.type],
        level: ['Level', row.level],
        code: ['Code', row.code],
        remarks: ['Remarks', row.remarks || 'No remarks'],
      },
    }
  }

  function dataRecordCardModel(context, row) {
    return context === 'customer'
      ? customerRecordCardModel(row)
      : context === 'geo'
        ? geoRecordCardModel(row)
        : invoiceRecordCardModel(row)
  }

  function dataRecordCardFactMarkup([label, value]) {
    const classes =
      label === 'Hierarchy path' ? 'wide col-span-full [&_dd]:whitespace-normal' : 'min-w-0'
    return `<div class="${classes}"><dt class="mb-0.5! text-small text-muted">${encodeHtml(label)}</dt><dd class="m-0! truncate text-dense font-semibold text-ink">${encodeHtml(String(value ?? '—'))}</dd></div>`
  }

  function dataRecordCardSelectMarkup(config, key, selected) {
    return `<label class="data-record-card-select grid size-7 flex-none cursor-pointer place-items-center self-center rounded-md hover:bg-[var(--line-2)] has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-1 has-[input:focus-visible]:outline-accent [body.density-compact_&]:size-6 [body.density-comfortable_&]:size-8 touch:size-11"><input class="m-0 size-[15px] accent-accent [body.density-compact_&]:size-[14px] [body.density-comfortable_&]:size-[16px]" type="checkbox" data-list-row-select value="${encodeHtml(key)}" aria-label="${encodeHtml(uiLocale.tr('Select {noun} {id}', {noun: uiLocale.t(config.singular), id: key}))}"${selected ? ' checked' : ''}></label>`
  }

  function dataRecordCardContext(context, row, config, listState) {
    const key = String(row[config.key])
    return {
      key,
      selected: listState.selected.has(key),
      model: dataRecordCardModel(context, row),
    }
  }

  function renderSnapshotCardHeader(context, row, config, card) {
    const avatar =
      context === 'customer'
        ? renderCustomerAvatar(row, {encodeHtml})
        : `<span class="data-record-avatar grid size-9 flex-none place-items-center rounded-full bg-[var(--line-2)] text-small font-bold text-ink [body.density-compact_&]:size-[30px] [body.density-comfortable_&]:size-[42px]" aria-hidden="true">${card.model.avatar}</span>`
    const wholeIdentity = context === 'invoice'
    const headerLayout = wholeIdentity
      ? ' @max-[21rem]/invoice-card:flex-wrap @max-[21rem]/invoice-card:[&>.badge]:ms-auto'
      : ''
    const identityLayout = wholeIdentity
      ? ' [&_strong]:whitespace-normal! [&_span]:whitespace-normal! [&_strong]:wrap-anywhere [&_span]:wrap-anywhere @max-[21rem]/invoice-card:order-1 @max-[21rem]/invoice-card:basis-full'
      : ''
    return `<header class="data-record-card-header flex min-w-0 items-center gap-2 [body.density-compact_&]:gap-1.5 [body.density-comfortable_&]:gap-3${headerLayout}">${dataRecordCardSelectMarkup(config, card.key, card.selected)}${avatar}<button class="${DATA_RECORD_CARD_IDENTITY_CLASS} [body.density-compact_&]:gap-1.5 [body.density-comfortable_&]:gap-3 [body.density-compact_&_[&_strong]]:text-body${identityLayout}" type="button" data-list-open-record="${encodeHtml(card.key)}" aria-label="${encodeHtml(uiLocale.tr('Open {noun} {id}', {noun: uiLocale.t(config.singular), id: card.key}))}"><div><strong>${encodeHtml(card.model.title)}</strong><span>${encodeHtml(card.model.subtitle)}</span></div></button>${card.model.badge}</header>`
  }

  function dataRecordActionButton(action, icon, label) {
    const text = uiLocale.t(label)
    return `<button type="button" class="data-toolbar-button ${DATA_TOOLBAR_BUTTON_CLASS} min-w-0 overflow-hidden touch:min-h-11" data-list-row-action="${action}" title="${encodeHtml(text)}">${dataListIcon(icon)}<span class="data-toolbar-button-label truncate">${encodeHtml(text)}</span></button>`
  }

  function renderContextCardActions(context) {
    const actions =
      context === 'invoice'
        ? [
            ['print', 'i-print', 'Print'],
            ['documents-flow', 'i-flow', 'Documents flow'],
          ]
        : context === 'customer'
          ? [
              ['modify', 'i-edit', 'Modify'],
              ['accounts-movement', 'i-flow', 'Accounts movement'],
            ]
          : [
              ['view-hierarchy', 'i-flow', 'View hierarchy'],
              ['modify', 'i-edit', 'Modify'],
            ]
    return actions.map(action => dataRecordActionButton(...action)).join('')
  }

  function renderCardFooterEndActions(context, row, config) {
    return `<div class="data-record-card-footer-end ms-auto flex flex-none items-center gap-0.5 touch:[&_summary]:min-h-11 touch:[&_summary]:w-11">${renderOperationsOverflowActions(context, row, config)}</div>`
  }

  function renderOperationsOverflowActions(context, row, config) {
    const quickView = `<button type="button" role="menuitem" data-list-row-action="quick-view">${dataListIcon('i-panel')} Open in Adaptive view</button>`
    const display = `<button type="button" role="menuitem" data-list-row-action="display">${dataListIcon('i-external')} Display</button>`
    const deleteAction = `<button class="text-danger" type="button" role="menuitem" data-list-row-action="delete">${dataListIcon('i-trash')} Delete</button>`
    const statusAction = row.active
      ? `<button class="text-danger" type="button" role="menuitem" data-list-row-action="change-status">${dataListIcon('i-archive')} Deactivate</button>`
      : `<button type="button" role="menuitem" data-list-row-action="change-status">${dataListIcon('i-check')} Activate</button>`
    const actions =
      context === 'invoice'
        ? `${quickView}${display}<button type="button" role="menuitem" data-list-row-action="modify">${dataListIcon('i-edit')} Modify</button><button type="button" role="menuitem" data-list-row-action="user-log">${dataListIcon('i-user')} User log</button><div class="data-menu-separator"></div>${deleteAction}`
        : `${quickView}${display}${statusAction}<div class="data-menu-separator"></div>${deleteAction}`
    return renderSharedDataListRowActionMenu(
      config,
      String(row[config.key]),
      actions,
      '',
      getSharedViewDeps()
    )
  }

  function renderInvoiceSnapshotCard(row, config, listState) {
    const card = dataRecordCardContext('invoice', row, config, listState)
    return `<article class="${DATA_RECORD_CARD_CLASS} data-record-card-invoice @container/invoice-card grid-cols-[minmax(0,1fr)]" role="listitem" data-list-row-key="${encodeHtml(card.key)}" aria-selected="${card.selected}">${renderSnapshotCardHeader('invoice', row, config, card)}<div class="data-record-card-snapshot grid grid-cols-[minmax(0,1fr)_auto] items-end gap-5 @max-[16rem]/invoice-card:grid-cols-[minmax(0,1fr)] @max-[16rem]/invoice-card:gap-2 rounded-md bg-[var(--line-2)] px-3 py-3 [&>div]:min-w-0 [&_small]:block [&_small]:text-small [&_small]:text-muted [&_span]:block [&_span]:text-small [&_span]:text-muted"><div><span>Customer</span><strong class="my-0.5! block truncate text-body text-ink">${encodeHtml(row.custName)}</strong><small>${encodeHtml(row.custNo)}</small></div><div class="data-record-card-snapshot-value text-end @max-[16rem]/invoice-card:text-start"><span>Total</span><strong class="my-0.5! block truncate text-card-title text-accent">${encodeHtml(row.currency)} ${encodeHtml(row.total)}</strong></div></div><dl class="data-record-card-meta m-0! grid grid-cols-2 gap-x-3 gap-y-2">${[
      ['Document date', row.date],
      ['Payment', row.pay],
      ['Sub-type', row.subtype],
    ]
      .map(dataRecordCardFactMarkup)
      .join(
        ''
      )}</dl><footer class="data-record-card-operations-actions flex flex-wrap items-center gap-1.5 border-t border-line pt-2">${renderContextCardActions('invoice')}${renderCardFooterEndActions('invoice', row, config)}</footer></article>`
  }

  function renderCustomerSnapshotCard(row, config, listState) {
    const card = dataRecordCardContext('customer', row, config, listState)
    return `<article class="${DATA_RECORD_CARD_CLASS} data-record-card-customer" role="listitem" data-list-row-key="${encodeHtml(card.key)}" aria-selected="${card.selected}">${renderSnapshotCardHeader('customer', row, config, card)}<div class="data-record-card-snapshot grid grid-cols-[minmax(0,1fr)_auto] items-end gap-5 rounded-md bg-[var(--line-2)] px-3 py-3 [&>div]:min-w-0 [&_small]:block [&_small]:text-small [&_small]:text-muted [&_span]:block [&_span]:text-small [&_span]:text-muted"><div><span>Customer profile</span><strong class="my-0.5! block truncate text-body text-ink">${encodeHtml(row.customerType)} customer</strong><small>${encodeHtml(row.customerGroup)} group</small></div><div class="data-record-card-snapshot-value data-record-card-snapshot-contact text-end"><span>Phone</span><strong class="my-0.5! block truncate text-subtitle text-ink">${encodeHtml(row.phone)}</strong></div></div><dl class="data-record-card-meta m-0! grid grid-cols-2 gap-x-3 gap-y-2">${[
      ['Operation unit', row.operationUnit],
      ['Account currency', row.currency],
      ['Location', row.country],
    ]
      .map(dataRecordCardFactMarkup)
      .join(
        ''
      )}</dl><footer class="data-record-card-operations-actions flex flex-nowrap items-center gap-1.5 border-t border-line pt-2">${renderContextCardActions('customer')}${renderCardFooterEndActions('customer', row, config)}</footer></article>`
  }

  function renderGeoSnapshotCard(row, config, listState) {
    const card = dataRecordCardContext('geo', row, config, listState)
    return `<article class="${DATA_RECORD_CARD_CLASS} data-record-card-geo" role="listitem" data-list-row-key="${encodeHtml(card.key)}" aria-selected="${card.selected}">${renderSnapshotCardHeader('geo', row, config, card)}<div class="data-record-card-hierarchy grid gap-1 rounded-md bg-[var(--line-2)] px-3 py-3 [&_span]:text-small [&_span]:text-muted [&_strong]:text-dense [&_strong]:leading-[1.4] [&_strong]:text-ink"><span>Hierarchy path</span><strong>${encodeHtml(card.model.factMap.hierarchy[1])}</strong></div><div class="data-record-card-classification grid grid-cols-3 gap-2 [&_span]:text-small [&_span]:text-muted [&_strong]:mt-0.5! [&_strong]:block [&_strong]:truncate [&_strong]:text-dense"><div><span>Type</span><strong>${encodeHtml(row.type)}</strong></div><div><span>Level</span><strong>${encodeHtml(row.level)}</strong></div><div><span>Code</span><strong>${encodeHtml(row.code)}</strong></div></div><dl class="data-record-card-meta m-0! grid grid-cols-2 gap-x-3 gap-y-2">${dataRecordCardFactMarkup(['Remarks', row.remarks || 'No remarks'])}</dl><footer class="data-record-card-operations-actions flex flex-nowrap items-center gap-1.5 border-t border-line pt-2">${renderContextCardActions('geo')}${renderCardFooterEndActions('geo', row, config)}</footer></article>`
  }

  function renderNotificationCard(row, config, listState) {
    const key = String(row[config.key])
    const icon = row.icon || 'i-bell'
    return `<article class="${DATA_RECORD_CARD_CLASS} data-record-card-notification" role="listitem" data-list-row-key="${encodeHtml(key)}" aria-selected="${listState.selected.has(key)}">
      <header class="data-record-card-header flex min-w-0 items-center gap-2">
        ${dataRecordCardSelectMarkup(config, key, listState.selected.has(key))}
        <span class="data-record-avatar grid size-9 flex-none place-items-center rounded-full bg-[var(--line-2)] text-ink" aria-hidden="true">${dataListIcon(icon, 16)}</span>
        <button class="${DATA_RECORD_CARD_IDENTITY_CLASS}${row.unread ? ' [&_strong]:text-accent!' : ' is-read [&_strong]:text-muted!'}" type="button" data-list-open-record="${encodeHtml(key)}" aria-label="${encodeHtml(uiLocale.tr(row.unread ? 'Unread. Open notification: {subject}' : 'Open notification: {subject}', {subject: row.what}))}">
          <div><strong class="${row.unread ? 'text-accent font-semibold' : 'text-muted font-medium'}" data-state-indicator>${row.unread ? `<span class="sr-only">${encodeHtml(uiLocale.t('Unread'))}: </span>` : ''}${encodeHtml(row.what)}</strong><span>${encodeHtml(row.who)}</span></div>
        </button>
        <span class="ms-auto flex-none self-start">${notificationActionButtons(row)}</span>
      </header>
      <dl class="data-record-card-meta m-0! grid grid-cols-2 gap-x-3 gap-y-2">
        ${dataRecordCardFactMarkup([uiLocale.t('Received'), uiLocale.t(row.time)])}
        ${dataRecordCardFactMarkup([uiLocale.t('Source'), uiLocale.t(row.source || 'Sales')])}
      </dl>
    </article>`
  }

  function renderDataRecordCard(context, row, config, listState) {
    if (context === 'customer') return renderCustomerSnapshotCard(row, config, listState)
    if (context === 'geo') return renderGeoSnapshotCard(row, config, listState)
    if (context === 'notifications') return renderNotificationCard(row, config, listState)
    if (context === 'pos')
      return renderPosPointCard(row, {
        dataListIcon,
        cardClass: DATA_RECORD_CARD_CLASS,
        identityClass: DATA_RECORD_CARD_IDENTITY_CLASS,
      })
    if (context === 'posOrders')
      return renderPosOrderCard(row, {
        dataListIcon,
        cardClass: DATA_RECORD_CARD_CLASS,
        identityClass: DATA_RECORD_CARD_IDENTITY_CLASS,
      })
    // The Chef display builds its own cards: their buttons advance the order (pages/pos/kitchen.js).
    if (context === 'kitchen' || context === 'posWaiter') return row.cardHtml
    if (context === 'deliveryOrders')
      return renderDeliveryOrderCard(row, {dataListIcon, cardClass: DATA_RECORD_CARD_CLASS, identityClass: DATA_RECORD_CARD_IDENTITY_CLASS})
    if (context === 'posRefunds')
      return renderPosRefundCard(row, {cardClass: DATA_RECORD_CARD_CLASS, identityClass: DATA_RECORD_CARD_IDENTITY_CLASS})
    if (context === 'posReturns')
      return renderPosReturnCard(row, {cardClass: DATA_RECORD_CARD_CLASS, identityClass: DATA_RECORD_CARD_IDENTITY_CLASS})
    if (context === 'posCashReceipts' || context === 'posCashPayments')
      return renderPosCashCard(row, {cardClass: DATA_RECORD_CARD_CLASS, identityClass: DATA_RECORD_CARD_IDENTITY_CLASS})
    if (context === 'posReservations')
      return renderPosReservationCard(row, {dataListIcon, cardClass: DATA_RECORD_CARD_CLASS, identityClass: DATA_RECORD_CARD_IDENTITY_CLASS})
    if (context === 'posClearance') {
      const deps = getSharedViewDeps()
      const overflow = row.status === 'waiting'
        ? renderSharedDataListRowActionMenu(config, row.id, deps.rowMenuItems(context, {
            ...row,
            menu: row.menu.filter(item => item.command === 'details' || item.command === 'correct'),
          }, 'cards'), context, deps)
        : ''
      return renderPosClearanceCard(row, {cardClass: DATA_RECORD_CARD_CLASS, identityClass: DATA_RECORD_CARD_IDENTITY_CLASS, overflow})
    }
    if (context === 'posInvoices')
      return renderPosInvoiceCard(row, {cardClass: DATA_RECORD_CARD_CLASS, identityClass: DATA_RECORD_CARD_IDENTITY_CLASS})
    return renderInvoiceSnapshotCard(row, config, listState)
  }

  return {invoiceStatusBadge, dataRecordCardModel, renderDataRecordCard}
}
