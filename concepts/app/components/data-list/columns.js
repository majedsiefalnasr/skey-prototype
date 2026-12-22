// Data-list column configuration and responsive-width calculation — moved
// verbatim (unmodified bodies) out of concepts/app/legacy-app.js as part of
// Task 5. DATA_LIST_CONFIG is the baseline's single source of truth for
// every list surface's columns/filters/filterFields (baseline range
// .baseline/concepts/app-shell.html:21069-21275, DATA_LIST_CONFIG +
// DATA_LIST_STATISTICS_CONCEPT_OPTIONS); DATA_LIST_RESPONSIVE_WIDTH +
// responsiveDataListColumns are the column-calculation functions named in
// the brief (baseline range 23532-23588).
//
// responsiveDataListColumns(context, width, listState) already took
// `listState` as an explicit parameter in the original — this module's
// version is unchanged in that respect; only `DATA_LIST_CONFIG[context]`
// (module-local here, not a legacy-app.js global) is looked up internally.
//
// pages/customers/customers.js re-exports DATA_LIST_CONFIG.customer as
// `customerConfig` (configuration only, per the brief — full customer page
// extraction is Task 7).

import {POS_CASH_REASONS, POS_DRIVERS, POS_FLOORS, POS_RETURN_REASONS, POS_RETURN_STATES} from '../../prototype/fixtures/pos.js'
import {LIST_ROWS} from '../../prototype/fixtures/invoices.js'
import {CUSTOMER_ROWS} from '../../prototype/fixtures/customers.js'
import {GEO_ROWS} from '../../prototype/fixtures/geography.js'
import {SCREEN_PARAMETER_ROWS} from '../../prototype/fixtures/screen-parameters.js'
import {JOURNAL_ENTRY_ROWS} from '../../prototype/fixtures/journal-entry.js'

// Organization Center's 5 table contexts (orgUsers/orgAppSessions/
// orgDbSessions/orgAudit/orgStaff, defined below) start with an empty
// `rows` array — unlike every context above, whose fixture is static and
// fixed for the module's lifetime, Organization's rows are role-scoped
// and mutate at runtime (session revoke/terminate). The real row set is
// supplied via the model's setRows(rows) (model.js) before each
// activate()/render(), called from concepts/app/pages/organization/
// organization.js's own render cycle — this array is only ever the
// pre-first-render placeholder.

// On phones the fixed, percentage-width layout squeezed every column to a
// few letters. Below sm these tables take their natural width and scroll
// sideways inside the list, as Customers does; desktop keeps its layout.
const ORG_TABLE_PHONE_CLASS = 'max-sm:[table-layout:auto]! max-sm:w-max! max-sm:min-w-full! max-sm:[&_col]:w-auto!'

const cashMovementColumns = [
  {key: 'amount', label: 'Amount'},
  {key: 'reason', label: 'Reason'},
  {key: 'point', label: 'POS point'},
  {key: 'cashier', label: 'Cashier'},
  {key: 'recorded', label: 'Recorded on'},
  {key: 'note', label: 'Note'},
]
const cashMovementFilterFields = [
  {key: 'point', label: 'POS point', icon: 'i-doc', type: 'text'},
  {key: 'cashier', label: 'Cashier', icon: 'i-user', type: 'text'},
]
const cashReasonFilters = type => [
  {key: 'all', label: 'All', icon: 'i-grid'},
  ...POS_CASH_REASONS[type].map(reason => ({key: reason.id, label: reason.label, icon: 'i-cash'})),
]

export const DATA_LIST_CONFIG = {
  people: {
    noStatistics: true,
    label: 'people', singular: 'person', key: 'id', rows: [],
    hideToolbar: true, scrollOverflow: true,
    tableClass: 'min-w-[930px] [&_th[data-col=nameEn]]:min-w-[210px]',
    columns: [{key: 'avatar', label: 'Photo', sortable: false, groupable: false}, {key: 'nameEn', label: 'Name'}, {key: 'company', label: 'Company'}, {key: 'phone', label: 'Mobile / phone'}, {key: 'email', label: 'Email'}, {key: 'lifecycle', label: 'Status'}],
    filters: [{key: 'all', label: 'All people', icon: 'i-user'}],
    filterFields: [],
  },
  invoice: {
    label: 'invoices',
    singular: 'invoice',
    key: 'no',
    rows: LIST_ROWS,
    supportsKanban: true,
    /* group tags the field for Adaptive view's sectioned layout
       (Document / Customer / Financials / Audit trail) — purely a
       presentation hint, unrelated to table-column visibility. */
    columns: [
      {key: 'seq', label: 'Doc. Sequence', group: 'document'},
      {key: 'no', label: 'Doc No.', group: 'document'},
      {key: 'status', label: 'Invoice Status', group: 'document'},
      {
        key: 'date',
        label: 'Doc Date',
        plottable: true,
        valueType: 'date',
        group: 'document',
      },
      {
        key: 'dueDate',
        label: 'Due Date',
        plottable: true,
        valueType: 'date',
        group: 'document',
      },
      {key: 'subtype', label: 'Doc Sub-type Name', group: 'document'},
      {key: 'poRef', label: 'PO Reference', group: 'document'},
      {key: 'custNo', label: 'Customer No.', group: 'customer'},
      {key: 'custName', label: 'Customer Name', group: 'customer'},
      {key: 'branch', label: 'Branch', group: 'customer'},
      {key: 'pay', label: 'Payment method', group: 'financials'},
      {key: 'currency', label: 'Currency', group: 'financials'},
      {key: 'priceList', label: 'Price List', group: 'financials'},
      {
        key: 'taxAmount',
        label: 'Tax Amount',
        plottable: true,
        valueType: 'number',
        group: 'financials',
      },
      {
        key: 'discount',
        label: 'Discount',
        plottable: true,
        valueType: 'number',
        group: 'financials',
      },
      {
        key: 'total',
        label: 'Net Total',
        plottable: true,
        valueType: 'number',
        group: 'financials',
      },
      {key: 'salesRep', label: 'Sales Rep', group: 'audit'},
      {key: 'warehouse', label: 'Warehouse', group: 'audit'},
      {key: 'createdBy', label: 'Created By', group: 'audit'},
      {
        key: 'modifiedAt',
        label: 'Last Modified',
        plottable: true,
        valueType: 'date',
        group: 'audit',
      },
    ],
    filters: [
      {key: 'all', label: 'All invoices', icon: 'i-eye'},
      {key: 'cash', label: 'Cash invoices', icon: 'i-doc'},
      {key: 'credit', label: 'Credit invoices', icon: 'i-doc'},
      {key: 'recent', label: 'Recent invoices', icon: 'i-clock'},
    ],
    filterFields: [
      {key: 'no', label: 'Doc No.', icon: 'i-doc', type: 'text'},
      {key: 'custName', label: 'Customer', icon: 'i-user', type: 'text'},
      {
        key: 'pay',
        label: 'Payment method',
        icon: 'i-panel',
        type: 'select',
        options: ['Cash', 'Credit'],
      },
      {
        key: 'date',
        label: 'Doc date',
        icon: 'i-clock',
        type: 'date',
      },
      {
        key: 'subtype',
        label: 'Doc Sub-type',
        icon: 'i-doc',
        type: 'select',
        options: ['عام'],
      },
    ],
  },
  customer: {
    label: 'customers',
    singular: 'customer',
    key: 'customerNo',
    rows: CUSTOMER_ROWS,
    supportsActivateDeactivate: true,
    columns: [
      {key: 'avatar', label: 'Photo', sortable: false, groupable: false},
      {key: 'customerNo', label: 'Customer No.'},
      {key: 'customerName', label: 'Customer Name'},
      {key: 'operationUnit', label: 'Operation Unit'},
      {key: 'customerType', label: 'Customer Type'},
      {key: 'customerGroup', label: 'Customer Group'},
      {key: 'currency', label: 'Currency'},
      {key: 'country', label: 'Country'},
      {key: 'phone', label: 'Phone'},
      {key: 'active', label: 'Active status'},
    ],
    filters: [
      {key: 'all', label: 'All customers', icon: 'i-eye'},
      {key: 'active', label: 'Active customers', icon: 'i-check'},
      {key: 'inactive', label: 'Inactive customers', icon: 'i-archive'},
      {key: 'retail', label: 'Retail customers', icon: 'i-user'},
    ],
    filterFields: [
      {key: 'customerNo', label: 'Customer No.', icon: 'i-doc', type: 'text'},
      {key: 'customerName', label: 'Customer Name', icon: 'i-user', type: 'text'},
      {
        key: 'customerType',
        label: 'Customer Type',
        icon: 'i-panel',
        type: 'select',
        options: ['Retail', 'Wholesale'],
      },
      {
        key: 'customerGroup',
        label: 'Customer Group',
        icon: 'i-grid',
        type: 'select',
        options: ['General', 'Local'],
      },
      {key: 'country', label: 'Country', icon: 'i-grid', type: 'text'},
      {
        key: 'active',
        label: 'Active status',
        icon: 'i-check',
        type: 'select',
        options: [
          {value: 'true', label: 'Active'},
          {value: 'false', label: 'Inactive'},
        ],
      },
    ],
  },
  geo: {
    label: 'locations',
    singular: 'location',
    key: 'code',
    rows: GEO_ROWS,
    supportsActivateDeactivate: true,
    columns: [
      {key: 'code', label: 'Location Code'},
      {key: 'name', label: 'Location Name'},
      {key: 'parent', label: 'Parent Location'},
      {key: 'type', label: 'Type'},
      {key: 'level', label: 'Level', plottable: true, valueType: 'number'},
      {key: 'active', label: 'Active status'},
      {key: 'remarks', label: 'Remarks'},
    ],
    filters: [
      {key: 'all', label: 'All locations', icon: 'i-eye'},
      {key: 'active', label: 'Active locations', icon: 'i-check'},
      {key: 'root', label: 'Root locations', icon: 'i-flow'},
      {key: 'inactive', label: 'Inactive locations', icon: 'i-archive'},
    ],
    filterFields: [
      {key: 'code', label: 'Location Code', icon: 'i-doc', type: 'text'},
      {key: 'name', label: 'Location Name', icon: 'i-flow', type: 'text'},
      {key: 'parent', label: 'Parent Location', icon: 'i-flow', type: 'text'},
      {
        key: 'type',
        label: 'Type',
        icon: 'i-grid',
        type: 'select',
        options: ['Country', 'Governorate', 'City', 'District'],
      },
      {
        key: 'level',
        label: 'Level',
        icon: 'i-panel',
        type: 'select',
        options: ['1', '2', '3'],
      },
      {
        key: 'active',
        label: 'Active status',
        icon: 'i-check',
        type: 'select',
        options: [
          {value: 'true', label: 'Active'},
          {value: 'false', label: 'Inactive'},
        ],
      },
    ],
  },
  // Screen Parameters — a plain reference table shared by every record
  // page's "Screen Parameters" dialog (Sales Invoice, Customer,
  // Geographical Structure), given the same real data-list Filter/Search/
  // Columns/sort/pagination UX every list page uses. Unlike the other
  // three contexts, rows carry no detail record, no delete, and no status
  // — `noRowActions: true` is this config's own flag (read by
  // views.js/list.js) that drops the select-all checkbox and the
  // row-actions "..." column, since neither has anything to act on here.
  screenParameters: {
    label: 'parameters',
    singular: 'parameter',
    key: 'name',
    rows: SCREEN_PARAMETER_ROWS,
    noRowActions: true,
    columns: [
      {key: 'name', label: 'Parameter Name'},
      {key: 'value', label: 'Value'},
      {key: 'type', label: 'Type'},
    ],
    filters: [{key: 'all', label: 'All parameters', icon: 'i-sliders'}],
    filterFields: [
      {key: 'name', label: 'Parameter Name', icon: 'i-doc', type: 'text'},
      {key: 'value', label: 'Value', icon: 'i-check', type: 'text'},
      {
        key: 'type',
        label: 'Type',
        icon: 'i-grid',
        type: 'select',
        options: ['General Parameters', 'Transactions Privileges'],
      },
    ],
  },
  // Journal Entry — the invoice record's own "Display Journal Entry"
  // dialog (pages/invoices/record-dialogs.html). Same real data-list
  // Filter/Search/Columns/sort/pagination UX and `noRowActions: true` as
  // Screen Parameters (no detail record, no delete). The Debit/Credit/
  // Local Debit/Local Credit totals + Balanced badge the real screen shows
  // live below the table, computed from the full row set — not through
  // this table's own render pipeline, which has no tfoot/totals concept
  // (screen-parameters.js's sibling, journal-entry.js, renders that strip).
  journal: {
    label: 'lines',
    singular: 'line',
    key: 'accCode',
    rows: JOURNAL_ENTRY_ROWS,
    noRowActions: true,
    // Opt out of list.js's percentage colgroup + `[table-layout:fixed]`:
    // the journal table lays out naturally and scrolls horizontally inside
    // the dialog's `.dbody` (record-dialogs.html) instead of squeezing
    // its 11 columns into the dialog width.
    scrollOverflow: true,
    columns: [
      {key: 'accCode', label: 'Acc. Code'},
      {key: 'detailAcc', label: 'Detail Acc.'},
      {key: 'accName', label: 'Acc. Name'},
      {key: 'currency', label: 'Currency'},
      {key: 'debit', label: 'Debit', plottable: true, valueType: 'number'},
      {key: 'credit', label: 'Credit', plottable: true, valueType: 'number'},
      {key: 'localDebit', label: 'Local Debit', plottable: true, valueType: 'number'},
      {key: 'localCredit', label: 'Local Credit', plottable: true, valueType: 'number'},
      {key: 'statement', label: 'Statement'},
      {key: 'costCenter', label: 'Cost Center No.'},
      {key: 'subLedger2', label: 'Sub Ledger2 No.'},
    ],
    filters: [{key: 'all', label: 'All lines', icon: 'i-doc'}],
    filterFields: [
      {key: 'accCode', label: 'Acc. Code', icon: 'i-doc', type: 'text'},
      {key: 'accName', label: 'Acc. Name', icon: 'i-doc', type: 'text'},
      {key: 'currency', label: 'Currency', icon: 'i-grid', type: 'select', options: ['EGP']},
      {key: 'statement', label: 'Statement', icon: 'i-doc', type: 'text'},
    ],
  },
  // Organization Center's 5 table sections — same real data-list Filter/
  // Search/Columns/sort/pagination UX as Journal Entry/Screen Parameters
  // above (`noRowActions: true`, no detail record, no delete). Their rows
  // are dynamic (see the empty-array comment above this object) and their
  // Revoke/Terminate row actions render as ordinary cell content in the
  // "State" column via renderers.js's renderDataListCell, rather than as
  // engine-native row actions — noRowActions:true tables have no actions
  // column at all (views.js), so the action button lives inside the last
  // visible column's cell instead, the same technique invoices.js already
  // uses for its own interactive cell content (e.g. the record-link
  // button and invoiceStatusBadge).
  orgUsers: {
    noStatistics: true,
    label: 'accounts',
    singular: 'account',
    key: 'id',
    rows: [],
    noRowActions: true,
    tableClass: ORG_TABLE_PHONE_CLASS,
    columns: [
      {key: 'name', label: 'User'},
      {key: 'role', label: 'Role'},
      {key: 'branch', label: 'Branch'},
      {key: 'status', label: 'Status'},
      {key: 'lastActive', label: 'Last active'},
      {key: 'mfa', label: 'MFA'},
    ],
    filters: [{key: 'all', label: 'All accounts', icon: 'i-user'}],
    filterFields: [
      {key: 'role', label: 'Role', icon: 'i-user', type: 'text'},
      {key: 'branch', label: 'Branch', icon: 'i-location', type: 'text'},
      {key: 'status', label: 'Status', icon: 'i-check', type: 'select', options: ['Active', 'Locked', 'Dormant']},
    ],
  },
  orgAppSessions: {
    noStatistics: true,
    label: 'sessions',
    singular: 'session',
    key: 'id',
    rows: [],
    noRowActions: true,
    contextMenu: true,
    tableClass: ORG_TABLE_PHONE_CLASS,
    columns: [
      {key: 'user', label: 'User'},
      {key: 'branch', label: 'Branch'},
      {key: 'device', label: 'Device and location'},
      {key: 'started', label: 'Started'},
      {key: 'lastActive', label: 'Last active'},
      {key: 'state', label: 'Session state'},
    ],
    filters: [{key: 'all', label: 'All sessions', icon: 'i-user'}],
    filterFields: [
      {key: 'user', label: 'User', icon: 'i-user', type: 'text'},
      {key: 'branch', label: 'Branch', icon: 'i-location', type: 'text'},
    ],
  },
  orgDbSessions: {
    noStatistics: true,
    label: 'sessions',
    singular: 'session',
    key: 'id',
    rows: [],
    noRowActions: true,
    contextMenu: true,
    tableClass: `${ORG_TABLE_PHONE_CLASS} [&_td[data-col=query]]:[unicode-bidi:plaintext] [[dir=rtl]_&_td[data-col=query]]:text-right`,
    columns: [
      {key: 'id', label: 'Session'},
      {key: 'workload', label: 'Workload'},
      {key: 'state', label: 'Session state'},
      {key: 'duration', label: 'Duration'},
      {key: 'query', label: 'Operation'},
      {key: 'blocking', label: 'Blocking'},
    ],
    filters: [{key: 'all', label: 'All sessions', icon: 'i-lock'}],
    filterFields: [
      {key: 'workload', label: 'Workload', icon: 'i-lock', type: 'text'},
      {key: 'state', label: 'Session state', icon: 'i-check', type: 'select', options: ['Running', 'Waiting', 'Sleeping']},
    ],
  },
  orgAudit: {
    noStatistics: true,
    label: 'events',
    singular: 'event',
    key: 'id',
    defaultSortKey: 'timestamp',
    defaultSortDirection: 'desc',
    rows: [],
    noRowActions: true,
    columns: [
      {key: 'timestamp', label: 'Date and time'},
      {key: 'actor', label: 'Actor'},
      {key: 'action', label: 'Activity'},
      {key: 'source', label: 'Source'},
      {key: 'result', label: 'Result'},
    ],
    filters: [{key: 'all', label: 'All events', icon: 'i-clock'}],
    filterFields: [
      {key: 'source', label: 'Source', icon: 'i-doc', type: 'text'},
      {key: 'result', label: 'Result', icon: 'i-check', type: 'select', options: ['Success', 'Denied', 'Partial']},
    ],
  },
  orgStaff: {
    noStatistics: true,
    label: 'staff',
    singular: 'staff member',
    key: 'id',
    rows: [],
    noRowActions: true,
    columns: [
      {key: 'name', label: 'Staff member'},
      {key: 'completed', label: 'Completed', plottable: true, valueType: 'number'},
      {key: 'pending', label: 'Pending', plottable: true, valueType: 'number'},
      {key: 'oldest', label: 'Oldest item'},
      {key: 'turnaround', label: 'Turnaround'},
      {key: 'rework', label: 'Rework'},
      {key: 'slaBreaches', label: 'SLA breaches', plottable: true, valueType: 'number'},
    ],
    filters: [{key: 'all', label: 'All staff', icon: 'i-user'}],
    filterFields: [
      {key: 'team', label: 'Team', icon: 'i-user', type: 'text'},
    ],
  },
  notifications: {
    noStatistics: true,
    label: 'notifications',
    singular: 'notification',
    key: 'id',
    rows: [],
    noRowActions: true,
    contextMenu: true,
    selectable: true,
    selectionActions: [
      {command: 'mark-read', label: 'Mark as read', icon: 'i-check', eligible: row => row.unread},
      {command: 'mark-unread', label: 'Mark as unread', icon: 'i-bell', eligible: row => !row.unread},
    ],
    tableClass: '[&_.data-row-select-cell_label]:max-w-full [&_td[data-col=what]]:[max-width:none] [&_td[data-col=actions]]:[text-overflow:clip] max-sm:[&_col:last-child]:w-[6.5rem]!',
    columns: [
      {key: 'what', label: 'Subject', cardPrimary: true},
      {key: 'source', label: 'Source'},
      {key: 'actions', label: 'Actions', width: 84, actionColumn: true},
    ],
    filters: [
      {key: 'all', label: 'All', icon: 'i-bell'},
      {key: 'unread', label: 'Unread', icon: 'i-bell'},
      {key: 'read', label: 'Read', icon: 'i-check'},
    ],
    filterFields: [
      {key: 'what', label: 'Subject', icon: 'i-doc', type: 'text'},
      {key: 'source', label: 'Source', icon: 'i-grid', type: 'select', options: ['Sales', 'Accounting', 'HR', 'Inventory']},
    ],
    cardTemplate: 'notification',
  },
  // Grid inside a notification popup. Columns and rows are swapped per
  // alert before activate (notifications.js), same as Journal Entry's
  // setRows — one instance, not a second table widget.
  notificationDetail: {
    label: 'records',
    singular: 'record',
    key: 'id',
    rows: [],
    noRowActions: true,
    scrollOverflow: true,
    columns: [{key: 'id', label: 'Id'}],
    filters: [{key: 'all', label: 'All', icon: 'i-doc'}],
    filterFields: [],
  },
  // Point of Sale points. Rows are set by pages/pos before each render
  // (the branch tab filters them), with display labels already
  // translated so search matches what the cashier reads.
  pos: {
    label: 'POS points',
    singular: 'POS point',
    key: 'id',
    rows: [],
    noRowActions: true, savedViews: true,
    // The table's "..." cell and right-click offer the row's `menu`; cards keep their own buttons.
    rowMenu: true,
    noStatistics: true,
    scrollOverflow: true,
    defaultView: 'cards',
    columns: [
      {key: 'name', label: 'POS point'},
      {key: 'branchLabel', label: 'Branch'},
      {key: 'statusLabel', label: 'Status'},
      {key: 'orderTypesLabel', label: 'Order types'},
      {key: 'cashier', label: 'Cashier'},
      {key: 'lastClosing', label: 'Last closing date'},
      {key: 'setupLabel', label: 'Setup'},
    ],
    filters: [
      {key: 'all', label: 'All statuses', icon: 'i-grid'},
      {key: 'available', label: 'Available', icon: 'i-check'},
      {key: 'mine', label: 'Your shift', icon: 'i-user'},
      {key: 'in-use', label: 'In use', icon: 'i-lock'},
      {key: 'closed', label: 'Closed', icon: 'i-x'},
    ],
    filterFields: [
      {key: 'name', label: 'POS point', icon: 'i-doc', type: 'text'},
      {key: 'cashier', label: 'Cashier', icon: 'i-user', type: 'text'},
      {
        key: 'branch',
        label: 'Branch',
        icon: 'i-location',
        type: 'select',
        options: [
          {value: 'cairo', label: 'Cairo'},
          {value: 'october', label: '6th of October'},
          {value: 'alexandria', label: 'Alexandria'},
        ],
      },
    ],
  },
  // Point of Sale orders of the current point. Rows are set by pages/pos
  // before each render, with labels already translated, like `pos`.
  posOrders: {
    label: 'POS orders',
    singular: 'POS order',
    key: 'id',
    rows: [],
    noRowActions: true, savedViews: true,
    rowMenu: true,
    scrollOverflow: true,
    // The screen's own primary action sits at the end of the toolbar, beside search and the view menu.
    toolbarAction: {action: 'new-order', focusKey: 'orders-new', icon: 'i-plus', label: 'New order'},
    // On a phone the status menu, search and New order stay in the bar; Filter, Columns, Group by
    // and the view menu join the one "…" menu (#201).
    phoneToolbarMenu: true,
    // A card drags between statuses; pages/pos/pos.js decides each move.
    kanbanMoves: true,
    // Kanban: a column per status filter but "All" (pages/invoices/kanban.js).
    // `tone` picks the column header colour, as the invoice statuses do.
    supportsKanban: true,
    // Statistics start visible, as on Invoices, although this list has no row actions.
    statistics: true,
    defaultView: 'cards',
    columns: [
      {key: 'number', label: 'Order'},
      {key: 'typeLabel', label: 'Order type'},
      {key: 'place', label: 'Table or customer'},
      {key: 'items', label: 'Items'},
      {key: 'total', label: 'Total'},
      {key: 'time', label: 'Time'},
      {key: 'statusLabel', label: 'Status'},
      {key: 'cashier', label: 'Cashier'},
    ],
    filters: [
      {key: 'all', label: 'All orders', icon: 'i-grid'},
      {key: 'open', label: 'In progress', icon: 'i-clock', tone: 'open'},
      {key: 'hold', label: 'Held', icon: 'i-lock', tone: 'pending'},
      {key: 'paid', label: 'Paid', icon: 'i-check', tone: 'posted'},
      {key: 'return', label: 'Returns', icon: 'i-undo', tone: 'returned'},
      {key: 'canceled', label: 'Cancelled', icon: 'i-x', tone: 'canceled'},
    ],
    filterFields: [
      {key: 'place', label: 'Table or customer', icon: 'i-doc', type: 'text'},
      {key: 'cashier', label: 'Cashier', icon: 'i-user', type: 'text'},
    ],
  },
  // The Chef display's orders. Rows are set by pages/pos/kitchen.js before each
  // render, with labels already translated; the station is chosen by the tabs
  // above the list, not by a filter.
  kitchen: {
    label: 'Kitchen orders',
    singular: 'kitchen order',
    key: 'id',
    rows: [],
    noRowActions: true, savedViews: true,
    rowMenu: true,
    scrollOverflow: true,
    supportsKanban: true,
    defaultView: 'cards',
    // The kitchen's own order: cancelled notices, then pending, preparing and ready, oldest first.
    defaultSortKey: 'sortOrder',
    columns: [
      {key: 'number', label: 'Order number'},
      {key: 'typeLabel', label: 'Order type'},
      {key: 'place', label: 'Table or customer'},
      {key: 'itemsLabel', label: 'Items', wrap: true},
      {key: 'waiting', label: 'Waiting'},
      {key: 'statusLabel', label: 'Status'},
    ],
    filters: [
      {key: 'all', label: 'All orders', icon: 'i-grid'},
      {key: 'pending', label: 'Pending', icon: 'i-clock', tone: 'pending'},
      {key: 'preparing', label: 'Preparing', icon: 'i-flame', tone: 'open'},
      {key: 'ready', label: 'Ready', icon: 'i-check', tone: 'posted'},
      {key: 'canceled', label: 'Cancelled', icon: 'i-x', tone: 'canceled'},
    ],
    filterFields: [{key: 'place', label: 'Table or customer', icon: 'i-doc', type: 'text'}],
  },
  // The delivery coordinator's orders. Rows are set by pages/pos/delivery-orders.js
  // before each render, with labels already translated. The status is the
  // delivery stage; each stage is a Kanban column.
  deliveryOrders: {
    statistics: true,
    label: 'Delivery orders',
    singular: 'delivery order',
    key: 'id',
    rows: [],
    noRowActions: true, savedViews: true,
    rowMenu: true,
    scrollOverflow: true,
    supportsKanban: true,
    defaultView: 'cards',
    // Orders needing attention first: ready ones without a driver, then not delivered ones.
    defaultSortKey: 'sortOrder',
    columns: [
      {key: 'number', label: 'Order number'},
      {key: 'customer', label: 'Customer'},
      {key: 'area', label: 'Area'},
      {key: 'total', label: 'Total'},
      {key: 'paymentLabel', label: 'Payment'},
      {key: 'driverName', label: 'Driver'},
      {key: 'ageLabel', label: 'Time'},
      {key: 'statusLabel', label: 'Status'},
    ],
    filters: [
      {key: 'all', label: 'All orders', icon: 'i-grid'},
      {key: 'preparing', label: 'Preparing', icon: 'i-flame', tone: 'draft'},
      {key: 'ready', label: 'Ready', icon: 'i-check', tone: 'pending'},
      {key: 'out', label: 'Out for delivery', icon: 'i-location', tone: 'open'},
      {key: 'delivered', label: 'Delivered', icon: 'i-post', tone: 'posted'},
      {key: 'failed', label: 'Not delivered', icon: 'i-warn', tone: 'returned'},
    ],
    filterFields: [
      {
        key: 'driverId',
        label: 'Driver',
        icon: 'i-user',
        type: 'select',
        options: [{value: 'none', label: 'No driver'}, ...POS_DRIVERS.map(driver => ({value: driver.id, label: driver.name}))],
      },
      {
        key: 'paymentKey',
        label: 'Payment',
        icon: 'i-cash',
        type: 'select',
        options: [{value: 'cod', label: 'Cash on delivery'}, {value: 'prepaid', label: 'Prepaid'}],
      },
      {key: 'lateKey', label: 'Late', icon: 'i-clock', type: 'select', options: [{value: 'late', label: 'Late'}, {value: 'ontime', label: 'On time'}]},
      {key: 'area', label: 'Area', icon: 'i-location', type: 'text'},
    ],
  },
  // Invoices of the POS points, read only. Rows are set by pages/pos/pos-invoice.js
  // before each render, with labels already translated, like posReturns.
  posInvoices: {
    label: 'invoices',
    singular: 'invoice',
    statistics: true,
    key: 'id',
    rows: [],
    noRowActions: true, savedViews: true,
    rowMenu: true,
    scrollOverflow: true,
    defaultView: 'cards',
    columns: [
      {key: 'number', label: 'Invoice'},
      {key: 'customer', label: 'Customer'},
      {key: 'amount', label: 'Total'},
      {key: 'payment', label: 'Payment'},
      {key: 'typeLabel', label: 'Type'},
      {key: 'itemsLabel', label: 'Items'},
      {key: 'point', label: 'POS point'},
      {key: 'sold', label: 'Sold on'},
    ],
    // A row's `status` is its return state.
    filters: [
      {key: 'all', label: 'All', icon: 'i-grid'},
      {key: 'partly', label: POS_RETURN_STATES.partly.label, icon: 'i-undo'},
      {key: 'full', label: POS_RETURN_STATES.full.label, icon: 'i-check'},
    ],
    filterFields: [
      {key: 'number', label: 'Invoice', icon: 'i-doc', type: 'text'},
      {key: 'customer', label: 'Customer', icon: 'i-user', type: 'text'},
    ],
  },
  // Today's table bookings, in time order. Rows are set by pages/pos/reservations.js
  // before each render. A row's `status` is its floor, so the quick filter picks a floor.
  posReservations: {
    statistics: true,
    label: 'reservations',
    singular: 'reservation',
    key: 'id',
    rows: [],
    noRowActions: true, savedViews: true,
    rowMenu: true,
    defaultView: 'cards',
    defaultSortKey: 'sortOrder',
    // Natural column widths; a narrow screen scrolls the table.
    scrollOverflow: true,
    // The screen's own primary action sits at the end of the toolbar, beside search and the view menu.
    toolbarAction: {action: 'reserve-table', focusKey: 'reservations-new', icon: 'i-plus', label: 'Reserve table'},
    columns: [
      {key: 'tableName', label: 'Table'},
      {key: 'name', label: 'Name'},
      {key: 'time', label: 'Time'},
      {key: 'guestsLabel', label: 'Guests'},
      {key: 'floorLabel', label: 'Floor'},
      {key: 'seatsLabel', label: 'Seats'},
      {key: 'phone', label: 'Phone'},
      {key: 'statusLabel', label: 'Status'},
    ],
    filters: [
      {key: 'all', label: 'All floors', icon: 'i-grid'},
      ...POS_FLOORS.map(floor => ({key: floor.id, label: floor.label, icon: 'i-location'})),
    ],
    filterFields: [
      {key: 'name', label: 'Name', icon: 'i-user', type: 'text'},
      {key: 'phone', label: 'Phone', icon: 'i-doc', type: 'text'},
    ],
  },
  // Closed shifts waiting for the accountant, then the cleared ones. Rows are set by
  // pages/pos/clearance.js before each render, with labels already translated.
  posClearance: {
    statistics: true,
    label: 'shifts',
    singular: 'shift',
    key: 'id',
    rows: [],
    noRowActions: true, savedViews: true,
    rowMenu: true,
    defaultView: 'cards',
    scrollOverflow: true,
    // Waiting shifts first, the oldest first; cleared ones after, the newest first.
    defaultSortKey: 'sortOrder',
    columns: [
      {key: 'name', label: 'POS point'},
      {key: 'branchLabel', label: 'Branch'},
      {key: 'cashier', label: 'Cashier'},
      {key: 'openedLabel', label: 'Opened at'},
      {key: 'closedLabel', label: 'Closed at'},
      {key: 'waitingLabel', label: 'Waiting'},
      {key: 'expected', label: 'Expected'},
      {key: 'counted', label: 'Counted'},
      {key: 'differenceLabel', label: 'Difference'},
      {key: 'statusLabel', label: 'Status'},
    ],
    filters: [
      {key: 'all', label: 'All shifts', icon: 'i-grid'},
      {key: 'waiting', label: 'Waiting', icon: 'i-clock', tone: 'pending'},
      {key: 'cleared', label: 'Cleared', icon: 'i-check', tone: 'posted'},
    ],
    filterFields: [
      {key: 'name', label: 'POS point', icon: 'i-doc', type: 'text'},
      {key: 'cashier', label: 'Cashier', icon: 'i-user', type: 'text'},
    ],
  },
  // Cash in / out outside a sale, read only. Rows are set by pages/pos/cash-movements.js.
  posCashReceipts: {
    statistics: true,
    label: 'cash receipts',
    singular: 'cash receipt',
    key: 'id',
    rows: [],
    noRowActions: true, savedViews: true,
    rowMenu: true,
    scrollOverflow: true,
    defaultView: 'cards',
    defaultSortKey: 'time',
    defaultSortDirection: 'desc',
    columns: cashMovementColumns,
    // A row's `status` is its reason.
    filters: cashReasonFilters('in'),
    filterFields: cashMovementFilterFields,
  },
  posCashPayments: {
    statistics: true,
    label: 'cash payments',
    singular: 'cash payment',
    key: 'id',
    rows: [],
    noRowActions: true, savedViews: true,
    rowMenu: true,
    scrollOverflow: true,
    defaultView: 'cards',
    defaultSortKey: 'time',
    defaultSortDirection: 'desc',
    columns: cashMovementColumns,
    filters: cashReasonFilters('out'),
    filterFields: cashMovementFilterFields,
  },
  // Returns made at the POS points, read only. Rows are set by pages/pos/pos-return.js
  // before each render, with labels already translated, like posRefunds.
  posReturns: {
    statistics: true,
    label: 'returns',
    singular: 'return',
    key: 'id',
    rows: [],
    noRowActions: true, savedViews: true,
    rowMenu: true,
    scrollOverflow: true,
    defaultView: 'cards',
    columns: [
      {key: 'number', label: 'Return'},
      {key: 'customer', label: 'Customer'},
      {key: 'amount', label: 'Refund'},
      {key: 'original', label: 'Original order'},
      {key: 'reason', label: 'Reason'},
      {key: 'returned', label: 'Returned on'},
      {key: 'point', label: 'POS point'},
    ],
    // A row's `status` is its return reason.
    filters: [
      {key: 'all', label: 'All', icon: 'i-grid'},
      ...POS_RETURN_REASONS.map(reason => ({key: reason.id, label: reason.label, icon: 'i-undo'})),
    ],
    filterFields: [
      {key: 'number', label: 'Return', icon: 'i-doc', type: 'text'},
      {key: 'customer', label: 'Customer', icon: 'i-user', type: 'text'},
    ],
  },
  // Refunds paid after the return. Rows are set by pages/pos before each
  // render, with labels already translated, like `pos`.
  // The Waiter display: one row per table with ready items, longest wait first.
  posWaiter: {
    label: 'ready tables',
    singular: 'ready table',
    key: 'id',
    rows: [],
    noRowActions: true, savedViews: true,
    rowMenu: true,
    scrollOverflow: true,
    defaultView: 'cards',
    defaultSortKey: 'waitingSince',
    columns: [
      {key: 'table', label: 'Table'},
      {key: 'itemsLabel', label: 'Items', wrap: true},
      {key: 'count', label: 'Ready'},
      {key: 'waitingLabel', label: 'Waiting'},
    ],
    filters: [{key: 'all', label: 'All', icon: 'i-grid'}],
    filterFields: [
      {key: 'table', label: 'Table', icon: 'i-grid', type: 'text'},
      {key: 'itemsLabel', label: 'Items', icon: 'i-doc', type: 'text'},
    ],
  },
  posRefunds: {
    statistics: true,
    label: 'refunds',
    singular: 'refund',
    key: 'id',
    rows: [],
    noRowActions: true, savedViews: true,
    rowMenu: true,
    scrollOverflow: true,
    defaultView: 'cards',
    columns: [
      {key: 'number', label: 'Return'},
      {key: 'customer', label: 'Customer'},
      {key: 'amount', label: 'Amount'},
      {key: 'statusLabel', label: 'Status'},
      {key: 'original', label: 'Original order'},
      {key: 'reason', label: 'Why it waits'},
      {key: 'returned', label: 'Returned on'},
      {key: 'point', label: 'POS point'},
      {key: 'paidLabel', label: 'Paid'},
    ],
    filters: [
      {key: 'all', label: 'All', icon: 'i-grid'},
      {key: 'due', label: 'To pay', icon: 'i-clock'},
      {key: 'paid', label: 'Paid', icon: 'i-check'},
    ],
    filterFields: [
      {key: 'number', label: 'Return', icon: 'i-doc', type: 'text'},
      {key: 'customer', label: 'Customer', icon: 'i-user', type: 'text'},
    ],
  },
}

export const DATA_LIST_STATISTICS_CONCEPT_OPTIONS = [
  {key: 'balanced', label: 'Balanced cards'},
  {key: 'operational', label: 'Operational workspace'},
  {key: 'analytical', label: 'Analytical KPIs'},
]

export const DATA_LIST_RESPONSIVE_WIDTH = {
  avatar: 56,
  seq: 180,
  no: 92,
  date: 112,
  dueDate: 112,
  subtype: 145,
  poRef: 110,
  pay: 130,
  custNo: 120,
  custName: 180,
  branch: 150,
  priceList: 130,
  taxAmount: 110,
  discount: 100,
  salesRep: 140,
  warehouse: 150,
  createdBy: 120,
  modifiedAt: 112,
  customerNo: 125,
  customerName: 165,
  operationUnit: 160,
  customerType: 130,
  customerGroup: 135,
  currency: 92,
  country: 105,
  phone: 140,
  active: 112,
  code: 120,
  name: 170,
  parent: 220,
  type: 110,
  level: 78,
  remarks: 220,
  name: 320,
  value: 160,
  accCode: 100,
  detailAcc: 110,
  accName: 150,
  debit: 110,
  credit: 110,
  localDebit: 120,
  localCredit: 120,
  statement: 260,
  costCenter: 130,
  subLedger2: 130,
  // orgAppSessions/orgDbSessions only — a status badge plus a Revoke/
  // Terminate button share this cell (noRowActions:true contexts render
  // the action as ordinary cell content, see renderers.js's
  // orgSessionStateCell), so it needs more room than the 130px default.
  state: 220,
  what: 520,
  who: 160,
  source: 120,
  time: 96,
}

export function responsiveDataListColumns(context, width, listState) {
  const config = DATA_LIST_CONFIG[context]
  const columns = listState.columnOrder
    .map(key => config.columns.find(column => column.key === key))
    .filter(column => column && !listState.hiddenColumns.has(column.key))
  const available = Math.max(80, width - 42 - 76 - 2)
  const visible = []
  let used = 0
  for (const [index, column] of columns.entries()) {
    const columnWidth = DATA_LIST_RESPONSIVE_WIDTH[column.key] || 130
    if (index > 0 && used + columnWidth > available) break
    visible.push(column)
    used += columnWidth
  }
  const visibleKeys = new Set(visible.map(column => column.key))
  return {
    visible,
    overflow: columns.filter(column => !visibleKeys.has(column.key)),
  }
}
