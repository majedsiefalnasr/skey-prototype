// Guided-tour registry — one short tour per surface. Every tour obeys
// the Atlassian rule (max 3 steps, one screen, sequenced, Back + step
// count); steps reference copy keys resolved through the shared locale
// `t()` (EN text is the key, AR in the dictionary), so EN/AR + RTL come
// from the existing locale facility.
//
// A step may name several `targets` (first visible wins): the record
// action cluster shows Modify while reading and Save while writing, and
// section-bound targets (profile language, org content actions) are only
// visible on their own section. The engine skips hidden targets, so a
// tour degrades to its visible steps instead of pointing at nothing.

import {organizationSectionsForRole} from '../../pages/organization/access.js'

export const SHELL_TOUR_ID = 'invoice-shell-onboarding'

// The last Geographical Structure step, shared by both entry points.
const GEO_PARENT_STEP = {
  id: 'parent',
  target: '#geo-field-parent',
  headline: 'Check the parent',
  body: 'Parent Location shows where it sits. Modify changes it; New adds another.',
  placement: 'bottom',
  primary: 'Done',
}

const UNREAD_TOGGLE = 'label[for="notifications-page-unread-only"]'
const NOTIFICATION_OPEN = '.notifications-list-view button[data-list-open-record]'
const NOTIFICATION_PIN = '#notification-modal-actions [data-notification-action="pin"]'
const NOTIFICATION_MODAL_CLOSE = '#notification-modal-close'

const TOURS = {
  // Single invoice (record view): pager, status, save cluster.
  record: [
    {
      id: 'pager',
      target: '.pager',
      headline: 'Move between records',
      body: 'Jump to any invoice without losing your place.',
      // The pager is bottom-anchored: 'top' keeps the card clear of it
      // (bottom would clamp back over the target).
      placement: 'top',
      primary: 'Next',
    },
    {
      id: 'status',
      target: 'button.stpill',
      headline: 'Track document status',
      body: 'Status is always named here, including Draft.',
      placement: 'bottom',
      primary: 'Next',
    },
    {
      id: 'save',
      // Exactly one primary at a time: Modify while reading, Save while
      // writing (see pages/invoices/operations.js applyState).
      targets: ['.phead [data-act="Save"]', '.phead [data-act="Modify"]'],
      headline: 'Modify, then save',
      body: 'Modify to edit, then Save or Undo your changes.',
      placement: 'bottom',
      primary: 'Done',
    },
  ],
  // Invoice list: search, open, page.
  list: [
    {
      id: 'search',
      target: '.data-list-toolbar input',
      headline: 'Search this list',
      body: 'Filter these invoices as you type.',
      placement: 'bottom',
      primary: 'Next',
    },
    {
      id: 'open',
      // The stable action is shared by table rows, cards and board views.
      target: 'button[data-list-open-record]',
      headline: 'Open a record',
      body: 'Click a row\u2019s number to open it.',
      placement: 'top',
      primary: 'Next',
    },
    {
      id: 'pages',
      targets: [
        '#list-fnav [data-list-page-size]',
        '#list-fnav .data-pagination-more > summary',
        '#list-fnav [data-list-page]:not(:disabled)',
        '#list-fnav [data-list-record]:not(:disabled)',
      ],
      headline: 'Page through results',
      body: 'Change the number of rows, or page across results without losing filters.',
      placement: 'top',
      primary: 'Done',
    },
  ],
  // Geographical Structure: find a location in the list, open it, then read
  // its parent on the record. The tour follows the person across both.
  'geo-list': [
    {
      id: 'search',
      target: '.geo-list-view .data-list-toolbar input[type="search"]',
      headline: 'Find a location',
      body: 'Search by location code or name to narrow the list.',
      placement: 'bottom',
      deferred: true,
      primary: 'Next',
    },
    {
      id: 'open',
      targets: ['.geo-list-view button[data-list-open-record="AIN"]', '.geo-list-view button[data-list-open-record]', '.geo-back-list'],
      headline: 'Open a location',
      body: 'Select a location code. None listed? Go Back and change the search.',
      fallback: {
        body: 'Go Back and change the search.',
        target: '.geo-list-view .data-list-toolbar input[type="search"]',
      },
      placement: 'bottom',
      deferred: true,
      opensNext: true,
      primary: 'Next',
    },
    {...GEO_PARENT_STEP, deferred: true, backTarget: '.geo-back-list'},
  ],
  // A location already open: only the parent is left to teach.
  'geo-record': [GEO_PARENT_STEP],
  // Events: switch to week, inspect an event (or browse an empty period),
  // then open the existing scheduling form.
  events: [
    {
      id: 'week',
      target: '.events-view [data-cal-modes] [data-value="week"]',
      headline: 'See your week',
      body: 'Switch to Week to see events at their scheduled times.',
      placement: 'bottom',
      primary: 'Next',
      advanceOnClick: true,
    },
    {
      id: 'inspect',
      target: '.events-view [data-cal-item], .events-view [data-agenda-event]',
      headline: 'Open an event',
      body: 'Open an event to inspect its time, location, and participants.',
      pauseWhileOpen: '[data-panel-close]',
      placement: 'bottom',
      primary: 'Next',
      fallback: {
        headline: 'No events in this period',
        body: 'Use Next week to browse dates. Reopen the tour to return here.',
        target: '.events-view [data-cal-next]',
      },
    },
    {
      id: 'schedule',
      target: '.events-view [data-collab-new]',
      headline: 'Schedule an event',
      body: 'Choose the time, participants, and recurrence in the form.',
      placement: 'bottom',
      primary: 'Done',
      advanceOnClick: true,
    },
  ],
  // Profile (settings): sections, fields, language.
  profile: [
    {
      id: 'sections',
      target: '#profile-scroll-nav-mount button',
      headline: 'Jump between sections',
      body: 'Profile, security, and sessions live here.',
      placement: 'right',
      primary: 'Next',
    },
    {
      id: 'fields',
      target: '#profile-name',
      headline: 'Your details',
      body: 'Keep your name and contact current.',
      placement: 'bottom',
      primary: 'Next',
    },
    {
      id: 'language',
      // Profile section only; skipped when that section is not showing.
      target: '#profile-language',
      headline: 'Prefer Arabic?',
      body: 'Switch the whole app to العربية here.',
      placement: 'bottom',
      primary: 'Done',
    },
  ],
  // Notes: capture, file into a group, find again.
  notes: [
    {
      id: 'capture',
      target: '.notes-view [data-collab-new]',
      headline: 'Start a new note',
      body: 'New note opens the editor. A title is enough to capture it.',
      placement: 'bottom',
      primary: 'Next',
    },
    {
      id: 'group',
      // Draft is a system group: it cannot be hidden or renamed.
      target: '.notes-view [data-quick-add="draft"]',
      headline: 'Add it to a group',
      body: 'Type a title in + Add note and press Enter to file it in Draft.',
      placement: 'bottom',
      primary: 'Next',
    },
    {
      id: 'find',
      target: '.notes-view [data-collab-search]',
      headline: 'Find it again',
      body: 'Search titles and text to bring any note back.',
      placement: 'bottom',
      primary: 'Done',
    },
  ],
  // Organization Center: areas, role, actions. Steps that depend on the
  // active section or role are filtered by tourStepsFor(context).
  organization: [
    {
      id: 'areas',
      target: '#organization-nav-mount button',
      headline: 'Switch admin areas',
      body: 'Users and sessions live here.',
      placement: 'right',
      primary: 'Next',
    },
    {
      id: 'role',
      target: '#organization-role-badge',
      headline: 'Your access level',
      body: 'Menus follow this role.',
      placement: 'bottom',
      primary: 'Next',
    },
    {
      id: 'section',
      // The visible section panel; tourStepsFor narrows this to the
      // section the person has open.
      targets: ['#organization-section-overview', '#organization-section-settings', '#organization-section-users', '#organization-section-application-sessions', '#organization-section-database-sessions'],
      headline: 'Work in this area',
      body: 'Use the actions available in the section you opened.',
      placement: 'bottom',
      primary: 'Done',
    },
  ],
  // Internal Mail (Inbox): find a message, open it, start a message or draft.
  email: [
    {
      id: 'search',
      target: '#email-search-input',
      headline: 'Find a message',
      body: 'Search your messages as you type.',
      placement: 'bottom',
      primary: 'Next',
    },
    {
      id: 'open',
      target: '.email-list-row',
      headline: 'Open a message',
      body: 'Select a message to open it.',
      placement: 'right',
      primary: 'Next',
    },
    {
      id: 'compose',
      target: '.email-compose',
      headline: 'Start a message',
      body: 'Compose a new message. Saved drafts stay in Drafts.',
      placement: 'bottom',
      primary: 'Done',
    },
  ],
  // Activities board: find an open activity, mark it done, schedule the follow-up.
  activities: [
    {
      id: 'find',
      targets: [
        '.activities-view [data-card-id="act-1"]:has([data-card-action="done"])',
        '.activities-view [data-card-id]:has([data-card-action="done"])',
      ],
      headline: 'Find the activity',
      body: 'Find Call Al Noor about quotation 884.',
      placement: 'bottom',
      primary: 'Next',
    },
    {
      id: 'done',
      targets: [
        '.activities-view [data-card-id="act-1"]:has([data-card-action="done"])',
        '.activities-view [data-card-id]:has([data-card-action="done"])',
      ],
      headline: 'Mark it done',
      body: 'Choose Mark done in the card\u2019s \u00b7\u00b7\u00b7 menu.',
      placement: 'bottom',
      primary: 'Next',
    },
    {
      id: 'follow-up',
      targets: ['#collab-panel.open [data-action="follow-up"]', '.activities-view'],
      enterWhen: '#collab-panel.open [data-action="follow-up"]',
      deferred: true,
      headline: 'Schedule the follow-up',
      body: 'The new activity keeps the title and assignees and links back to this one.',
      placement: 'bottom',
      primary: 'Done',
    },
  ],
  // Notifications: narrow to unread, open one, pin it. A redraw replaces the
  // toggle and rows, so their steps are looked up when entered.
  notifications: [
    {
      id: 'unread',
      targets: [`${UNREAD_TOGGLE}:has(input:not(:checked))`],
      fallback: {body: 'Only show unread is on, so read notifications are hidden.', target: UNREAD_TOGGLE},
      headline: 'Show unread notifications',
      body: 'Turn on Only show unread to see what still needs your attention.',
      placement: 'bottom',
      deferred: true,
      primary: 'Next',
    },
    {
      id: 'open',
      targets: [`${NOTIFICATION_OPEN}:has(.sr-only)`, NOTIFICATION_OPEN],
      // No unread notification leaves the filtered list empty.
      fallback: {body: 'No unread notifications. Turn off Only show unread to pick one.', target: UNREAD_TOGGLE},
      enterWhen: '#notifications-page-unread-only:checked',
      headline: 'Open a notification',
      body: 'Open a notification. Opening an unread one marks it as read.',
      placement: 'bottom',
      deferred: true,
      opensNext: true,
      primary: 'Next',
    },
    {
      id: 'pin',
      targets: [`${NOTIFICATION_PIN}[aria-pressed="false"]`],
      // Already pinned: explain the button, and keep the focus off it so
      // Enter cannot remove the pin.
      fallback: {body: 'Already pinned. Press this only when you want to unpin it.', target: NOTIFICATION_PIN, focus: false},
      enterWhen: NOTIFICATION_PIN,
      backTarget: NOTIFICATION_MODAL_CLOSE,
      closeFocus: NOTIFICATION_MODAL_CLOSE,
      headline: 'Pin what matters',
      body: 'Pin this notification to keep it at the top of your list.',
      placement: 'bottom',
      deferred: true,
      primary: 'Done',
    },
  ],
  // Launchpad (app launcher overlay): search, tiles, quick lists.
  launchpad: [
    {
      id: 'find',
      target: '.lp-search',
      headline: 'Find anything',
      body: 'Apps and screens are one search away.',
      placement: 'bottom',
      primary: 'Next',
    },
    {
      id: 'open',
      target: '.lp-tile',
      headline: 'Open an app',
      body: 'Pick up where you left off.',
      placement: 'bottom',
      primary: 'Next',
    },
    {
      id: 'quick',
      target: '[data-lp-quick-tab]',
      headline: 'Starred and recent',
      body: 'Pin favorites for one-click return.',
      placement: 'bottom',
      primary: 'Done',
    },
  ],
}

export const TOUR_SURFACES = Object.keys(TOURS)

const MIN_LIST_PAGE_SIZE = 10

function cloneStep(step) {
  return {...step, targets: Array.isArray(step.targets) ? [...step.targets] : step.targets}
}

function listSteps(context) {
  const pageable = typeof context.rowCount !== 'number' || context.rowCount > MIN_LIST_PAGE_SIZE
  const steps = TOURS.list.filter(step => step.id !== 'pages' || pageable).map(cloneStep)
  steps.at(-1).primary = 'Done'
  return steps
}

function organizationSteps(context) {
  const sections = organizationSectionsForRole(context.role)
  const section = context.section || 'overview'
  if (!sections.includes(section)) return []
  return TOURS.organization.map(step =>
    step.id === 'section'
      ? {...cloneStep(step), targets: [`#organization-section-${section}`]}
      : cloneStep(step)
  )
}

// The demo activity is named only while it can still be marked done; on a
// replay after that, the first two steps point at any other open activity.
function activitySteps(context) {
  const steps = TOURS.activities.map(cloneStep)
  if (context.featuredActivityOpen !== false) return steps
  const [find, done] = steps
  find.body = 'Find an open activity on the board.'
  for (const step of [find, done]) step.targets = step.targets.slice(1)
  return steps
}

function notesSteps(context) {
  const steps = TOURS.notes.map(cloneStep)
  if (context.listView) return steps.filter(step => step.id !== 'group')
  return steps
}
// With nothing unread, opening cannot mark anything read, so don't promise it.
function notificationSteps(context) {
  const steps = TOURS.notifications.map(cloneStep)
  if (context.hasUnread === false) steps[1].body = 'Select a notification to see its details.'
  return steps
}
// The last record step teaches the one action this invoice allows. Save is
// disabled until something changed, so editing points at whichever of Save
// or Undo is enabled; a canceled or deactivated invoice has no action at all.
function recordSaveStep(context) {
  const step = TOURS.record.find(s => s.id === 'save')
  if (context.invoiceMode === 'edit' || context.invoiceMode === 'create') {
    return {
      ...step,
      headline: 'Save your changes',
      targets: ['[data-act="Save"]:not(:disabled)', '[data-act="Undo"]:not(:disabled)'],
      body: 'Save or Undo your changes.',
    }
  }
  if (context.invoiceStatus === 'canceled' || context.invoiceStatus === 'inactive') return null
  if (context.invoiceStatus === 'posted') {
    return {
      ...step,
      headline: 'Change status',
      targets: ['[data-act="Change status"]'],
      body: 'Change this posted invoice\u2019s status or undo the posting before editing.',
    }
  }
  return {...step, targets: ['[data-act="Modify"]'], body: 'Modify to edit, then Save or Undo your changes.'}
}

function recordSteps(context) {
  const steps = TOURS.record.filter(step => step.id !== 'save').map(cloneStep)
  const save = recordSaveStep(context)
  return save ? [...steps, save] : steps
}

const posStep = (id, targets, headline, body, placement = 'bottom') => ({
  id,
  ...(Array.isArray(targets) ? {targets} : {target: targets}),
  headline,
  body,
  placement,
  // The highlighted control cannot be pressed: a tour never opens, closes or
  // pays anything, and a redraw cannot strand its popover.
  disableActiveInteraction: true,
})

function posPointSteps({hasShift, closing, startPointId}) {
  const search = posStep('search', '#pos-list-canvas [data-list-search]', 'Find a point', 'Search by name to find your point of sale.')
  if (!hasShift) {
    const start = startPointId
      ? posStep('start', [
          `#pos-list-canvas [data-list-row-key="${startPointId}"] .lbtn.pri`,
          `#pos-list-canvas [data-list-row-key="${startPointId}"] [data-list-open-record]`,
        ], 'Open a shift', 'Start selling at an available point. You count the drawer to open your shift.')
      : null
    return [search, ...(start ? [start] : [])]
  }
  const resume = '.pos-view [data-action="open-point"][data-fk="continue"]'
  if (closing) {
    return [search, posStep('resume', resume, 'Finish closing', 'The count is confirmed and selling is stopped. Finish closing before you start another shift.')]
  }
  return [
    search,
    posStep('resume', resume, 'Resume your shift', 'Continue selling opens the shift you already have.'),
    posStep('close', '.pos-view [data-fk="close-mine"]', 'Review and close', 'Close shift counts the drawer. Unpaid orders are listed first when there are any. Nothing closes until you confirm.'),
  ]
}

function posOrderSteps({retail, needsTable, empty, returning, exchange}) {
  const items = posStep(
    'items',
    '.pos-view [data-pos-items] [data-action="item"]:not(:disabled)',
    retail ? 'Add a product' : 'Add an item',
    returning ? 'Returned items appear in the order. Add new items only for an exchange.'
      : empty ? 'Search or choose an item. Pay opens once the order has items.'
      : retail ? 'Search, scan a barcode or choose a product to add it to the order.' : 'Search or choose an item to add it to the order.'
  )
  const middle = returning
    ? posStep('return', '#pos-order-panel', 'Review the return', exchange ? 'Returned items and new exchange items are listed here.' : 'Returned items and the refund or amount due are listed here.', 'left')
    : needsTable
      ? posStep('table', '#pos-table', 'Choose a table', 'A dine-in order needs a table before payment.')
      : posStep('order', '#pos-order-panel', 'Check the order', 'Lines and totals are here. Hold keeps an order for later.', 'left')
  const pay = posStep(
    'pay',
    ['#pos-pay:not(:disabled)', '.pos-view [data-pos-paybar] [data-action="pay"]:not(:disabled)'],
    'Take payment',
    returning ? 'Pay opens the return settlement screen. No refund or payment is recorded until you confirm.'
      : 'Pay opens the payment screen. Nothing is charged until you confirm there.',
    'top'
  )
  return [items, middle, pay]
}

function posSteps(context) {
  const screens = {
    points: () => posPointSteps(context),
    tables: () => context.moving
      ? [
          posStep('move-table', '.pos-view .pos-table.free', 'Choose a free table', 'Choose a free table to move the order there.'),
          posStep('cancel-move', '.pos-view [data-fk="move-cancel"]', 'Cancel the move', 'Cancel move returns the order to its current table.'),
        ]
      : [
          posStep('free-table', ['.pos-view .pos-table.free', '.pos-view .pos-table'], 'Choose a table', 'A free table starts a dine-in order. An occupied table shows its order first.'),
          posStep('counter', '.pos-view [data-action="no-table"]', 'Sell without a table', 'Start an order that needs no table.'),
          posStep('held', '.pos-view [data-action="held"]:not(:disabled)', 'Held orders', 'Unpaid orders you held wait here.'),
        ],
    order: () => posOrderSteps(context),
    orders: () => [
      posStep('find-order', '#pos-orders-canvas [data-list-search]', 'Find an order', 'Search by number or customer.'),
      posStep('open-order', '#pos-orders-canvas [data-list-row-key] [data-list-open-record]', 'Open an order', 'An unpaid order opens to finish. A paid order opens its details.'),
    ],
    payment: () => [
      posStep('method', '.pos-view [data-action="method"]', 'Choose how to pay', 'Pick a payment method, then enter the amount.'),
      context.refund
        ? posStep('confirm', '#pos-pay-take:not(:disabled)', 'Confirm the refund', 'Refund returns the money only when you press this button.', 'top')
        : context.exchange
          ? posStep('confirm', '#pos-pay-take:not(:disabled)', 'Confirm the exchange', 'Complete exchange records the exchange only when you press this button.', 'top')
          : posStep('confirm', '#pos-pay-take:not(:disabled)', 'Confirm the payment', 'The payment is recorded only when you press this button.', 'top'),
    ],
    done: () => [
      context.canceled
        ? posStep('next-order', '#pos-new-order', 'Start the next order', 'This order was cancelled. New order starts another order.', 'top')
        : context.exchange
          ? posStep('next-order', '#pos-new-order', 'Start the next order', 'The exchange is complete. New order returns you to selling.', 'top')
          : context.refund
            ? posStep('next-order', '#pos-new-order', 'Start the next order', 'The refund is complete. New order returns you to selling.', 'top')
            : posStep('next-order', '#pos-new-order', 'Start the next order', 'The payment is complete. New order returns you to selling.', 'top'),
    ],
  }
  const steps = screens[context.screen]?.() ?? []
  return steps.map((step, index) => ({...step, primary: index === steps.length - 1 ? 'Done' : 'Next'}))
}

function geoRecordSteps(context) {
  return TOURS['geo-record'].map(step => ({
    ...cloneStep(step),
    ...(context.geoEditing && {body: 'Pick the location this one sits under.'}),
  }))
}

/**
 * Fresh copy of a surface's steps (the engine never mutates the
 * registry). Returns null for unknown surfaces — callers treat that as
 * "no tour here" (e.g. Help shows a toast instead of starting).
 *
 * Context filters steps whose target is not reachable on the current
 * screen or role: a posted invoice cannot be edited, so the save step
 * teaches Change status instead; a User has no Organization section.
 * @param {string} surface
 * @param {{invoiceMode?: string, invoiceStatus?: string, role?: string, section?: string,
 *   screen?: string, hasShift?: boolean, closing?: boolean, needsTable?: boolean, retail?: boolean,
 *   startPointId?: string, moving?: boolean, empty?: boolean, returning?: boolean,
 *   refund?: boolean, exchange?: boolean, canceled?: boolean, geoEditing?: boolean,
 *   featuredActivityOpen?: boolean, listView?: boolean, hasUnread?: boolean}} [context]
 */
export function tourStepsFor(surface, context = {}) {
  if (surface === 'pos') return posSteps(context)
  if (!TOURS[surface]) return null
  if (surface === 'organization') return organizationSteps(context)
  if (surface === 'record') return recordSteps(context)
  if (surface === 'list') return listSteps(context)
  if (surface === 'geo-record') return geoRecordSteps(context)
  if (surface === 'activities') return activitySteps(context)
  if (surface === 'notes') return notesSteps(context)
  if (surface === 'notifications') return notificationSteps(context)
  return TOURS[surface].map(step => ({
    ...step,
    targets: Array.isArray(step.targets) ? [...step.targets] : step.targets,
  }))
}

/** Fresh copy of the T1 invoice-shell onboarding (record) tour. */
export function shellTourSteps() {
  return tourStepsFor('record')
}
