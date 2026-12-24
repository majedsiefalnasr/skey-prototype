// Navigation + global-search fixtures -- moved verbatim (by name, unmodified
// bodies) out of concepts/app/legacy-app.js as part of Task 5's fixture-
// ownership split. NAV_TREE/NAV_FAVORITES/NAV_RECENTS/NAV_ICONS/NAV_APP_META
// describe the sidebar rail + launchpad's app/screen tree, verbatim labels
// (including a couple of product typos) preserved on purpose -- see the
// original inline comment kept below.
//
// NAV_ACCOUNT_GROUP and ACCOUNT_*_BY_* are the exception to "the rail is the
// app tree": Profile and Organization Center are shell screens, not apps, so
// they share one non-app rail group and stay out of NAV_TREE -- which is
// exactly why the launchpad and the app switcher never offer them. Internal
// Mail is a Help Screens row with its own /help-screens/email address, so
// its route keeps that group on screen rather than claiming Account.
//
// SCREENS/RECORDS/ACTIONS are the shell's global search-overlay sample data
// (the Ctrl+K "search or run an action" command palette) -- not
// invoice-domain data despite living next to the invoice fixtures in the
// original monolith. The task-5 brief's fixture-file list has no dedicated
// search.js, and the full 13-task migration inventory
// (tests/support/migration-inventory.json) sends these three to
// navigation.js as part of the shell-wide search feature, so they are
// grouped here rather than in fixtures/invoices.js. Flagged as a judgment
// call in task-5-report.md.
//
// Read-only sample/reference data throughout: legacy-app.js never mutates
// any of these in place.

/* entry = string (leaf) | [label, ...children] (branch). Verbatim labels, product typos included. */
export const NAV_TREE = [
  ['Dashboard'],
  ['Customers', 'Customers', 'Sales Representatives', 'Collectors', 'Marketers', 'Sub Customers'],
  ['Vendors', 'Vendors', 'Pur. Representatives'],
  [
    'Inventory Systems Management',
    'Item Details',
    'Opening Stock',
    'Inv. Incoming',
    'Inv. Outgoing',
    'Stock Transfer Order',
    'Receiving Stock Transfer',
    'Return Stock Transfer',
    'Items Movement',
    'Show Items',
    [
      'Compound Items',
      'Components of the compound item',
      'Assembly orders',
      'Disassembly orders',
      ['Reports', 'Reports - Assembly orders'],
    ],
    ['Stocktaking System', 'Stocktaking Auto', 'Stocktaking', 'Reports - Stocktaking'],
  ],
  [
    'Sales Systems Management',
    'Quotations Requests',
    'Quotations',
    'Sales Order',
    'Sales Delivery Order',
    'Sales Invoice',
    'Sales Return',
    'Bill Outgoing Order',
    'Bill Outgoing Order - Bulk',
    'Item pricing',
    'Return Incoming Order',
    'Return Incoming Order - Bulk',
    [
      'Online Store',
      'Store data',
      'Store Items',
      'Order synchronization',
      'Order management',
      'Store item movement',
    ],
    ['Customer loyalty', ['Loyalty points system', 'Points Programs', 'Point Movement']],
  ],
  [
    'Purchase Systems Management',
    'Quotations',
    'Purchase Request',
    'Purchase Order',
    'Purchase Invoice',
    'Purchase Return',
  ],
  [
    'POS System Management',
    'Point of Sale',
    'POS Invoice',
    'POS Return',
    'Cash Receipt Pos',
    'Cash Payment Pos',
    'Cash payment for returns',
    'POS Sales Clearance',
    [
      'Restaurant operations',
      'Follow delivery orders',
      'Chef display',
      'Waiter display',
      'Customer display',
      'Reservations',
    ],
    ['Document Sync', 'Issue Documents', 'Sync Logs'],
    'POS Settings',
  ],
  [
    'Finance and Accounting',
    [
      'Chart of account and subleders',
      'Chart of Accounts',
      'Cost Centers',
      'Sub Ledger2',
      'Sub Ledger 3',
      'Opening Balances',
      'Financial Statement Report Designer',
      'Accounts Movement',
      'Financial statistics',
    ],
    [
      'Entires and Vouchers',
      'Debit Notes',
      'Credit Notes',
      'Journal Entry',
      'Receipt Voucher',
      'Payment Voucher',
      'Cash Count',
      'Posting Docs',
      'Unposting Docs',
    ],
    [
      'Cash and banks',
      'Cash Data',
      'Banks Data',
      'Credit Card Types',
      'Cheques Portfolio',
      'Cheques Signature',
      'Cheques Cancellation',
    ],
    [
      'Cheques Management',
      'Cheques Receivable Management',
      'Cheques Payable Management',
      'Queries',
    ],
    'Charitable organizations',
    'External systems',
  ],
  [
    'Human Capital Management',
    'Leave Management',
    'Advance Management',
    'Salaries Managment',
    'Attendance Management',
    'Legal affairs managment',
    'Ticket and travel allowances managment',
    'Adminstrative transaction managment',
    'Evaluation managment',
    'Employment managment',
    'Training Managment',
    'External Sites Conn. Managment',
  ],
  [
    'Fixed Assests System',
    'Assets Groups',
    'Asset locatioons',
    'Asset data',
    'Assets Increas',
    'Asset Disposal',
    'Asset Depreciation',
  ],
  [
    'Manufacturing Resource Planning',
    'Dashbord Production Management',
    [
      'Setup of Manufacturing Resource Planning',
      'General Parameters',
      'Definition of shifts',
      'Definition of production classifications',
    ],
    [
      'Setup of Production System',
      'Definition of Production Shop Floor',
      'Definition of OverHead Cost Articles',
      'Definition of Work Centers',
      'Creation of Bill Of Materials and Connecting to Production Stages',
    ],
    [
      'Production Management',
      'Issue Work Orders',
      'Actual operating data',
      'Adoption of production processes',
    ],
    ['Queries', 'Monitoring production orders'],
    [
      'Industrial Facilities Management Reports',
      'Reports - Production Halls',
      'Reports - Definition of OverHead Cost Articles',
      'Reports - Operations centers',
      'Reports - Product Tree',
      'Reports - Standard Cost',
      'Reports - Production Order',
      'Reports - Actual operating data',
      'Reports - Production quantities',
      'Reports - Production Cost',
      'Reports - Raw Materials Consumption',
      'Reports - Indirect Expenses Cost',
    ],
  ],
  ['Real Estate Management System', 'Owner Info', 'Services Information', 'Real Estate Information'],
  ['Maintenance Workshop System', 'Workshop Information', 'Maintenance Types', 'Product Categories'],
  [
    'Customer Relations Management',
    'CRM Dashboard',
    'Customer Follow-up',
    'Customer Service & Technical Support',
    ['My Workspace', 'My Day', 'My Goals', 'Notification Builder'],
    ['Sales & Marketing', 'Leads', 'Campaigns', 'Deals', 'Activities', 'Goals Management'],
    ['Approvals', 'Deal Approvals'],
    [
      'Customer Relations Management Settings',
      'Sales Pipeline',
      'Customer Relationship Management parameters',
      'Customer Relationship Management definitions',
    ],
  ],
  [
    'Hospital Management',
    [
      'Configuration',
      'Departments',
      'Specialization',
      'Service Define',
      'Doctors',
      'Insurance Company',
      'Patient Group',
    ],
    ['Reception', 'Patients', 'Invoice Medical Services', 'Reports - Patients'],
    ['Appointments', 'Appointment Type', 'Monthly scheduling', 'Appointments'],
    ['CLinic', 'Waiting list', 'Consultation', 'Vital Signs'],
    [
      'Reports',
      'Reports - Key Performance Indicators',
      'Reports - Departments',
      'Reports - Specialization',
      'Reports - Service Define',
      'Reports - Patients',
      'Reports - Doctors',
      'Reports - appointment schedule',
      'Reports - Appointments',
      'Reports - Invoice Medical Services',
    ],
  ],
  ['Car rent system', 'Configuration', 'Inputs', 'Transactions'],
  [
    'Reports',
    [
      'Accounting and financial reports',
      'Reports - Account Statement',
      'Reports - General Journal',
      'Reports - Trial Balance',
      'Reports - Balance Sheet',
      'Reports - Income Statement',
      'Reports - Posted and Unposted Docs',
      'Reports - Cash Data',
      'Reports - Opening Balances',
      'Reports - DR/CR Notes',
      'Reports - Journal Entry',
      'Reports - Receipt Voucher',
      'Reports - Payment Voucher',
      'Reports - Cash Count',
      'Dynamic Reports',
      'Reports - Chart of Accounts',
      'Reports - Cost Centers',
      'Reports - Sub Ledger2',
      'Reports - Sub Ledger 3',
      'Reports - Employees Data',
    ],
    [
      'Cheque reports',
      'Reports - Banks Data',
      'Reports - Cheques Portfolio',
      'Reports - Cheques Management',
    ],
    ['Vendors accounts reports', 'Reports - Pur. Representatives', 'Reports - Vendors'],
    [
      'Customers accounts reports',
      'Reports - Sales Representatives',
      'Reports - Collectors',
      'Reports - Marketers',
      'Reports - Customers',
      'Reports - Sub Customers',
      'Reports - Debts Age',
      'Reports - Customer Indebtedness',
    ],
    [
      'Inventory reports',
      'Reports - Warehouses Data',
      'Reports - Item Details',
      'Reports - Opening Stock',
      'Reports - Inventory movement',
      'Reports - Inv. Incoming',
      'Reports - Turnover rate',
      'Reports - Inv. Outgoing',
      'Reports - Stock Transfer Order',
      'Reports - Receiving Stock Transfer',
      'Reports - Return Stock Transfer',
    ],
    [
      'Purchase reports',
      'Reports - Purchase Order',
      'Reports - Purchase Invoice',
      'Reports - Purchase Return',
      'Reports - Net Purchase',
    ],
    [
      'Sales reports',
      'Reports - Item pricing',
      'Reports - Quotations',
      'Reports - Sales Order',
      'Reports - Sales Invoice',
      'Reports - Sales Return',
      'Reports - Net Sales',
      'Reports - Profit Margin',
      'Reports - Bill Outgoing Order',
      'Reports - Return Incoming Order',
    ],
    ['POS reports', 'Reports - Point of Sale'],
    [
      'Fixed assests reports',
      'Reports - Assets Groups',
      'Reports - Asset locations',
      'Reports - Asset data',
      'Reports - Asset opening balances',
      'Reports - Asset movements',
    ],
    'Human Capital Reports',
  ],
  [
    'System Administration',
    [
      'Privileges Management',
      'Users Groups',
      'Users Data',
      'Transactions Privileges',
      'Screen Privileges',
      'Input Privileges',
      'Show Privileges',
      'Monitoring',
      'Dynamic Reports',
    ],
    [
      'Reports Management',
      'Reports Styles',
      'Reports Data',
      'Reports Dictionary',
      'Signatures Setup',
      'Reports Signatures',
      'Printing Forms',
    ],
    [
      'Closings and Deactivation',
      'Deactivating Periods',
      'Periods Closing',
      'Unclosing Periods',
    ],
    [
      'Settings and Control',
      'System Documents Types',
      'System Screens',
      'System Dictionary',
      'Types of Sequence docs',
      'Transactions Sequences',
      'System Alerts',
      'Default data for Transactions',
    ],
    ['System Upgrade', 'Backup'],
    'General Configuration',
  ],
  [
    'System Setup',
    [
      'General Configuration',
      'General Parameters',
      'Fiscal Periods',
      'Currencies',
      'General Definitions',
      'Types of Transaction Docs',
      'Organizational Structure',
      'Defining Subledgers',
      'Online gateway',
      'Payment Methods',
    ],
    [
      'Master Data',
      'Geographical Structure',
      'Financial Units',
      'Employees Data',
      'Devices Data',
      'Guarantors',
      'Committee Members',
      'News',
      'Email and Messages Settings',
      'Email Templates',
    ],
    [
      'Accounts and finance settings',
      'Account Management Parameters',
      'General Definitions of Acc Manag.',
    ],
    [
      'Inventory Settings',
      'Inventory Management Parameters',
      'Inv. Manag. General Definitions',
      'Units of Measurement',
      'Warehouses Group',
      'Warehouses Data',
      'Item Groups',
      'General Items Definitions',
      'Inventory Accounts',
      'Barcode generation',
      'Barcode of weights',
      'Inventory Expenses',
      'Electronic scales',
    ],
    [
      'Purchase settings',
      'Purchase Management Parameters',
      'General Definitions - Purchase Mgmt.',
      'Purchase Expenses',
      'Vendor Price List',
    ],
    [
      'Sales settings',
      'Sales Management Parameters',
      'General Definitions - Sales Mgmt.',
      'Sales Charges',
      'Sales Outlets',
      'Pricing Levels',
    ],
    [
      'Tax Configuration',
      'Tax Slices',
      'Tax Definition',
      'Tax Rates',
      'Category of Taxes',
      'Types of Taxes',
      'Electronic Conn. settings',
      'Electronic document synchronization',
      'Tax Transactions',
      'Tax Declaration',
    ],
    [
      'Points of Sale Setting',
      'POS Management Parameters',
      'Pos Item Categories',
      'Types of payment and receipt accounts',
      'Report Designer',
      'Sales Outlets',
      'Points of Sale Setting',
    ],
    [
      'Restaurant Settings',
      'Order types',
      'Halls',
      'Delivery Zone',
      'Printers',
      'Preparation Stations',
      'Modifier groups',
      'Item notes / cancel reasons',
      'Restaurant Staff',
    ],
    'Human Capital Management Setup',
    ['Queries', 'Contact Details', 'Countries', 'Dynamic Reports'],
    [
      'Asset System Settings',
      'General Variables for Asset System',
      'General Coding for Asset System',
    ],
    'Real Estate System Settings',
    [
      'Document approval settings',
      'Approval policy',
      'Doc Approval Define',
      'Approval of device registration requests',
    ],
  ],
  [
    'Help Screens',
    'Notifications',
    'Internal Mail',
    'Events',
    'Activities',
    'Notes',
    'People Data',
    'Smart Query Engine',
    'AI Dashboard',
    'Sales Forecast',
  ],
  ['Experimental', 'Employee Requests'],
]

export const NAV_FAVORITES = [
  'Sales Invoice',
  'Customers',
  'Geographical Structure',
  'Purchase Invoice',
  'Internal Mail',
]

export const NAV_RECENTS = [
  'Sales Invoice',
  'Sales Charges',
  'Order types',
  'Sales Order',
  'Warehouses Group',
  'Inv. Incoming',
  'Modifier groups',
  'Point of Sale',
  'Preparation Stations',
  'Printers',
]

/* Profile / Organization Center are screens of the shell itself: they have
   pages and URLs but no app, so they never earn a place in NAV_TREE. The
   sidebar gives them one shared rail group instead (label first, rows
   after), and main.js uses the two maps to follow the route onto it.
   Internal Mail deliberately stays OUT of both: it is a Help Screens row
   with its own /help-screens/email address, so its route keeps the Help
   Screens group on screen — the Account group only ever claims these two. */
export const NAV_ACCOUNT_GROUP = ['Account', 'Profile', 'Organization Center']

export const ACCOUNT_VIEW_BY_LABEL = {
  Profile: 'profile',
  'Organization Center': 'organization',
}

export const ACCOUNT_LABEL_BY_VIEW = Object.fromEntries(
  Object.entries(ACCOUNT_VIEW_BY_LABEL).map(([label, view]) => [view, label])
)

/* icons borrowed from the shared symbol sprite — structure over final icon design, per spec */

/* icons borrowed from the shared symbol sprite -- structure over final icon design, per spec */
export const NAV_ICONS = {
  Dashboard: 'i-grid',
  Customers: 'i-chat',
  Vendors: 'i-doc',
  'Inventory Systems Management': 'i-panel',
  'Sales Systems Management': 'i-chart',
  'Purchase Systems Management': 'i-clip',
  'POS System Management': 'i-post',
  'Finance and Accounting': 'i-save',
  'Human Capital Management': 'i-target',
  'Fixed Assests System': 'i-archive',
  'Manufacturing Resource Planning': 'i-gear',
  'Real Estate Management System': 'i-home',
  'Maintenance Workshop System': 'i-refresh',
  'Customer Relations Management': 'i-bell',
  'Hospital Management': 'i-warn',
  'Car rent system': 'i-location',
  Reports: 'i-print',
  'System Administration': 'i-lock',
  'System Setup': 'i-sliders',
  'Help Screens': 'i-help',
  Experimental: 'i-flow',
  Notifications: 'i-bell',
}

export const NAV_APP_META = {
  Dashboard: {description: 'Overview and key activity', tone: 'overview'},
  Customers: {description: 'Customer accounts and profiles', tone: 'crm'},
  Vendors: {description: 'Supplier accounts and profiles', tone: 'purchase'},
  'Inventory Systems Management': {
    description: 'Stock, warehouses, and items',
    tone: 'inventory',
  },
  'Sales Systems Management': {
    description: 'Orders, invoices, and sales',
    tone: 'sales',
  },
  'Purchase Systems Management': {
    description: 'Purchasing and supplier documents',
    tone: 'purchase',
  },
  'POS System Management': {
    description: 'Point-of-sale operations',
    tone: 'sales',
  },
  'Finance and Accounting': {
    description: 'Ledgers, journals, and finance',
    tone: 'finance',
  },
  'Human Capital Management': {
    description: 'People, leave, and payroll',
    tone: 'crm',
  },
  'Fixed Assests System': {
    description: 'Assets, depreciation, and custody',
    tone: 'finance',
  },
  'Manufacturing Resource Planning': {
    description: 'Production, materials, and planning',
    tone: 'manufacturing',
  },
  'Real Estate Management System': {
    description: 'Properties, owners, and services',
    tone: 'finance',
  },
  'Maintenance Workshop System': {
    description: 'Workshop services and categories',
    tone: 'manufacturing',
  },
  'Customer Relations Management': {
    description: 'Leads, activities, and relationships',
    tone: 'crm',
  },
  'Hospital Management': {
    description: 'Healthcare operations and records',
    tone: 'health',
  },
  'Car rent system': {
    description: 'Rental setup and transactions',
    tone: 'sales',
  },
  Reports: {description: 'Operational and financial reports', tone: 'reports'},
  'System Administration': {
    description: 'Users, roles, and permissions',
    tone: 'administration',
  },
  'System Setup': {
    description: 'Organization and system configuration',
    tone: 'administration',
  },
  'Help Screens': {description: 'Guides and product assistance', tone: 'help'},
  Experimental: {description: 'Trial screens under review', tone: 'help'},
  Notifications: {description: 'Notifications center', tone: 'help'},
}

/* ---------- search data (verified) ---------- */
export const SCREENS = [
  {t: 'Sales Invoice', s: 'Sales Systems Management', icon: 'i-doc'},
  {t: 'Sales Return', s: 'Sales Systems Management', icon: 'i-doc'},
  {t: 'Receipt Voucher', s: 'Finance and Accounting', icon: 'i-doc'},
  {t: 'Customers', s: 'Enterprise Resource Planning', icon: 'i-user'},
  {t: 'Vendors', s: 'Enterprise Resource Planning', icon: 'i-user'},
  {t: 'Inventory Systems Management', s: 'Module', icon: 'i-grid'},
  {t: 'Purchase Systems Management', s: 'Module', icon: 'i-grid'},
  {t: 'Finance and Accounting', s: 'Module', icon: 'i-grid'},
  {t: 'Reports', s: 'Module', icon: 'i-doc'},
  {t: 'System Administration', s: 'Module', icon: 'i-gear'},
  {t: 'Screen Parameters', s: 'Sales Invoice', icon: 'i-gear'},
  {t: 'Dashboard', s: 'Home', icon: 'i-home'},
]
export const RECORDS = [
  /* invoice entries are real LIST_ROWS rows (fixtures/invoices.js), same number, customer, total and payment */
  {
    t: '001000352026140 · Invoice 140',
    s: 'العميل الاول · 5,600.00 EGP · Credit',
    icon: 'i-doc',
  },
  {t: '001000352026145 · Invoice 145', s: 'العميل الاول · 3,200.00 EGP · Credit', icon: 'i-doc'},
  {t: '001000352026147 · Invoice 147', s: 'العميل الاول · 480.00 EGP · Credit', icon: 'i-doc'},
  {t: '200001 · العميل الاول', s: 'Customer', icon: 'i-user'},
  {t: '7603 · keyboard', s: 'Item · UoM حبة · 181 available', icon: 'i-grid'},
]
export const ACTIONS = [
  /* this record's own actions first, in the same order as the command row */
  {t: 'Save', icon: 'i-save'},
  {t: 'Undo', icon: 'i-undo'},
  {t: 'Modify', icon: 'i-edit'},
  {t: 'New', icon: 'i-plus'},
  {t: 'Delete', icon: 'i-trash'},
  /* general actions after */
  {t: 'Print', icon: 'i-print', run: 'print'},
  {t: 'Add From', icon: 'i-doc'},
  {t: 'Search', icon: 'i-search'},
  {t: 'Posting', icon: 'i-post'},
  {t: 'Display Journal Entry', icon: 'i-doc'},
  {t: 'Cancel Document', icon: 'i-x'},
  {t: 'Receipt Voucher', icon: 'i-doc'},
  {t: 'Sales Return', icon: 'i-doc'},
  {t: 'Reports', icon: 'i-doc'},
  {t: 'User Log', icon: 'i-user', run: 'stages'},
  {t: 'Documents Flow', icon: 'i-flow', run: 'activity'},
  {t: 'Lock Screen', icon: 'i-lock'},
  {t: 'Screen Parameters', icon: 'i-gear'},
  {t: 'Add to Favorites', icon: 'i-spark', run: 'favorite'},
]
