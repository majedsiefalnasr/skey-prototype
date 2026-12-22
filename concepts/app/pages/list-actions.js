import {CUSTOMER_SECTIONS} from '../prototype/fixtures/customers.js'
import {GEO_ROWS} from '../prototype/fixtures/geography.js'
import {DATA_LIST_CONFIG} from '../components/data-list/columns.js'
import {invoiceHeaderFromRow, statusKeyFromLabel} from '../prototype/fixtures/invoices.js'

/** Owns page list actions state and its DOM bindings. */
const posRowActions = context => () => ({
  openRecord: () => false,
  newRecord: () => {},
  run: (command, [key]) => {
    document.dispatchEvent(new CustomEvent('pos:row-action', {detail: {context, command, key}}))
    return true
  },
})

// Records with read-only details: a double-click opens them, as the row menu's
// Details does. Paying, correcting and approving stay explicit commands.
const posDetailsActions = context => () => ({
  ...posRowActions(context)(),
  openRecord: key => {
    document.dispatchEvent(new CustomEvent('pos:row-action', {detail: {context, command: 'details', key}}))
    return true
  },
})

export function createPageListActions({getShowContentView, getState, applyState, applyMode, openGeoRecord, applyDataListToolbarCommand, getCustomers, getPeople, invoiceListStatistics, customerListStatistics, geoListStatistics, dataRecordCardModel, moveInvoiceKanbanCard} = {}) {
  function openNewDataListRecord(context) {
    if (context === 'customer') {
      openCustomerRecord(null, 'create')
      return
    }
    if (context === 'geo') {
      openGeoRecord(GEO_ROWS[0]?.code, 'create')
      return
    }
    document.getElementById('mode').value = 'create'
    getShowContentView()('record')
    applyMode('create')
  }

  function invoiceListActions() {
    return {
      openRecord: (key, mode) => {
        if (!openInvoiceRecord(key)) return false
        // Opening a locked row in Edit must not silently turn it into Open.
        if (mode === 'edit' && ['posted', 'canceled', 'inactive'].includes(getState().status)) mode = 'view'
        const modeControl = document.getElementById('mode')
        if (modeControl) {
          modeControl.value = mode === 'view' ? 'record' : mode
          modeControl.dispatchEvent(new Event('change', {bubbles: true}))
        }
        return true
      },
      newRecord: () => openNewDataListRecord('invoice'),
      run: (command, keys, extra) => {
        if (command === 'move-kanban') {
          moveInvoiceKanbanCard('invoice', keys[0], extra.toStatus)
          return true
        }
        return applyDataListToolbarCommand('invoice', command, keys[0])
      },
      cardModel: row => dataRecordCardModel('invoice', row),
      statistics: invoiceListStatistics,
    }
  }

  function customerListActions() {
    return {
      openRecord: (key, mode) => openCustomerRecord(key, mode),
      newRecord: () => openNewDataListRecord('customer'),
      run: (command, keys) => applyDataListToolbarCommand('customer', command, keys[0]),
      cardModel: row => dataRecordCardModel('customer', row),
      statistics: customerListStatistics,
    }
  }

  function geoListActions() {
    return {
      openRecord: (key, mode) => openGeoRecord(key, mode),
      newRecord: () => openNewDataListRecord('geo'),
      run: (command, keys) => applyDataListToolbarCommand('geo', command, keys[0]),
      cardModel: row => dataRecordCardModel('geo', row),
      statistics: geoListStatistics,
    }
  }

  // Screen Parameters rows have no detail record, no create-new, and no
  // row-level commands (columns.js's `noRowActions: true` already keeps
  // the shared list from rendering anything that would call these) — kept
  // as no-ops rather than omitted so this context's shape still satisfies
  // whatever generically calls actions[context].<method>() (e.g. a stray
  // click bypassing the suppressed row-actions cell).
  // The right-click menu (`contextMenu` in components/data-list/columns.js) presses the row's own button.
  function orgSessionListActions() {
    return {
      openRecord: () => {},
      newRecord: () => {},
      run: (command, [key]) => {
        const buttons = document.querySelectorAll(`[data-organization-session-action="${command}"]`)
        const button = [...buttons].find(candidate => candidate.dataset.sessionId === String(key))
        button?.click()
        return Boolean(button)
      },
    }
  }

  function screenParametersListActions() {
    return {
      openRecord: () => {},
      newRecord: () => {},
      run: () => false,
    }
  }

  const dataListActionFactories = {
    invoice: invoiceListActions,
    customer: customerListActions,
    geo: geoListActions,
    screenParameters: screenParametersListActions,
    // Journal Entry lines are the same shape (no detail record, no
    // create-new, no row-level commands) as Screen Parameters.
    journal: screenParametersListActions,
    notificationDetail: screenParametersListActions,
    notifications: () => ({
      openRecord: key => {
        document.dispatchEvent(new CustomEvent('notifications:open', {detail: {id: key}}))
        return true
      },
      newRecord: () => {},
      // Row-menu commands (`contextMenu`) and bulk selection commands (`selectionActions`).
      run: (command, keys) => {
        if (['mark-read', 'mark-unread'].includes(command)) {
          document.dispatchEvent(new CustomEvent('notifications:bulk-action', {detail: {command, keys}}))
          return true
        }
        document.dispatchEvent(new CustomEvent('notifications:row-action', {detail: {command, key: keys[0]}}))
        return true
      },
    }),
    // A POS point opens its order screen (pages/pos), not a record.
    pos: () => ({
      openRecord: key => {
        document.dispatchEvent(new CustomEvent('pos:open-point', {detail: {id: key}}))
        return true
      },
      newRecord: () => {},
      // The right-click menu's commands (see `contextMenu` in components/data-list/columns.js).
      run: posRowActions('pos')().run,
    }),
    // A POS order opens on the order screen, or its paid bill.
    posOrders: () => ({
      openRecord: key => {
        document.dispatchEvent(new CustomEvent('pos:open-order', {detail: {id: key}}))
        return true
      },
      newRecord: () => {},
      // Dragging a card between statuses: pages/pos/pos.js answers both.
      canMove: (key, toStatus) => {
        const detail = {key, toStatus, allowed: false}
        document.dispatchEvent(new CustomEvent('pos:order-move-check', {detail}))
        return detail.allowed
      },
      run: (command, [key], {toStatus} = {}) => {
        if (command === 'open') return posRowActions('posOrders')().run(command, [key])
        if (command !== 'move-kanban') return false
        document.dispatchEvent(new CustomEvent('pos:order-move', {detail: {key, toStatus}}))
        return true
      },
    }),
    // These POS records have nothing to open. Their card buttons and row menu are
    // worked by their own page (pages/pos), which hears `pos:row-action`.
    kitchen: posRowActions('kitchen'),
    posWaiter: posRowActions('posWaiter'),
    deliveryOrders: posRowActions('deliveryOrders'),
    posInvoices: posDetailsActions('posInvoices'),
    posReservations: posRowActions('posReservations'),
    posClearance: posDetailsActions('posClearance'),
    posReturns: posDetailsActions('posReturns'),
    posCashReceipts: posDetailsActions('posCashReceipts'),
    posCashPayments: posDetailsActions('posCashPayments'),
    // A deferred refund is paid only by its explicit card or row action.
    posRefunds: () => ({
      ...posDetailsActions('posRefunds')(),
      run: (command, [key]) => {
        if (command !== 'pay') return posRowActions('posRefunds')().run(command, [key])
        document.dispatchEvent(new CustomEvent('pos:pay-refund', {detail: {id: key}}))
        return true
      },
    }),
    // Organization Center's 5 contexts are the same shape too — their
    // Revoke/Terminate actions are cell content (renderers.js), not
    // engine-native row actions, so nothing here needs to do anything.
    orgUsers: screenParametersListActions,
    orgAppSessions: orgSessionListActions,
    orgDbSessions: orgSessionListActions,
    orgAudit: screenParametersListActions,
    orgStaff: screenParametersListActions,
  }

  const dataListActions = Object.fromEntries(
    Object.keys(DATA_LIST_CONFIG).map(context => [context, context === 'people' ? {
      openRecord: (id, mode) => getPeople().openPerson(id, {edit: mode === 'edit'}),
      deleteRecords: keys => getPeople().deleteRecords(keys),
    } : dataListActionFactories[context]()])
  )

  function openCustomerRecord(customerNo, mode) {
    getCustomers().recordPage.openRecord(customerNo, mode, {CUSTOMER_SECTIONS})
    getShowContentView()('customer-record')
  }

  function openInvoiceRecord(no) {
    const row = DATA_LIST_CONFIG.invoice.rows.find(row => String(row.no) === String(no))
    const status = row && statusKeyFromLabel(row.status)
    if (!status) return false
    const state = getState()
    state.docNo = String(row.no)
    state.docSeq = row.seq
    state.sourceInvoiceNo = String(row.no)
    state.status = status
    /* the row's own header fields and payment type; the #pay control still overrides afterwards */
    state.header = invoiceHeaderFromRow(row)
    state.pay = row.pay.toLowerCase()
    document.getElementById('st').value = state.status
    document.getElementById('pay').value = state.pay
    getShowContentView()('record')
    applyState()
    return true
  }

  return {openNewDataListRecord, dataListActions, openCustomerRecord}
}
