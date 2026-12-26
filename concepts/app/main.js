import {createNavigation} from './core/navigation.js'
import {currentScreen, isVisible} from './core/shortcuts.js'
import {isKeyboardModalOpen} from './shell/keyboard.js'
import {dueReminders, eventInstant, DEFAULT_EVENT_ZONE} from './core/event-scheduling.js'
import {createAssistant} from './components/assistant/assistant.js'
import {createEmail} from './pages/email/email.js'
import {createNotifications} from './components/notifications/notifications.js'
import {notificationItems} from './components/notifications/state.js'
import {createNotificationsPage} from './pages/notifications/notifications.js'
import {createHome} from './pages/home/home.js'
import {createInvoiceOperations} from './pages/invoices/operations.js'
import {createInvoices, createInvoiceState} from './pages/invoices/invoices.js'
import {createInvoicePrint} from './pages/invoices/print.js'
import {createInvoiceActivity} from './pages/invoices/activity.js'
import {createGeography} from './pages/geography/geography.js'
import {parse as parseRouteUrl, format as formatRouteUrl, resolveDefaultEntry} from './core/routes.js'
import {createInvoiceRecord} from './pages/invoices/record.js'
import {createInvoiceAdjustments} from './pages/invoices/adjustments.js'
import {createInvoiceLines} from './pages/invoices/lines.js'
import {createInvoicePayments} from './pages/invoices/payments.js'
import {encodeHtml, uiLocale} from './core/locale.js'
import {STATUSES, CHAIN, LIST_ROWS} from './prototype/fixtures/invoices.js'
import {ACCOUNT_LABEL_BY_VIEW} from './prototype/fixtures/navigation.js'
import {CUSTOMER_ROWS, CUSTOMER_REFERENCE, CUSTOMER_SECTIONS, UNIT_ROWS, CUSTOMER_LOOKUP_RESULTS} from './prototype/fixtures/customers.js'
import {CURRENT_USER, EMPLOYEE_DETAILS, CONTACT_DETAILS, LOGIN_LOG_ROWS, RECENT_ACTIVITY_ROWS} from './prototype/fixtures/profile.js'
import {ORGANIZATION_DETAILS, ORGANIZATION_USERS, APPLICATION_SESSIONS, DATABASE_SESSIONS, ORGANIZATION_AUDIT_ROWS, STAFF_OPERATION_ROWS, SYSTEM_HEALTH, SYSTEM_SERVICES} from './prototype/fixtures/organization.js'
import {createDataList} from './components/data-list/list.js'
import {createCustomers} from './pages/customers/customers.js'
import {createProfile} from './pages/profile/profile.js'
import {createOrganization} from './pages/organization/organization.js'
import {createForYou} from './pages/for-you/for-you.js'
import {createNotes} from './pages/notes/notes.js'
import {createActivities} from './pages/activities/activities.js'
import {createEvents} from './pages/events/events.js'
import {createRequests} from './pages/requests/requests.js'
import {PEOPLE as REQUEST_PEOPLE, emailOf} from './pages/requests/model.js'
import {createPeople} from './pages/people/people.js'
import {createPlaceholder} from './pages/placeholder/placeholder.js'
import {createPos} from './pages/pos/pos.js'
import {createPosListStatistics} from './pages/pos/list-statistics.js'
import {createInputMode} from './core/input-mode.js'
import {createMotion} from './core/motion.js'
import {createProTips} from './core/protips.js'
import {setItemMotionController} from './core/item-motion.js'
import {createCompletionWave} from './core/completion-wave.js'
import {createPinStore} from './core/pin-store.js'
import {createLock} from './shell/lock.js'
import {getShifts} from './pages/pos/shift-store.js'
import {createKitchen} from './pages/pos/kitchen.js'
import {createCustomerDisplay} from './pages/pos/customer-display.js'
import {createWaiterDisplay} from './pages/pos/waiter-display.js'
import {createDeliveryOrders} from './pages/pos/delivery-orders.js'
import {createReservations} from './pages/pos/reservations.js'
import {createClearance} from './pages/pos/clearance.js'
import {createReturnPayments} from './pages/pos/return-payments.js'
import {createPosReturn} from './pages/pos/pos-return.js'
import {createCashMovements} from './pages/pos/cash-movements.js'
import {createPosInvoice} from './pages/pos/pos-invoice.js'
import {createPosSettings} from './pages/pos/settings.js'
import {createSignIn} from './pages/signin/signin.js'
import {createOrganizationSessionActions} from './pages/organization/sessions.js'
import {renderCustomerAvatar} from './pages/customers/images.js'
import {createSidebar} from './shell/sidebar.js'
import {createTopbar} from './shell/topbar.js'
import {createShell} from './shell/shell.js'
import {mountListHeads} from './pages/list-heads.js'
import {createRecordChrome, mountRecordHead} from './pages/invoices/chrome.js'
import {createMenus} from './shell/menus.js'
import {createActionOverflow} from './shell/action-overflow.js'
import {createPagers} from './components/record-pager/mount.js'
import {createStatus} from './pages/invoices/status.js'
import {createSearch} from './shell/search.js'
import {createKeyboard} from './shell/keyboard.js'
import {createCustomize} from './shell/customize.js'
import {createAppearanceControls} from './shell/appearance.js'
import {createBackgroundEffects} from './shell/background-effects.js'
import {createLocaleControls} from './shell/locale.js'
import {createContentHost} from './shell/content.js'
import {mountTooltips} from './shell/tooltips.js'
import {createProTipPresenter} from './components/protip.js'
import {mountTabIndicators} from './shell/tab-indicator.js'
import {createInvoiceShortcuts} from './pages/invoices/shortcuts.js'
import {createListRuntime} from './components/data-list/runtime.js'
import {createPageListActions} from './pages/list-actions.js'
import {createListGuard} from './components/data-list/guard.js'
import {createListDates} from './components/data-list/date-fields.js'
import {createListPager} from './components/data-list/footer.js'
import {createInvoiceStatistics} from './pages/invoices/statistics.js'
import {createCustomerStatistics} from './pages/customers/statistics.js'
import {createGeoStatistics} from './pages/geography/statistics.js'
import {createListCharts} from './components/data-list/chart-controller.js'
import {createListStatistics} from './components/data-list/statistics-controller.js'
import {createListViews} from './components/data-list/renderers.js'
import {createListCards} from './pages/list-cards.js'
import {createKanban} from './pages/invoices/kanban.js'
import {createPosOrderStatistics, posOrderFace} from './pages/pos/orders-list.js'
import {createStatusDialogs} from './components/data-list/status-dialogs.js'
import {createScreenParametersDialog} from './components/screen-parameters/screen-parameters.js'
import {createJournalEntryTable} from './components/screen-parameters/journal-entry.js'
import {createListMenus} from './components/data-list/menu-controller.js'
import {createListExport} from './components/data-list/export.js'
import {createListFilters} from './components/data-list/filter-controller.js'
import {createUnitPicker} from './pages/geography/unit-picker.js'
import {createAdvancedSearch} from './pages/advanced-search.js'
import {createPageListBindings} from './pages/list-bindings.js'
import {createRecordFields} from './components/record-fields/fields.js'
import {createContextMenu} from './components/data-list/context-menu.js'
import {createLocale} from './core/locale.js'
import {createAppearance} from './core/appearance.js'
import {createWork} from './core/work.js'
import {createDialogFocus} from './components/dialog/dialog.js'
import {redrawOpenDialogs} from './components/dialog/locale-redraw.js'
import {createToast} from './components/toast/toast.js'
import {dispatchCopyFocusedValue} from './components/data-list/cell-focus.js'
import {createLoading} from './components/loading/loading.js'
import {createSpotlight} from './components/spotlight/spotlight.js'
import {tourStepsFor} from './components/spotlight/tour.js'
import {readPrototypeState, createPrototypeControls} from './prototype/controls.js'
import {findProfileSetting} from './core/profile-settings.js'
import {createCollabStore} from './core/collab-store.js'
import {COLLAB_SEED, PROTOTYPE_NOW, CURRENT_USER_ID, COLLAB_USERS} from './prototype/fixtures/collaboration.js'
import {createCollabPanel, createConfirm} from './components/collab/panel.js'
import {createRelatedItems} from './components/related-items/related-items.js'
import {bindExpandCollapseMotion} from './components/collapsible/bind.js'

const locale = uiLocale
const dialogFocus = createDialogFocus(document)
/* One store for Notes, Activities, Events, Internal Mail and People Data:
   fixtures and the demo clock are injected so core/ never imports them. */
const collabStore = createCollabStore({storage: sessionStorage, seed: COLLAB_SEED, now: () => PROTOTYPE_NOW})
for (const row of collabStore.getPreference('convertedCustomers', [])) {
  if (!CUSTOMER_ROWS.some(existing => existing.customerNo === row.customerNo)) CUSTOMER_ROWS.push(row)
}

// The original's failNext() both read #failsim's checked state AND reset it
// to false on a simulated failure (so the next click succeeds) — shouldFail
// replicates both steps, preserving runWork's exact original behavior.
const work = createWork({
  shouldFail: () => {
    const failsim = document.getElementById('failsim')
    const failed = Boolean(failsim?.checked)
    if (failed && failsim) {
      failsim.checked = false
      failsim.dispatchEvent(new Event('change', {bubbles: true}))
    }
    return failed
  },
})

const {t, formatDate: formatLocaleDate, formatCurrency: formatLocaleCurrency, getLocale, setLocale} = locale
// Prototype spotlight tour (T1 invoice-shell onboarding). Never
// auto-starts: it only runs after an explicit trigger (Help → Take a
// tour, ?tour=1, or the Prototype Controls Start button), and only while
// the Prototype Controls Tour kill switch is ON.
const spotlight = createSpotlight({document, t})

/* Context-aware tour triggers. Help → Take a tour, the Prototype
   Controls Start button, and ?tour=1 all start the tour for the surface
   currently on screen (launchpad overlay wins over the view beneath it);
   ?tour=<surface> (a tour.js registry key, e.g. list, geo-list, pos, events or notes) forces
   one. Unknown surfaces and surfaces without visible targets return
   false so callers can explain instead of starting nothing. */
function currentTourSurface() {
  if (document.querySelector('.lp-view:not([hidden])')) return 'launchpad'
  // contentHost is composed below; this only runs on user/demo triggers,
  // long after module evaluation finished.
  return contentHost.getCurrentContentViewName()
}
function currentTourContext(surface) {
  if (surface === 'pos') return pos.tourContext()
  if (surface === 'record') return {invoiceMode: state.mode, invoiceStatus: state.status}
  if (surface === 'list') return {rowCount: listRuntime.dataListRows('invoice').length}
  if (surface === 'organization') return {role: activeRole, section: organization.currentSection()}
  if (surface === 'geo-record') return {geoEditing: geography.isEditing()}
  if (surface === 'activities') {
    return {featuredActivityOpen: Boolean(document.querySelector('.activities-view [data-card-id="act-1"] [data-card-action="done"]'))}
  }
  if (surface === 'notes') {
    return {listView: Boolean(document.querySelector('.notes-view [data-view-select="list"][aria-checked="true"]'))}
  }
  if (surface === 'notifications') return {hasUnread: notificationItems().some(row => row.unread)}
  return {}
}
function startTourForSurface(surface, invoker) {
  const resolvedSurface = surface ?? currentTourSurface()
  const steps = tourStepsFor(resolvedSurface, currentTourContext(resolvedSurface))
  if (!steps?.length) return false
  return spotlight.start(steps, invoker)
}
function explainNoTour() {
  toast({tone: 'info', title: t('No guided tour for this page yet')})
}
const savedPrototypeState = readPrototypeState(sessionStorage)
const inputMode = createInputMode()
const motion = createMotion()
setItemMotionController(motion)
const toast = createToast(document.getElementById('toasts'), {motion})
const completionWave = createCompletionWave({motion})
const pinStore = createPinStore({email: CURRENT_USER.email})
const proTips = createProTips()
// Wired before createPrototypeControls() restores the harness, so a saved
// simulated device is replayed onto this listener.
const inputDeviceControl = document.getElementById('input-device')
inputDeviceControl?.addEventListener('change', () => inputMode.simulate(inputDeviceControl.value))
inputMode.simulate(savedPrototypeState['input-device'])
let activeRole = savedPrototypeState['active-role'] || 'administrator'
let launchpadEnabled = savedPrototypeState.launchpad !== false
const getLaunchpadEnabled = () => launchpadEnabled
const setLaunchpadEnabled = enabled => {
  launchpadEnabled = Boolean(enabled)
  if (!launchpadEnabled) hideLaunchpad(document.querySelector('.frame'))
  topbar.syncTopbarChrome()
}

/* ---- routing v1: deterministic URL <-> view mapping (core/routes.js).
   parse() runs before the shell exists; the default-entry resolution for
   '/' is the only step that reads launchpad configuration. `bootPlan` is
   also what popstate falls back to for URLs this app does not own (e.g.
   the legacy /concepts/app-shell.html entry). ---- */
const bootRoute = parseRouteUrl(location.pathname, location.search)
const bootPlan = (() => {
  if (bootRoute === null) {
    // Legacy entry document: keep today's boot outcome (Launchpad
    // overlay when enabled, otherwise the invoice list).
    return getLaunchpadEnabled() ? {kind: 'launchpad'} : {id: 'list', data: {}}
  }
  if (bootRoute.defaultEntry) return resolveDefaultEntry({launchpadEnabled: getLaunchpadEnabled()})
  return bootRoute
})()
const bootRenderFlags = bootRoute === null
  ? undefined
  : bootRoute.defaultEntry
    ? (getLaunchpadEnabled() ? {bootToLaunchpad: true} : {bootToLaunchpad: false, skipAutoNav: true})
    : {bootToLaunchpad: false, skipAutoNav: true}
/* Screens that live on a NAV_TREE row: the rail follows the route through
   the row's owning group, so a deep link / Back / Forward lands on exactly
   the state the row click produces. Internal Mail maps to its Help Screens
   row — never to the Account group, which no longer lists it. */
const NAV_ITEM_LABEL_BY_ID = {
  list: 'Sales Invoice',
  'customers-list': 'Customers',
  'geo-list': 'Geographical Structure',
  notifications: 'Notifications',
  notes: 'Notes',
  activities: 'Activities',
  events: 'Events',
  requests: 'Employee Requests',
  people: 'People Data',
  'people-record': 'People Data',
  email: 'Internal Mail',
  pos: 'Point of Sale',
  kitchen: 'Chef display',
  'delivery-orders': 'Follow delivery orders',
  'waiter-display': 'Waiter display',
  'customer-display': 'Customer display',
  reservations: 'Reservations',
  'pos-clearance': 'POS Sales Clearance',
  'pos-invoice': 'POS Invoice',
  'pos-return': 'POS Return',
  'pos-return-payments': 'Cash payment for returns',
  'pos-cash-receipts': 'Cash Receipt Pos',
  'pos-cash-payments': 'Cash Payment Pos',
  'pos-settings': 'POS Settings',
}
/* Rows that exist in more than one group (Activities in CRM and Help
   Screens) need an owning group, or first-match lookup lights up the CRM
   panel when a Help Screens route arrives. */
const NAV_GROUP_LABEL_BY_ID = {
  notifications: 'Help Screens',
  notes: 'Help Screens',
  activities: 'Help Screens',
  events: 'Help Screens',
  requests: 'Experimental',
  people: 'Help Screens',
  'people-record': 'Help Screens',
  email: 'Help Screens',
  pos: 'POS System Management',
  kitchen: 'POS System Management',
  'delivery-orders': 'POS System Management',
  'waiter-display': 'POS System Management',
  'customer-display': 'POS System Management',
  reservations: 'POS System Management',
  'pos-clearance': 'POS System Management',
  'pos-invoice': 'POS System Management',
  'pos-return': 'POS System Management',
  'pos-return-payments': 'POS System Management',
  'pos-cash-receipts': 'POS System Management',
  'pos-cash-payments': 'POS System Management',
  'pos-settings': 'POS System Management',
}
let pendingBootId = bootPlan.kind === 'launchpad' ? 'record' : bootPlan.id
/* Signed-out boot (persisted control, or a direct /signin entry) skips the
   app's own boot navigation: the gate below navigates to the sign-in view
   instead, so the sign-in view IS the boot navigation. Two reasons: an
   in-flight boot navigation would be superseded by the gate's navigate()
   and strand `booted` off (URL sync would never run again), and the URL the
   user asked for must stay in the address bar while they sign in. */
const signedOutAtBoot =
  bootPlan.id === 'signin' || savedPrototypeState['signed-in'] === false
if (signedOutAtBoot) pendingBootId = 'signin'

/* The legacy /concepts/app-shell.html entry must keep working unchanged
   (decision 12) — and it must never change its own URL: a pushState to '/'
   would re-resolve every relative URL (customer avatars, fixture images)
   against the site root. URL sync therefore only runs when the document
   was itself booted from a route ('/' or a deep link). */
const routingEnabled = bootRoute !== null || location.pathname === '/'

let booted = false
let handlingPop = false
let leavingForSignIn = false
let suppressNextPop = false
let routeIdx = 0
let lastNavData

const pushRoute = path => {
  if (!routingEnabled) return
  routeIdx += 1
  history.pushState({routeIdx}, '', path)
}

const syncUrl = (id, data) => {
  lastNavData = data
  if (!booted || handlingPop) return
  /* While the launchpad overlay is open it owns the URL: intermediate
     content-view changes behind it (closing the email detail, pre-rendering
     the target) must not create history entries. The overlay's hide handler
     records the destination instead. */
  if (document.querySelector('.lp-view:not([hidden])')) return
  const path = formatRouteUrl(id, data)
  if (path == null || path === location.pathname + location.search) return
  pushRoute(path)
}

/* Launchpad is an overlay, not a navigation page: its URL sync hangs off
   show/hide rather than onChange. Showing the overlay on the default-entry
   route pushes '/'; hiding it records the destination — the view revealed
   underneath, or the target the caller navigated to (overlay-open clicks
   resolve their content view asynchronously, after hide has run). */
const onLaunchpadShow = () => {
  if (!booted || handlingPop || location.pathname === '/') return
  pushRoute('/')
}
const onLaunchpadHide = target => {
  if (!booted || handlingPop || location.pathname !== '/') return
  /* `target` is either the view revealed underneath (name, resolved with
     the last navigation data) or the {id, data} route plan the caller
     navigated to (app-scoped For You targets). */
  const plan =
    target && typeof target === 'object'
      ? target
      : {id: target ?? contentHost.getCurrentContentViewName(), data: lastNavData}
  const path = formatRouteUrl(plan.id, plan.data)
  if (path != null && path !== '/') pushRoute(path)
}

const localeControls = createLocaleControls({
  onLocaleChange: () => {
    const current = contentHost.getCurrentContentViewName()
    const page = {notes: notesPage, activities: activitiesPage, events: eventsPage, requests: requestsPage, people: peoplePage, 'people-record': peoplePage, email, notifications: notificationsPage}[current]
    page?.refreshLocale?.()
    if (current === 'organization') organization.refreshLocale()
    redrawOpenDialogs()
  },
  t,
  formatLocaleCurrency,
  getLocale,
  setLocale,
  getCurrentContentViewName: () => contentHost.getCurrentContentViewName(),
  stopSearchTyping: (...args) => stopSearchTyping(...args),
  startSearchTyping: (...args) => startSearchTyping(...args),
  getLaunchpadUserName: (...args) => getLaunchpadUserName(...args),
  applyState: (...args) => applyState(...args),
  renderGeoRecord: (...args) => renderGeoRecord(...args),
  getDataListState: () => listRuntime.dataListState,
  renderDataList: (...args) => listRuntime.renderDataList(...args),
  getCustomers: () => customers
})

const {trapFocus, releaseFocus} = dialogFocus

const runWork = work

const contentHost = createContentHost({
  syncPrototypeControlsPage: (...args) => syncPrototypeControlsPage(...args),
  queueSkeletonForCurrentView: (...args) => queueSkeletonForCurrentView(...args),
  applyDataI18n: (...args) => localeControls.applyDataI18n(...args),
  renderCustomerList: (...args) => pageListBindings.renderCustomerList(...args),
  renderGeoList: (...args) => pageListBindings.renderGeoList(...args),
  renderListA: (...args) => pageListBindings.renderListA(...args),
  renderNotifications: () => notificationsPage?.refresh?.(),
  closeAdvancedSearch: (...args) => advancedSearch.closeAdvancedSearch(...args),
  motion,
})

let showContentView = (...args) => contentHost.attachAndShowView(...args)

let syncPrototypeControlsPage = () => {}

const {
  queue: queueSkeletonForCurrentView,
  clear: clearSkeletonOverlays,
  initTickers: initNumberTickers,
} = createLoading({
  getContainer: (...args) => contentHost.currentSkeletonContainer(...args),
  isSimulationEnabled: () => document.getElementById('simulate-loading')?.checked ?? false,
})

const {state, editable, LOCK_COPY, needsSaved, blocked} = createInvoiceState()

const sidebar = createSidebar({
  t,
  getShowContentView: () => showContentView,
  openForYou: (...args) => openForYou(...args),
  getLaunchpadEnabled,
  buildNavLaunchpad: (...args) => buildNavLaunchpad(...args),
  restoreLaunchpadActions: (...args) => restoreLaunchpadActions(...args),
  stopSearchTyping: (...args) => stopSearchTyping(...args),
  hideLaunchpad: (...args) => hideLaunchpad(...args),
  showLaunchpad: (...args) => showLaunchpad(...args),
  syncTopbarChrome: (...args) => topbar.syncTopbarChrome(...args),
  closeEmailView: (...args) => closeEmailView(...args),
  visibleDirtyDataListContext: (...args) => listGuard.visibleDirtyDataListContext(...args),
  guardDataListLeave: (...args) => listGuard.guardDataListLeave(...args),
  motion,
})

const openForYou = async app => {
  /* Highlight the app's rail/panel state exactly like v1's setNavCurrent
     did for the Dashboard tile, then navigate to its For You landing. */
  sidebar.applyNavCurrent(document.querySelector('.side'), app, {forYou: true})
  const allowed = await navigation.navigate('foryou', {app})
  if (!allowed) {
    /* A refused guard must leave the URL and highlight on the view that
       actually stayed on screen: the overlay-hide step already pushed the
       destination before navigation ran. */
    syncUrl(contentHost.getCurrentContentViewName(), lastNavData)
    const currentLabel = NAV_ITEM_LABEL_BY_ID[navigation.current()]
    if (currentLabel) sidebar.applyNavCurrent(document.querySelector('.side'), currentLabel)
  }
}

const home = createHome({buildRailAndPanel: (...args) => sidebar.buildRailAndPanel(...args), findNavGroup: (...args) => sidebar.findNavGroup(...args), setNavCurrent: (...args) => sidebar.setNavCurrent(...args), t, getLocale, getLaunchpadEnabled, syncCustomerPrototypeControls: (...args) => syncPrototypeControlsPage(...args), getCurrentView: () => contentHost.getCurrentContentViewName(), queueSkeletonForCurrentView: (...args) => queueSkeletonForCurrentView(...args), closeEmailView: () => {
    /* Only a real email detail counts as "the email view": closing the
       launchpad must not bounce the content view through 'record'. */
    if (contentHost.getCurrentContentViewName() === 'email') showContentView('record')
  }, visibleGroups: (...args) => sidebar.visibleGroups(...args), getCurrentApp: () => sidebar.getCurrentAppLabel(), closeAllMenus: (...args) => menus.closeAllMenus(...args), onLaunchpadShow, onLaunchpadHide, openForYou: (...args) => openForYou(...args)})

const {buildNavLaunchpad, restoreLaunchpadActions, stopSearchTyping, startSearchTyping, followSearchMotion, hideLaunchpad, getLaunchpadUserName, showLaunchpad, setupAppSwitcher} = home
// The typed search label follows a change of motion while the screen is open.
motion.subscribe(() => document.querySelectorAll('.search-typing-label').forEach(followSearchMotion))

const navigateToProfileSection = (section, setting) => {
  navigation.navigate('profile', setting ? {section, setting} : {section})
  // Mirrors sidebar.js's setNavCurrent: the launchpad overlay's visibility
  // isn't tracked by navigation.js's currentId (the app boots with
  // currentContentViewName === 'record' while the launchpad still shows
  // on top by default), so any navigation trigger outside the sidebar
  // must dismiss it explicitly the same way, or it's left covering the
  // page and intercepting clicks.
  const frame = document.querySelector('.frame')
  const lp = frame && frame.querySelector('.lp-view')
  if (lp && !lp.hidden) hideLaunchpad(frame)
}
const topbar = createTopbar({
  toast,
  t,
  getSideCollapsed: () => sidebar.getSideCollapsed(),
  getLaunchpadEnabled,
  closeAllMenus: (...args) => menus.closeAllMenus(...args),
  openKbd: (...args) => keyboard.openKbd(...args),
  openCustomize: (...args) => customize.openCustomize(...args),
  trapFocus,
  releaseFocus,
  renderSide: (...args) => sidebar.renderSide(...args),
  /* The user menu's Favorites row keys off "the page you are on": routed
     For You/list screens own an explicit label, profile/organization/email
     (and the launchpad overlay, which is a start screen, not a page) own
     none, and *-record views inherit the sidebar's own nav-row label. */
  getCurrentNavLabel: () => {
    if (document.querySelector('.lp-view:not([hidden])')) return null
    const view = contentHost.getCurrentContentViewName()
    if (view === 'foryou') return 'For You'
    /* profile / organization / email own no favorites row of their own —
       checked before the nav-row map, which does know 'email' (its Help
       Screens row) purely so the rail can follow the route. */
    if (view === 'email' || view === 'profile' || view === 'organization') return null
    if (NAV_ITEM_LABEL_BY_ID[view]) return NAV_ITEM_LABEL_BY_ID[view]
    return sidebar.getNavCurrentLabel()
  },
  navigateToProfileSection,
  navigateToOrganizationSection: section => {
    navigation.navigate('organization', {section})
    const frame = document.querySelector('.frame')
    const lp = frame && frame.querySelector('.lp-view')
    if (lp && !lp.hidden) hideLaunchpad(frame)
  },
  onTakeTour: invoker => startTourForSurface(undefined, invoker || document.activeElement),
  onLock: () => lock.lock(),
  onSignOut: () => {
    const toggle = document.getElementById('signed-in')
    if (toggle) {
      toggle.checked = false
      toggle.dispatchEvent(new Event('change', {bubbles: true}))
    }
  },
})

// Keep the topbar labels this module owns (role chip, sidebar tips,
// favorites) in step with applyLocale(); setLocale() fires subscribers
// after the dictionary switches, so retranslate() reads the new language.
locale.subscribe(() => topbar.retranslate())

mountRecordHead({t})
const shell = createShell({
  setupAppSwitcher: (...args) => setupAppSwitcher(...args),
  renderSide: (...args) => sidebar.renderSide(...args),
  bootRenderFlags,
  goToForYou: (...args) => topbar.goToForYou(...args),
  applySideCollapsedState: (...args) => sidebar.applySideCollapsedState(...args),
  toggleSideCollapse: (...args) => sidebar.toggleSideCollapse(...args),
  getLaunchpadEnabled
})
mountListHeads({t})

const menus = createMenus({
  showLaunchpad: (...args) => showLaunchpad(...args),
  getLaunchpadEnabled
})

createActionOverflow(document)

const recordChrome = createRecordChrome({
  getShowContentView: () => showContentView,
  getState: () => state,
  renderActivity: (...args) => renderActivity(...args),
  getModeSel: () => modeSel,
  applyMode: (...args) => applyMode(...args)
})

const pagers = createPagers({

})

const status = createStatus({
  getState: () => state
})

const {drawer, renderCards, renderActivity, openDrawer, closeDrawer} = createInvoiceActivity({state,trapFocus,releaseFocus,closePop: (...args) => status.closePop(...args),closeAllMenus: (...args) => menus.closeAllMenus(...args)})

const {pscrim, openPrintSettings, doPrint, dispose: disposeInvoicePrint} = createInvoicePrint({state, trapFocus, releaseFocus, closeAllMenus: (...args) => menus.closeAllMenus(...args), runWork, toast, clearInlineError: (...args) => clearInlineError(...args), showInlineError: (...args) => showInlineError(...args), applyState: () => applyState()})

const RECORD_SAVERS = [
  {selector: '.design.active .content .lbtn[data-act="Save"]', eligible: () => canInvoiceKeyboardSave(), pending: () => isInvoiceSaving(), save: button => doSave(button)},
  {selector: '.customer-record-view [data-customer-action="save"]', eligible: () => customers.recordPage.canKeyboardSave(), pending: () => false, save: button => button.click()},
  {selector: '#geo-record-chrome [data-geo-record-action="save"]', eligible: () => geography.canKeyboardSave(), pending: () => false, save: button => button.click()},
  {selector: '.people-record-view [data-person-save]', eligible: () => peoplePage.canKeyboardSave(), pending: () => Boolean(document.querySelector('.people-record-view [aria-busy="true"]')), save: button => button.click()},
]

function activeKeyboardSaver({ignoreSearch = false} = {}) {
  if (document.querySelector('.lp-view:not([hidden]), .pos-view:not([hidden])')) return null
  if (isKeyboardModalOpen({ignoreSearch})) return null
  for (const entry of RECORD_SAVERS) {
    const button = [...document.querySelectorAll(entry.selector)]
      .find(isVisible)
    if (button) return {button, save: entry.save, eligible: entry.eligible(), pending: entry.pending()}
  }
  return null
}

// A Save draft click already running keeps its own pending guard;
// the keyboard chord must not commit the same draft a second time.
function emailDraftSaveable() {
  return !collaborationWorking && email.canSavePendingDraft()
}

function runKeyboardSave() {
  if (currentScreen() === 'email') return !collaborationWorking && email.savePendingDraft()
  const target = activeKeyboardSaver()
  if (!target?.eligible || target.pending) return false
  target.save(target.button)
  return true
}

function keyboardSaveAvailable() {
  if (currentScreen() === 'email') return emailDraftSaveable()
  const target = activeKeyboardSaver({ignoreSearch: true})
  return Boolean(target?.eligible && !target.pending)
}

const search = createSearch({
  canKeyboardSave: keyboardSaveAvailable,
  runKeyboardSave,
  canRunBinding: (binding, opener) => binding.id !== 'activity-follow-up' || activitiesPage.canFollowUpFocusedActivity(opener),
  runBinding: (id, opener) => id === 'activity-follow-up' && activitiesPage.followUpFocusedActivity(opener),
  trapFocus,
  releaseFocus,
  actionDialog: action => actionDialog(action),
  toast,
  getState: () => state,
  blocked,
  stopSearchTyping: (...args) => stopSearchTyping(...args),
  startSearchTyping: (...args) => startSearchTyping(...args),
  openDrawer: (...args) => openDrawer(...args),
  openPrintSettings,
  openRDlg: (...args) => openRDlg(...args),
  runAction: (...args) => runAction(...args),
  openScreen: (...args) => sidebar.openScreen(...args),
  openApp: app => openForYou(app),
  getMail: () => collabStore.listEntities('mail').filter(m => m.folder !== 'trash'),
  getNotifications: notificationItems,
  getCustomers: () => CUSTOMER_ROWS,
  getInvoices: () => LIST_ROWS,
  canSearchRecords: () => !document.body.classList.contains('signed-out') && !lock.locked,
  openMail: id => openEmailView(id),
  openNotification: async id => {
    if (await navigation.navigate('notifications')) notificationsPage.openNotification(id)
  },
  openCustomer: no => pageListActions.openCustomerRecord(no, 'view'),
  /* An invoice the prototype holds opens as its record: a list row, or the
     record already loaded in the invoice view. Anything else is not here. */
  openInvoice: no => {
    if (LIST_ROWS.some(row => row.no === no)) {
      pageListActions.dataListActions.invoice.openRecord(no, 'view')
      return true
    }
    if (state.docNo !== no) return false
    showContentView('record')
    return true
  },
  openPlaceholder: (label, app) => showContentView('placeholder', {label, app}),
  openScreenParameters: () => screenParametersDialog.open('Sales Invoice'),
  openProfileSetting: key => {
    const setting = findProfileSetting(key)
    if (setting) navigateToProfileSection(setting.section, setting.key)
  },
})

const {actionDialog, requestLeave: requestInvoiceLeave, rscrim, openRDlg, closeRDlg, showInlineError, clearInlineError, doSave, canKeyboardSave: canInvoiceKeyboardSave, isSaving: isInvoiceSaving, runAction, applyState, gscrim, atRisk, askGuard, runGuarded, modeSel, applyMode, dispose: disposeInvoiceOperations} = createInvoiceOperations({t, trapFocus, state, releaseFocus, closeAllMenus: (...args) => menus.closeAllMenus(...args), closeSearch: (...args) => search.closeSearch(...args), getLocale, encodeHtml, blocked, toast, runWork, doPrint, openSearch: (...args) => search.openSearch(...args), STATUSES, CHAIN, reached: (...args) => status.reached(...args), editable, LOCK_COPY, pop: status.pop, renderPop: (...args) => status.renderPop(...args), drawer, renderCards, renderSearch: (...args) => search.renderSearch(...args), openScreenParameters: () => screenParametersDialog.open('Sales Invoice'), journalEntryTable: {activate: (...args) => journalEntryTable.activate(...args), deactivate: (...args) => journalEntryTable.deactivate(...args)}, completionWave})

let pos
const keyboard = createKeyboard({
  releaseFocus,
  isBarcodeActive: event => pos?.isBarcodeScanActive?.(event) ?? false,
  onBarcodeScan: code => pos?.handleBarcodeScan?.(code),
  onBarcodeCandidateKey: event => pos?.handleBarcodeCandidate?.(event),
  onBarcodeCandidateAbort: () => pos?.handleBarcodeCandidateAbort?.(),
  hideLaunchpad: (...args) => hideLaunchpad(...args),
  closeAllMenus: (...args) => menus.closeAllMenus(...args),
  closePop: (...args) => status.closePop(...args),
  closeDrawer: (...args) => closeDrawer(...args),
  getPscrim: () => pscrim,
  openSearch: (...args) => search.openSearch(...args),
  openActions: (...args) => search.openActions(...args),
  closeSearch: (...args) => search.closeSearch(...args),
  closeRDlg: (...args) => closeRDlg(...args),
  getGscrim: () => gscrim,
  closeCustomize: (...args) => customize.closeCustomize(...args),
  closeAI: (...args) => closeAI(...args),
  isSearchOpen: () => !!document.querySelector('.spanel.open'),
  onBinding: (binding, event) => {
    // Copy runs before the POS dispatch: a POS list's focused cell copies like any other list (#236).
    if (binding.id === 'copy-value') return dispatchCopyFocusedValue({toast, locale})
    if (document.querySelector('.pos-view:not([hidden])')) {
      return pos.handleShortcut?.(binding, event) ?? false
    }
    if (binding.id === 'save') return runKeyboardSave()
    if (binding.id === 'activity-follow-up') return activitiesPage.followUpFocusedActivity()
    if (!document.querySelector('.page-action-bar:not([hidden]) > [data-page-action-bar="record"]:not([hidden])')) return false
    if (binding.id === 'print') {
      const why = blocked('Print')
      if (why) toast({tone: 'info', title: 'Print is not available', body: why})
      else openPrintSettings()
      return true
    }
    if (binding.id === 'new') {
      if (atRisk()) askGuard(null, 'start another invoice')
      else {
        modeSel.value = 'create'
        applyMode('create')
        toast({tone: 'ok', title: 'New invoice started'})
      }
      return true
    }
    return false
  },
  onSequence: id => {
    const screens = {'go-customers': 'Customers', 'go-invoices': 'Sales Invoice', 'go-pos': 'Point of Sale'}
    if (screens[id]) sidebar.openScreen(screens[id])
  }
})

const customize = createCustomize({
  trapFocus,
  releaseFocus,
  toast,
  childrenOf: (...args) => sidebar.childrenOf(...args),
  leavesOf: (...args) => sidebar.leavesOf(...args),
  getForYouGroups: () => sidebar.getForYouGroups(),
  setForYouGroups: value => { sidebar.setForYouGroups(value) },
  renderSide: (...args) => sidebar.renderSide(...args)
})

const appearanceControls = createAppearanceControls({createAppearance, setLaunchpadEnabled, inputMode, motion})
const backgroundEffects = createBackgroundEffects({motion, t, bindRadioKeys: appearanceControls.bindAppearanceRadioKeys})

/* ---- collaboration suite: one panel, one confirm, one Related Items
   component shared by Notes, Activities, Events, People Data and Mail.
   Notes, activities and events open in the shared side panel. People Data
   and mail navigate to their own page, including when opened from a link.
   The person page shares the editor behavior without a scrim or focus trap. ---- */
const collabConfirm = createConfirm()
const collabPanel = createCollabPanel({trapFocus, releaseFocus, confirm: collabConfirm})
const COLLAB_VIEW_BY_TYPE = {note: 'notes', activity: 'activities', event: 'events', person: 'people', mail: 'email'}
/* Filled in once the page factories below exist; see COLL BY_TYPE. */
let collabEditors = {}
/* `options.edit` forwards to the in-place editor: a caller that just
   created the record (Create related, Create event, Schedule follow-up,
   Create activity from a message) opens it in the form, not in the new
   read-only view. */
const openCollabItem = async (ref, options = {}) => {
  if (!(await collabPanel.close())) return
  const openEditor = collabEditors[ref.type]
  if (openEditor && !options.fullPage) {
    openEditor(ref.id, options)
    return
  }
  const view = COLLAB_VIEW_BY_TYPE[ref.type]
  const label = NAV_ITEM_LABEL_BY_ID[view]
  if (label) sidebar.applyNavCurrent(document.querySelector('.side'), label)
  showContentView(view, ref.type === 'mail' ? {messageId: ref.id} : {openId: ref.id})
}
const relatedItems = createRelatedItems({beforeAction, store: collabStore, toast, users: COLLAB_USERS, currentUserId: CURRENT_USER_ID, openItem: (ref, options) => openCollabItem(ref, options)})
// Explicit collaboration actions share the prototype work lifecycle. Local draft
// autosave and navigation do not consume the next-action failure switch.
let collaborationWorking = false
async function beforeAction(button = document.activeElement) {
  if (collaborationWorking) return false
  collaborationWorking = true
  const trigger = button?.matches?.('button') ? button : null
  if (trigger) trigger.disabled = true
  try {
    const ok = await work(trigger, t('Working…'), 150)
    if (ok === null) return false
    if (!ok) toast({tone: 'bad', title: t('Action failed'), body: t('Nothing was changed. Please try again.'), avoid: trigger})
    return ok
  } finally {
    collaborationWorking = false
    if (trigger) trigger.disabled = false
  }
}
const collabDeps = {beforeAction, store: collabStore, toast, panel: collabPanel, related: relatedItems, confirm: collabConfirm, goHome: () => openForYou('Help Screens'), users: COLLAB_USERS, currentUserId: CURRENT_USER_ID}
// Internal mail can also address the request approvers. Other screens keep COLLAB_USERS.
const MAIL_USERS = [...COLLAB_USERS, ...Object.entries(REQUEST_PEOPLE).map(([id, p]) => ({id: `req-${id}`, name: p.name.en, role: p.role, email: emailOf(id)}))]
const email = createEmail({beforeAction, goHome: () => openForYou('Help Screens'), root: document.querySelector('.email-view'), store: collabStore, related: relatedItems, confirm: collabConfirm, users: MAIL_USERS, currentUser: {id: CURRENT_USER_ID, name: CURRENT_USER.name, email: CURRENT_USER.email}, onUnreadChange: () => syncNotifBadge(), navigate: (...args) => showContentView(...args), openItem: (ref, options) => openCollabItem(ref, options), toast})

const reminderClockStartedAt = Date.now()
const notifications = createNotifications({closeAllMenus: (...args) => menus.closeAllMenus(...args), openEmailView: (...args) => openEmailView(...args), closeMenuAndRestoreFocus: (...args) => menus.closeMenuAndRestoreFocus(...args), getEmailMessages: () => email.getInboxRows(),
  getEventReminders: () => collabStore.getPreference('eventReminders', true) ? dueReminders(collabStore.listEntities('event'), CURRENT_USER_ID, new Date((eventInstant(collabStore.now().slice(0, 16), DEFAULT_EVENT_ZONE) ?? Date.parse(collabStore.now())) + Date.now() - reminderClockStartedAt).toISOString(), collabStore.getPreference('readEventReminders', [])) : [],
  openEventReminder: async event => {
    if (!(await collabPanel.close())) return
    collabStore.setPreference('readEventReminders', [...new Set([...collabStore.getPreference('readEventReminders', []), event.reminderId])])
    showContentView('events', {openId: event.seriesId, occurrenceKey: event.occurrenceKey})
  },
})

const {syncNotifBadge} = notifications
/* Mail read/unread, sends and Reset all go through the store. */
collabStore.subscribe(() => syncNotifBadge())

const {openEmailView, closeEmailView} = email

const notesPage = createNotes(collabDeps)
const activitiesPage = createActivities({...collabDeps, openItem: (ref, options) => openCollabItem(ref, options), composeMailFor: ref => email.composeLinked(ref)})
const eventsPage = createEvents(collabDeps)
const requestsPage = createRequests({toast, trapFocus, releaseFocus, mail: {users: COLLAB_USERS, compose: (...args) => email.composeInSheet(...args), close: () => email.closeSheet(), open: id => email.openEmailView(id)}})
const peoplePage = createPeople({...collabDeps, completionWave, navigate: (...args) => navigation.navigate(...args), getTable: () => listRuntime.dataListInstances.people,
  customers: () => CUSTOMER_ROWS,
  openCustomer: (id, person, onSaved) => {
    customers.recordPage.openRecord(id || null, id ? 'view' : 'create', {CUSTOMER_SECTIONS,
      prefill: person ? {customerName: person.nameEn, contactPhone: person.contacts?.find(contact => contact.kind !== 'email')?.value || '', contactEmail: person.contacts?.find(contact => contact.kind === 'email')?.value || ''} : null,
      onSaved: row => {
        const rows = collabStore.getPreference('convertedCustomers', []).filter(existing => existing.customerNo !== row.customerNo)
        collabStore.setPreference('convertedCustomers', [...rows, row])
        onSaved?.(row)
      },
    })
    return navigation.navigate('customer-record')
  },
})
/* Which factory owns an in-place open. Mail is absent on purpose: its
   reader and composer live on the mail screen, so those refs fall through
   to navigation in openCollabItem. */
collabEditors = {
  note: (id, options) => notesPage.openNote(id, options),
  activity: (id, options) => activitiesPage.openActivity(id, {}, options),
  event: (id, options) => eventsPage.openEvent(id, {}, options),
  person: (id, options) => peoplePage.openPerson(id, options),
}

topbar.bind()

const assistant = createAssistant({trapFocus, releaseFocus, closeAllMenus: (...args) => menus.closeAllMenus(...args), toast, motion, completionWave})

const {closeAI} = assistant

const invoiceShortcuts = createInvoiceShortcuts({
  getState: () => state,
  renderActivity: (...args) => renderActivity(...args)
})

recordChrome.bind()

const geography = createGeography({root: document.querySelector('.geo-record-view'), getList: () => listRuntime.dataListInstances.geo, t, dataListIcon: (...args) => listRuntime.dataListIcon(...args), trapFocus, releaseFocus, toast, showContentView: (...args) => showContentView(...args), renderGeoList: (...args) => pageListBindings.renderGeoList(...args), openNewDataListRecord: (...args) => pageListActions.openNewDataListRecord(...args), openPrintSettings, openAdvancedSearch: (...args) => advancedSearch.openAdvancedSearch(...args), openGeoStatusDialog: (row, options) => statusDialogs.openGeoStatusDialog(row, options), openScreenParameters: () => screenParametersDialog.open('Geographical Structure'), completionWave})

const {renderGeoRecord, openGeoRecord, closeGeoParentPicker, closeGeoHierarchyDialog} = geography

const listFilters = createListFilters({
  t,
  trapFocus,
  releaseFocus,
  toast,
  getDataListStorage: () => listRuntime.dataListStorage,
  saveDataListLayout: (...args) => listRuntime.saveDataListLayout(...args),
  getDataListState: () => listRuntime.dataListState,
  renderDataList: (...args) => listRuntime.renderDataList(...args),
  dataListIcon: (...args) => listRuntime.dataListIcon(...args),
  dateFilterLabel: (...args) => listDates.dateFilterLabel(...args),
  refreshDataListForContext: (...args) => listRuntime.refreshDataListForContext(...args),
  renderDataFilterModalDateField: (...args) => listDates.renderDataFilterModalDateField(...args)
})

const listViews = createListViews({
  t,
  computeDataListLayoutDirty: (...args) => listRuntime.computeDataListLayoutDirty(...args),
  getDataListState: () => listRuntime.dataListState,
  dataListIcon: (...args) => listRuntime.dataListIcon(...args),
  dataListRows: (...args) => listRuntime.dataListRows(...args),
  invoiceStatusBadge: (...args) => listCards.invoiceStatusBadge(...args),
  renderDataRecordCard: (...args) => listCards.renderDataRecordCard(...args),
  refreshDataListForContext: (...args) => listRuntime.refreshDataListForContext(...args),
  renderCustomerAvatar,
  invoiceStatusTransitions: () => kanban.INVOICE_STATUS_TRANSITIONS
})

const pageListActions = createPageListActions({
  getShowContentView: () => showContentView,
  getState: () => state,
  applyState,
  applyMode,
  openGeoRecord: (...args) => openGeoRecord(...args),
  applyDataListToolbarCommand: (...args) => listRuntime.applyDataListToolbarCommand(...args),
  getCustomers: () => customers,
  getPeople: () => peoplePage,
  invoiceListStatistics: (...args) => invoiceStatistics.invoiceListStatistics(...args),
  customerListStatistics: (...args) => customerStatistics.customerListStatistics(...args),
  geoListStatistics: (...args) => geoStatistics.geoListStatistics(...args),
  dataRecordCardModel: (...args) => listCards.dataRecordCardModel(...args),
  moveInvoiceKanbanCard: (...args) => kanban.moveInvoiceKanbanCard(...args)
})

const listRuntime = createListRuntime({
  locale,
  t,
  toast,
  initNumberTickers: (...args) => initNumberTickers(...args),
  openPrintSettings,
  openGeoRecord: (...args) => openGeoRecord(...args),
  openStatusDialog: (context, row, targetStatusOrCommand) =>
    context === 'invoice'
      ? statusDialogs.openInvoiceStatusDialog(row, targetStatusOrCommand)
      : context === 'geo'
        ? statusDialogs.openGeoStatusDialog(row, {command: targetStatusOrCommand})
        : statusDialogs.openCustomerStatusDialog(row, {command: targetStatusOrCommand}),
  getDataListActions: () => pageListActions.dataListActions,
  guardDataListLeave: (...args) => listGuard.guardDataListLeave(...args),
  dateFilterLabel: (...args) => listDates.dateFilterLabel(...args),
  renderDataListDatePresetOptions: (...args) => listDates.renderDataListDatePresetOptions(...args),
  syncShellListPager: (...args) => listPager.syncShellListPager(...args),
  renderDataListChart: (...args) => listCharts.renderDataListChart(...args),
  renderDataListStatistics: (...args) => listStatistics.renderDataListStatistics(...args),
  renderDataListGroupTrigger: (...args) => listStatistics.renderDataListGroupTrigger(...args),
  renderDataListGroupingBar: (...args) => listStatistics.renderDataListGroupingBar(...args),
  renderDataListHeader: (...args) => listViews.renderDataListHeader(...args),
  renderDataListBody: (...args) => listViews.renderDataListBody(...args),
  openQuickView: (...args) => listViews.openQuickView(...args),
  renderDataListCards: (...args) => listViews.renderDataListCards(...args),
  renderDataListAdaptiveRecord: (...args) => listViews.renderDataListAdaptiveRecord(...args),
  getINVOICE_STATUS_TRANSITIONS: () => kanban.INVOICE_STATUS_TRANSITIONS,
  renderDataListKanban: (...args) => kanban.renderDataListKanban(...args),
  positionDataMenu: (...args) => listMenus.positionDataMenu(...args),
  applyFrozenDataListColumns: (...args) => listMenus.applyFrozenDataListColumns(...args),
  applyDataListFilterClick: (...args) => listFilters.applyDataListFilterClick(...args),
  applyDataListToolbarClick: (...args) => listFilters.applyDataListToolbarClick(...args),
  resolvedDataListStatisticsConcept: (...args) => listMenus.resolvedDataListStatisticsConcept(...args),
  activeDataListStatisticsConcept: (...args) => listMenus.activeDataListStatisticsConcept(...args),
  renderDataPageManageMenu: (...args) => listMenus.renderDataPageManageMenu(...args),
  renderGeoList: (...args) => pageListBindings.renderGeoList(...args)
})

// Explicit diagnostic export used by lifecycle tests; importing this module reuses the mounted app.
export const dataListInstances = listRuntime.dataListInstances

appearanceControls.setDataListChartRefreshReady(true)

const listGuard = createListGuard({
  trapFocus,
  releaseFocus,
  saveDataListLayout: (...args) => listRuntime.saveDataListLayout(...args),
  getDataListState: () => listRuntime.dataListState,
  toast
})

const recordFields = createRecordFields()

const customerDependencies = {
  templates: {
    listInstance: listRuntime.dataListInstances.customer,
    listRoot: document.getElementById('customer-list-canvas'),
    listFooter: document.getElementById('customer-list-fnav'),
    recordRoot: document.querySelector('.customer-record-view'),
  },
  locale,
  appearance: null,
  dialogs: {trapFocus, releaseFocus},
  toast,
  work: runWork,
  navigate: null,
  createList: createDataList,
  record: {
    t,
    encodeHtml,
    showContentView: (...args) => showContentView(...args),
    applyRecordValueDirections: (...args) => recordFields.applyRecordValueDirections(...args),
    customerRows: CUSTOMER_ROWS,
    customerReference: CUSTOMER_REFERENCE,
    lookupResults: CUSTOMER_LOOKUP_RESULTS,
    unitRows: UNIT_ROWS,
    openCustomerRecord: (...args) => pageListActions.openCustomerRecord(...args),
    openCustomerSearch: (...args) => advancedSearch.openCustomerSearch(...args),
    openPrintSettings,
    openCustomerStatusDialog: (row, options) => statusDialogs.openCustomerStatusDialog(row, options),
    openScreenParameters: () => screenParametersDialog.open('Customer'),
    closeAllMenus: (...args) => menus.closeAllMenus(...args),
    completionWave,
  },
}

const customers = createCustomers(customerDependencies)

const profile = createProfile({
  root: document.querySelector('.profile-view'),
  encodeHtml,
  currentUser: CURRENT_USER,
  employeeDetails: EMPLOYEE_DETAILS,
  contactDetails: CONTACT_DETAILS,
  loginLogRows: LOGIN_LOG_ROWS,
  activityRows: RECENT_ACTIVITY_ROWS,
  storage: sessionStorage,
  toast,
  trapFocus: dialogFocus.trapFocus,
  releaseFocus: dialogFocus.releaseFocus,
  pinStore,
  proTips,
  syncAppearanceControls: () => {
    appearanceControls.syncAppearanceControls()
    backgroundEffects.syncSettings()
  },
  bindAppearanceSection: () => {
    appearanceControls.bindAppearanceSection()
    backgroundEffects.bindSettings()
  },
  applyDataI18n: () => localeControls.applyDataI18n(),
  languageControls: {
    getSelected: () => localeControls.getSelectedLanguage(),
    select: code => localeControls.selectLanguage(code),
  },
  onSectionChange: section => syncUrl('profile', {section}),
})

const organization = createOrganization({
  root: document.querySelector('.organization-view'),
  role: activeRole,
  fixtures: {
    details: ORGANIZATION_DETAILS,
    users: ORGANIZATION_USERS,
    applicationSessions: APPLICATION_SESSIONS,
    databaseSessions: DATABASE_SESSIONS,
    auditRows: ORGANIZATION_AUDIT_ROWS,
    staff: STAFF_OPERATION_ROWS,
    health: SYSTEM_HEALTH,
    services: SYSTEM_SERVICES,
  },
  storage: sessionStorage,
  toast,
  encodeHtml,
  dataListIcon: (...args) => listRuntime.dataListIcon(...args),
  dataListInstances: {
    orgUsers: listRuntime.dataListInstances.orgUsers,
    orgAppSessions: listRuntime.dataListInstances.orgAppSessions,
    orgDbSessions: listRuntime.dataListInstances.orgDbSessions,
    orgAudit: listRuntime.dataListInstances.orgAudit,
    orgStaff: listRuntime.dataListInstances.orgStaff,
  },
  trapFocus,
  releaseFocus,
  createSessionActions: createOrganizationSessionActions,
  applyDataI18n: () => localeControls.applyDataI18n(),
  onAccessDenied: () => navigation.navigate('profile'),
})

const forYou = createForYou({t})

/* "Not in this prototype": what a nav row, quick-list entry or search
   result without a screen opens. */
const customerDisplay = createCustomerDisplay({t, locale})
const waiterDisplay = createWaiterDisplay({t, locale, listInstance: listRuntime.dataListInstances.posWaiter})
const placeholder = createPlaceholder({t, locale, openForYou: app => openForYou(app)})
pos = createPos({t, locale, inputMode, completionWave, formatCurrency: formatLocaleCurrency, formatDate: formatLocaleDate, toast, trapFocus, releaseFocus, listInstance: listRuntime.dataListInstances.pos, ordersListInstance: listRuntime.dataListInstances.posOrders, navigate: (...args) => navigation.navigate(...args), onLock: () => lock.lock(), offerPin: then => lock.offerPin(then), showMoveBlocked: options => kanban.openKanbanBlockedDialog(options), tour: {
  start: invoker => startTourForSurface('pos', invoker),
  dismiss: () => spotlight.dismiss(),
  isActive: () => spotlight.isActive(),
  isEnabled: () => spotlight.isEnabled()
}})
const kitchen = createKitchen({t, locale, formatDate: formatLocaleDate, toast, trapFocus, releaseFocus, listInstance: listRuntime.dataListInstances.kitchen})
const deliveryOrders = createDeliveryOrders({t, locale, formatCurrency: formatLocaleCurrency, toast, trapFocus, releaseFocus, listInstance: listRuntime.dataListInstances.deliveryOrders})
const reservations = createReservations({t, locale, toast, navigate: (...args) => navigation.navigate(...args), listInstance: listRuntime.dataListInstances.posReservations})
const clearance = createClearance({t, locale, formatCurrency: formatLocaleCurrency, formatDate: formatLocaleDate, toast, trapFocus, releaseFocus, listInstance: listRuntime.dataListInstances.posClearance})
const posInvoice = createPosInvoice({t, locale, formatCurrency: formatLocaleCurrency, formatDate: formatLocaleDate, trapFocus, releaseFocus, listInstance: listRuntime.dataListInstances.posInvoices})
const posReturn = createPosReturn({t, locale, formatCurrency: formatLocaleCurrency, formatDate: formatLocaleDate, trapFocus, releaseFocus, listInstance: listRuntime.dataListInstances.posReturns})
const [cashReceipts, cashPayments] = [['in', 'posCashReceipts'], ['out', 'posCashPayments']].map(([type, context]) => createCashMovements({type, t, locale, formatCurrency: formatLocaleCurrency, formatDate: formatLocaleDate, trapFocus, releaseFocus, listInstance: listRuntime.dataListInstances[context]}))
const returnPayments = createReturnPayments({t, locale, formatCurrency: formatLocaleCurrency, formatDate: formatLocaleDate, toast, navigate: (...args) => navigation.navigate(...args), trapFocus, releaseFocus, listInstance: listRuntime.dataListInstances.posRefunds})
const posSettings = createPosSettings({t, locale, formatCurrency: formatLocaleCurrency, inputMode, toast, navigate: (...args) => navigation.navigate(...args)})

/* Sign-in view (Slack-style minimal concept). onSignIn flips the session
   control through the same change event a manual toggle produces, so the
   gate, chrome, and persistence below all run identically. getElementById
   (not a module const) keeps this closure free of declaration-order
   coupling — it only ever runs on user action, long after boot. */
const signInView = document.querySelector('.signin-view')
const signin = createSignIn({
  root: signInView,
  t,
  toast,
  onSignIn: identity => {
    if (identity.email !== CURRENT_USER.email) return
    topbar.setIdentity(CURRENT_USER)
    profile.setIdentity(CURRENT_USER)
    toast({tone: 'ok', title: t('Signed in')})
    const toggle = document.getElementById('signed-in')
    if (toggle) {
      toggle.checked = true
      toggle.dispatchEvent(new Event('change', {bubbles: true}))
    }
  },
  subscribe: callback => locale.subscribe(callback),
})

const notificationsPage = createNotificationsPage({
  templates: {
    listRoot: null, // Will be set in activate
    listFooter: null
  },
  t,
  trapFocus: dialogFocus.trapFocus,
  releaseFocus: dialogFocus.releaseFocus,
  toast,
  work: runWork,
  navigate: (...args) => showContentView(...args),
  createList: createDataList,
  listInstance: listRuntime.dataListInstances.notifications,
  detailList: listRuntime.dataListInstances.notificationDetail,
  dialogs: {trapFocus: dialogFocus.trapFocus, releaseFocus: dialogFocus.releaseFocus},
})

const listDates = createListDates({
  t,
  formatLocaleDate,
  getAppLocale: () => localeControls.getAppLocale(),
  dataListIcon: (...args) => listRuntime.dataListIcon(...args)
})

const listPager = createListPager({
  t,
  applyDataListRowAction: (...args) => listRuntime.applyDataListRowAction(...args),
  getDataListState: () => listRuntime.dataListState,
  renderDataList: (...args) => listRuntime.renderDataList(...args),
  dataListIcon: (...args) => listRuntime.dataListIcon(...args),
  dataListRows: (...args) => listRuntime.dataListRows(...args),
  renderDataListAdaptiveFooterActions: (...args) => listViews.renderDataListAdaptiveFooterActions(...args)
})

const listStatistics = createListStatistics({
  locale,
  t,
  getDataListState: () => listRuntime.dataListState,
  dataListIcon: (...args) => listRuntime.dataListIcon(...args),
  invoiceListStatistics: (...args) => invoiceStatistics.invoiceListStatistics(...args),
  customerListStatistics: (...args) => customerStatistics.customerListStatistics(...args),
  geoListStatistics: (...args) => geoStatistics.geoListStatistics(...args),
  posOrderStatistics: (...args) => posOrderStatistics.posOrderStatistics(...args),
  // Resolved on use: the factories are created just below.
  posListStatistics: Object.fromEntries(['posInvoices', 'posReturns', 'posCashReceipts', 'posCashPayments', 'posRefunds', 'posReservations', 'posClearance', 'deliveryOrders', 'kitchen', 'posWaiter'].map(context => [context, rows => posListStatistics[context](rows)])),
  resolvedDataListStatisticsConcept: (...args) => listMenus.resolvedDataListStatisticsConcept(...args)
})

const posOrderStatistics = createPosOrderStatistics({
  sourceCount: () => listRuntime.dataListState.posOrders?.sourceRows.length ?? 0,
  dataListPercent: (...args) => listStatistics.dataListPercent(...args),
  formatCurrency: formatLocaleCurrency
})

const posListStatistics = createPosListStatistics({
  t,
  dataListPercent: (...args) => listStatistics.dataListPercent(...args),
  formatCurrency: formatLocaleCurrency,
  sourceCount: context => listRuntime.dataListState[context]?.sourceRows.length ?? 0,
})

const invoiceStatistics = createInvoiceStatistics({
  dataListPercent: (...args) => listStatistics.dataListPercent(...args),
  formatCurrency: formatLocaleCurrency
})

const customerStatistics = createCustomerStatistics({
  dataListPercent: (...args) => listStatistics.dataListPercent(...args)
})

const geoStatistics = createGeoStatistics({
  dataListPercent: (...args) => listStatistics.dataListPercent(...args)
})

const listCharts = createListCharts({
  locale,
  t,
  getDataListChartRefreshReady: () => appearanceControls.getDataListChartRefreshReady(),
  getDataListState: () => listRuntime.dataListState,
  dataListIcon: (...args) => listRuntime.dataListIcon(...args),
  refreshDataListForContext: (...args) => listRuntime.refreshDataListForContext(...args)
})

appearanceControls.setOnRefreshCharts((...args) => listCharts.refreshOpenDataListCharts(...args))

const listCards = createListCards({
  dataListIcon: (...args) => listRuntime.dataListIcon(...args),
  getSharedViewDeps: () => listViews.sharedViewDeps,
  invoiceStatusKey: (...args) => kanban.invoiceStatusKey(...args)
})

const kanban = createKanban({
  trapFocus,
  releaseFocus,
  toast,
  renderDataList: (...args) => listRuntime.renderDataList(...args),
  renderDataListRowActions: (...args) => listViews.renderDataListRowActions(...args),
  kanbanFaces: {posOrders: row => posOrderFace(row, t), kitchen: row => row.face, deliveryOrders: row => row.face}
})

const statusDialogs = createStatusDialogs({
  trapFocus,
  releaseFocus,
  toast,
  renderDataList: (...args) => listRuntime.renderDataList(...args)
})

const screenParametersDialog = createScreenParametersDialog({
  trapFocus,
  releaseFocus,
  dataListInstance: listRuntime.dataListInstances.screenParameters
})

const journalEntryTable = createJournalEntryTable({
  encodeHtml,
  dataListInstance: listRuntime.dataListInstances.journal
})

// Prototype control for the journal dialog's unbalanced state. Attached
// here, before createPrototypeControls() runs its restore below, so the
// replayed `change` event from a saved "on" state lands on this listener.
const journalUnbalancedControl = document.getElementById('journal-unbalanced')
journalUnbalancedControl?.addEventListener('change', () => {
  journalEntryTable.setUnbalanced(journalUnbalancedControl.checked)
})

const listMenus = createListMenus({
  t,
  toast,
  computeDataListLayoutDirty: (...args) => listRuntime.computeDataListLayoutDirty(...args),
  applyDataListRowAction: (...args) => listRuntime.applyDataListRowAction(...args),
  applyDataListToolbarCommand: (...args) => listRuntime.applyDataListToolbarCommand(...args),
  saveDataListLayout: (...args) => listRuntime.saveDataListLayout(...args),
  resetDataListLayout: (...args) => listRuntime.resetDataListLayout(...args),
  getDataListState: () => listRuntime.dataListState,
  renderDataList: (...args) => listRuntime.renderDataList(...args),
  dataListIcon: (...args) => listRuntime.dataListIcon(...args),
  openDataExport: (...args) => listExport.openDataExport(...args)
})

const listExport = createListExport({
  t,
  trapFocus,
  releaseFocus,
  toast,
  getDataListState: () => listRuntime.dataListState,
  dataListRows: (...args) => listRuntime.dataListRows(...args)
})

const pageListBindings = createPageListBindings({
  getShowContentView: () => showContentView,
  renderGeoRecord: (...args) => renderGeoRecord(...args),
  closeGeoParentPicker: (...args) => closeGeoParentPicker(...args),
  closeGeoHierarchyDialog: (...args) => closeGeoHierarchyDialog(...args),
  openNewDataListRecord: (...args) => pageListActions.openNewDataListRecord(...args),
  getDataListState: () => listRuntime.dataListState,
  renderDataList: (...args) => listRuntime.renderDataList(...args),
  guardDataListLeave: (...args) => listGuard.guardDataListLeave(...args),
  closeDataExport: (...args) => listExport.closeDataExport(...args),
  closeKanbanBlockedDialog: (...args) => kanban.closeKanbanBlockedDialog(...args),
  closeUnitPicker: (...args) => unitPicker.closeUnitPicker(...args),
  closeDataFilterModal: (...args) => listFilters.closeDataFilterModal(...args),
  openCustomerRecord: (...args) => pageListActions.openCustomerRecord(...args),
  getGeoFilterScrim: () => listFilters.geoFilterScrim,
  getUnitPickerScrim: () => unitPicker.unitPickerScrim,
  getKanbanBlockedScrim: () => kanban.kanbanBlockedScrim,
  getDataExportScrim: () => listExport.dataExportScrim
})

const unitPicker = createUnitPicker({
  trapFocus,
  releaseFocus,
  dataListIcon: (...args) => listRuntime.dataListIcon(...args)
})

const advancedSearch = createAdvancedSearch({
  trapFocus,
  releaseFocus,
  openGeoRecord: (...args) => openGeoRecord(...args),
  renderCustomerList: (...args) => pageListBindings.renderCustomerList(...args),
  openCustomerRecord: (...args) => pageListActions.openCustomerRecord(...args)
})

listMenus.bind()

pageListBindings.bind()

const {addPaymentMethodRow, dispose: disposeInvoicePayments} = createInvoicePayments({connectRecordLabels: (...args) => recordFields.connectRecordLabels(...args), applyRecordValueDirections: (...args) => recordFields.applyRecordValueDirections(...args), applyState})

const {addItemRow, recalcTotalQty, dispose: disposeInvoiceLines} = createInvoiceLines({applyRecordValueDirections: (...args) => recordFields.applyRecordValueDirections(...args), applyState})

const {recalcInvoiceSummary, addInvoiceAdjustment, dispose: disposeInvoiceAdjustments} = createInvoiceAdjustments({applyRecordValueDirections: (...args) => recordFields.applyRecordValueDirections(...args), applyState})

const {render: renderRecordA, dispose: disposeRecordTabs} = createInvoiceRecord({connectRecordLabels: (...args) => recordFields.connectRecordLabels(...args), applyRecordValueDirections: (...args) => recordFields.applyRecordValueDirections(...args), addPaymentMethodRow, addItemRow, addInvoiceAdjustment, recalcInvoiceSummary})

const invoices = createInvoices({
  templates: {
    listRoot: document.querySelector('.list-view'), listCanvas: document.getElementById('list-canvas'),
    listFooter: document.getElementById('list-fnav'), listInstance: listRuntime.dataListInstances.invoice,
    recordRoots: [...document.querySelector('.page-content').children].filter(element => !element.matches('.email-view,.list-view,.customer-list-view,.customer-record-view,.geo-list-view,.geo-record-view,.profile-view,.organization-view,.foryou-view,.notes-view,.activities-view,.events-view,.people-view,.people-record-view')),
  }, state, operations: {applyState, applyMode, modeSel, requestLeave: requestInvoiceLeave},
  record: {render: renderRecordA, dispose: () => { disposeInvoiceOperations(); disposeInvoicePrint(); disposeRecordTabs(); disposeInvoiceLines(); disposeInvoicePayments(); disposeInvoiceAdjustments() }},
})

const pageRegistry = new Map([
  ['launchpad', home],
  ['record', invoices.recordPage],
  ['list', invoices.listPage],
  ['customers-list', customers.listPage],
  ['customer-record', customers.recordPage],
  ['geo-list', geography.listPage],
  ['geo-record', geography.recordPage],
  ['email', email],
  ['notifications', notificationsPage],
  ['profile', profile],
  ['organization', organization],
  ['foryou', forYou],
  ['notes', notesPage],
  ['activities', activitiesPage],
  ['events', eventsPage],
  ['requests', requestsPage],
  ['people', peoplePage],
  ['people-record', peoplePage.recordPage],
  ['placeholder', placeholder],
  ['pos', pos],
  ['kitchen', kitchen],
  ['delivery-orders', deliveryOrders],
  ['waiter-display', waiterDisplay],
  ['customer-display', customerDisplay],
  ['reservations', reservations],
  ['pos-clearance', clearance],
  ['pos-invoice', posInvoice],
  ['pos-return', posReturn],
  ['pos-return-payments', returnPayments],
  ['pos-cash-receipts', cashReceipts],
  ['pos-cash-payments', cashPayments],
  ['pos-settings', posSettings],
  ['signin', signin],
])

/* The rail follows the route. Profile and Organization Center are screens of
   the shell itself — they have pages and URLs but no app — so they never
   enter the launchpad or the app switcher; the sidebar keeps them in one
   Account group instead, and this is what puts that group on screen whenever
   one of them is current (boot deep link, avatar menu, Back/Forward, the role
   gate) and hands the rail back to the owning app when the route leaves them.
   Every other routed screen that lives on a NAV_TREE row (Sales Invoice,
   Customers, Geographical Structure, and all the Help Screens rows including
   Internal Mail) follows the same rule from the other side: whichever group
   owns the row is the group on screen, and the row itself is current — no
   matter how the navigation arrived (rail click, boot deep link, a
   notification, a related-item jump, Back/Forward). */
const syncRailToRoute = (id, data) => {
  const side = document.querySelector('.side')
  const root = side && side.querySelector('.nc2')
  if (!root) return
  const accountLabel = ACCOUNT_LABEL_BY_VIEW[id]
  if (accountLabel) {
    root.selectAccount(accountLabel)
    return
  }
  /* A placeholder names its row and owning app in its own route data. */
  const label = id === 'placeholder' ? data?.label : NAV_ITEM_LABEL_BY_ID[id]
  const groupLabel = id === 'placeholder' ? data?.app : NAV_GROUP_LABEL_BY_ID[id]
  const group = label && sidebar.findNavGroup(label, groupLabel)
  if (!group) return
  /* Re-point the rail at the route's owning group when it is showing a
     different one — the Account group releasing on the way out, or any
     other app's panel still up when a deep link or programmatic navigation
     lands on one of these rows. Then the row becomes current every time:
     the highlight is cheap and must not depend on whether a group switch
     just happened (the old release-only gate left in-app arrivals — e.g.
     Notifications -> Internal Mail, or any help-screens view opened from
     elsewhere — with no current row at all). */
  const released = root.releaseAccountGroup(group[0])
  if (!released && !root.showingApp(group[0])) {
    root.activateByLabel(group[0], {targetRoute: {id, data}, keepLayout: true})
  }
  sidebar.applyNavCurrent(side, label, {groupLabel})
}

const navigation = createNavigation({
  resolvePage: id => pageRegistry.get(id),
  /* Contract C1: the list-layout guard first, then the page's own
     requestLeave() (true when it has none). Either one can refuse. A guard
     that throws or rejects counts as a refusal, so a broken hook can never
     let unsaved work be discarded or surface as an unhandled rejection. */
  requestLeave: async fromId => {
    // The lock screen signs out without asking: nothing is discarded, and the
    // question would sit under a screen that is about to be covered.
    if (leavingForSignIn) return true
    try {
      return (
        (await listGuard.requestPageLeave(fromId)) && (await (pageRegistry.get(fromId)?.requestLeave?.() ?? true))
      )
    } catch (error) {
      console.error(error)
      return false
    }
  },
  showPage(page) {
    if (page.id === 'launchpad') return
    contentHost.attachAndShowView(page.id)
  },
  onChange: (id, data) => {
    if (id === 'signin') leavingForSignIn = false
    contentHost.onNavigationChange(id)
    syncUrl(id, data)
    syncRailToRoute(id, data)
    /* The boot navigation itself must never create a history entry: flip
       `booted` only after its URL sync has run (and been skipped). */
    if (!booted && id === pendingBootId) {
      booted = true
      history.replaceState({routeIdx}, '')
    }
  },
})

showContentView = (name, data) => {
  /* While signed out the gate owns the view: rail clicks are hidden, but
     boot-time microtasks and internal calls are not — none of them may
     replace the sign-in view. */
  if (document.body.classList.contains('signed-out') && name !== 'signin') return
  navigation.navigate(name, data)
}

contentHost.setContentViewDeferralReady(true)

if (signedOutAtBoot) {
  // The session gate further down performs the boot navigation to the
  // sign-in view (and remembers bootPlan as the post-sign-in destination).
  // Hide the shell chrome from the first line that can navigate, so no
  // construction-time call can show an app view before the gate runs.
  document.body.classList.add('signed-out')
} else if (bootRoute === null || (bootRoute.defaultEntry && getLaunchpadEnabled())) {
  // Legacy entry document, and the launchpad flavor of the default entry:
  // exactly today's boot navigation (record under the Launchpad overlay,
  // or the auto-nav microtask to the invoice list when the overlay is off).
  navigation.navigate(contentHost.getCurrentContentViewName())
} else if (bootPlan.id === 'foryou' && bootPlan.data?.app) {
  // App landing: select the app in the rail/panel (so highlight, current-app
  // state, and the panel's For You row agree), then show its For You screen.
  const side = document.querySelector('.side')
  const appRoute = {id: 'foryou', data: {app: bootPlan.data.app}}
  side.querySelector('.nc2')?.activateByLabel(bootPlan.data.app, {targetRoute: appRoute})
  sidebar.applyNavCurrent(side, bootPlan.data.app, {forYou: true})
  navigation.navigate('foryou', bootPlan.data)
} else if (NAV_ITEM_LABEL_BY_ID[bootPlan.id]) {
  // Routed screens that live on the sidebar rail boot through setNavCurrent
  // so the highlight and the view come up together.
  sidebar.setNavCurrent(document.querySelector('.side'), NAV_ITEM_LABEL_BY_ID[bootPlan.id])
} else {
  // profile / organization — no app of their own: the navigation's onChange
  // above puts their shared Account group on the sidebar rail. (Internal Mail
  // no longer lands here: it resolves through NAV_ITEM_LABEL_BY_ID above, so
  // its own Help Screens row stays the group on screen.)
  // A deep link with an unknown or mismatched setting is rewritten to its
  // canonical address so the URL matches what is revealed.
  const bootPath = formatRouteUrl(bootPlan.id, bootPlan.data)
  if (routingEnabled && bootPath && bootPath !== location.pathname + location.search) {
    history.replaceState(history.state, '', bootPath)
  }
  navigation.navigate(bootPlan.id, bootPlan.data)
}

document.addEventListener('click', event => {
  const skip = event.target.closest('a.skip-link')
  if (skip && !event.defaultPrevented) {
    event.preventDefault()
    document.getElementById('app-main')?.focus()
    return
  }
  const link = event.target.closest('a[data-home-link]')
  if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  event.preventDefault()
  const plan = resolveDefaultEntry({launchpadEnabled: getLaunchpadEnabled()})
  if (plan.kind === 'launchpad') navigation.navigate('launchpad')
  else applyRoutePlan(plan)
})

/* Back/Forward: re-resolve the URL to a plan and apply it with the same
   guards as any other navigation. Unknown paths restore the boot plan;
   '/' re-resolves the default entry (Launchpad toggles stay honest); a
   guard refusal undoes the history move instead of stranding the URL. */
const applyRoutePlan = async plan => {
  if (plan.kind === 'launchpad') {
    const fbody = document.querySelector('.fbody')
    if (!fbody) return true
    const frame = fbody.closest('.frame')
    if (frame?.querySelector('.lp-view:not([hidden])')) return true
    return showLaunchpad(fbody, {mode: 'home'}) !== false
  }
  const overlayFrame = document.querySelector('.lp-view:not([hidden])')?.closest('.frame')
  if (overlayFrame) hideLaunchpad(overlayFrame)
  const canonicalPath = formatRouteUrl(plan.id, plan.data)
  if (canonicalPath && canonicalPath !== location.pathname + location.search) {
    history.replaceState(history.state, '', canonicalPath)
  }
  const label = NAV_ITEM_LABEL_BY_ID[plan.id]
  if (label) sidebar.applyNavCurrent(document.querySelector('.side'), label)
  const sameView =
    navigation.current() === plan.id &&
    (lastNavData?.section ?? undefined) === (plan.data?.section ?? undefined) &&
    (lastNavData?.setting ?? undefined) === (plan.data?.setting ?? undefined) &&
    (plan.id !== 'foryou' || (lastNavData?.app ?? undefined) === (plan.data?.app ?? undefined)) &&
    (plan.id !== 'placeholder' ||
      ((lastNavData?.app ?? undefined) === (plan.data?.app ?? undefined) &&
        (lastNavData?.label ?? undefined) === (plan.data?.label ?? undefined)))
  if (sameView) return true
  if (plan.id === 'foryou' && plan.data?.app) {
    /* Re-select the app so the rail icon, panel, and current-app state
       follow the URL, not just the content view. */
    const side = document.querySelector('.side')
    const appRoute = {id: 'foryou', data: {app: plan.data.app}}
    side.querySelector('.nc2')?.activateByLabel(plan.data.app, {targetRoute: appRoute})
    sidebar.applyNavCurrent(side, plan.data.app, {forYou: true})
  }
  const allowed = await navigation.navigate(plan.id, plan.data)
  if (!allowed) {
    const currentLabel = NAV_ITEM_LABEL_BY_ID[navigation.current()]
    if (currentLabel) sidebar.applyNavCurrent(document.querySelector('.side'), currentLabel)
  }
  return allowed
}

window.addEventListener('popstate', event => {
  if (!routingEnabled) return
  const idx = event.state?.routeIdx ?? 0
  const delta = idx - routeIdx
  if (suppressNextPop) {
    suppressNextPop = false
    routeIdx = idx
    return
  }
  handlingPop = true
  const route = parseRouteUrl(location.pathname, location.search)
  const plan = route === null
    ? bootPlan
    : route.defaultEntry
      ? resolveDefaultEntry({launchpadEnabled: getLaunchpadEnabled()})
      : route
  /* Same gate as boot: while signed out a history move may only land on the
     sign-in view. The requested plan is remembered for after sign-in, and
     the address bar keeps the URL the user asked for — URL sync is already
     suppressed under handlingPop, so no '/signin' entry replaces it. */
  if (document.body.classList.contains('signed-out') && plan.id !== 'signin') {
    pendingRoutePlan = plan
    const gated = navigation.current() === 'signin'
      ? Promise.resolve()
      : navigation.navigate('signin').then(() => {})
    gated.then(() => {
      handlingPop = false
      routeIdx = idx
    })
    return
  }
  /* A rejected navigation is handled like a refusal: log it, then restore
     the history entry we left so the URL and routeIdx stay in step. */
  applyRoutePlan(plan).catch(error => {
    console.error(error)
    return false
  }).then(allowed => {
    handlingPop = false
    routeIdx = idx
    if (!allowed && delta !== 0) {
      suppressNextPop = true
      history.go(-delta)
    }
  })
})

applyState()

const contextMenu = createContextMenu({
  t,
  toast,
  renderDataListSelectionActions: (...args) => listViews.renderDataListSelectionActions(...args),
  computeDataListLayoutDirty: (...args) => listRuntime.computeDataListLayoutDirty(...args),
  applyDataListRowAction: (...args) => listRuntime.applyDataListRowAction(...args),
  applyDataListToolbarCommand: (...args) => listRuntime.applyDataListToolbarCommand(...args),
  getDataListState: () => listRuntime.dataListState,
  dataListIcon: (...args) => listRuntime.dataListIcon(...args),
  rowMenuItems: (...args) => listViews.rowMenuItems(...args),
  refreshDataListForContext: (...args) => listRuntime.refreshDataListForContext(...args)
})

if (savedPrototypeState['customer-mode']) customers.setMode(savedPrototypeState['customer-mode'])
if (savedPrototypeState['customer-layout']) customers.setLayout(savedPrototypeState['customer-layout'])
bindExpandCollapseMotion({document, root: document.documentElement})
const controls = createPrototypeControls({
  root: document,
  settings: appearanceControls.appearance,
  pages: {invoices, customers},
  onRoleChange: role => {
    activeRole = role
    organization.setRole(role)
    topbar.setRole?.(role)
  },
  onResetCollab: () => {
    collabStore.reset()
    toast({tone: 'info', title: 'Collaboration data reset', body: 'Notes, activities, events, mail and people are back to the demo data.'})
  },
})
syncPrototypeControlsPage = controls.syncPage
// Boot navigation runs before the controls exist, so replay it for deep links.
if (contentHost.getCurrentContentViewName()) controls.syncPage(contentHost.getCurrentContentViewName())
// The profile may already be rendered when the saved controls are replayed.
appearanceControls.syncAppearanceControls()

// Wire the avatar menu's Language submenu and restore the persisted
// functional locale (EN/AR) — deliberately the LAST wiring step: it must
// run after createPrototypeControls()'s restoreState(), which replays the
// #rtl harness checkbox from sessionStorage and would otherwise clobber a
// stored العربية/English choice with the last raw harness value. Still
// inside module evaluation, so the restore re-renders before the first
// paint and never flashes the wrong language. Demo-only catalog codes are
// never persisted.
localeControls.initLanguage()

/* Prototype Controls → Tour kill switch + explicit demo triggers.
   The #tour-enabled checkbox (persisted by createPrototypeControls via
   skey-proto-state like every other harness control) is prototype
   configuration, not a product setting: OFF disables ALL spotlight
   behavior — no auto-start, Help → Take a tour hidden, ?tour=1 ignored,
   triggered spotlights suppressed — and immediately dismisses a running
   tour (see spotlight.setEnabled). The #tour-start button is the third
   explicit trigger alongside Help and ?tour=1. */
const tourToggle = document.getElementById('tour-enabled')
const tourStartButton = document.getElementById('tour-start')
const applyTourEnabled = () => {
  const on = tourToggle ? tourToggle.checked !== false : true
  spotlight.setEnabled(on)
  topbar.syncTourMenu(on)
  pos.syncTour()
  if (tourStartButton) tourStartButton.disabled = !on
}
tourToggle?.addEventListener('change', applyTourEnabled)
tourStartButton?.addEventListener('click', () => {
  if (!startTourForSurface(undefined, tourStartButton)) explainNoTour()
})
applyTourEnabled()

/* Prototype Controls → session gate. The #signed-in checkbox (persisted
   like every other harness control) is prototype configuration: OFF hides
   the shell chrome behind body.signed-out and routes to the sign-in view;
   signing in lands on the plan the user asked for (the URL they opened
   while signed out, remembered across the gate) or — with none pending —
   on the default entry: the Launchpad when it is enabled, else the
   Dashboard app. Defaults to signed-in so boot, deep links, and every
   existing spec behave exactly as before. */
let pendingRoutePlan = null
const signedInToggle = document.getElementById('signed-in')
/* The screen lock. Signing in again from it comes back to the same screen:
   the POS keeps its order and shift in memory. */
let leaveDestination = null
const currentPlan = () => {
  if (document.querySelector('.lp-view:not([hidden])')) return {kind: 'launchpad'}
  const view = contentHost.getCurrentContentViewName()
  const path = formatRouteUrl(view, lastNavData)
  const url = path && new URL(path, location.origin)
  const route = url && parseRouteUrl(url.pathname, url.search)
  return route && !route.defaultEntry ? route : {id: view, data: {}}
}
// Screens that lock themselves when idle. Chef, waiter, customer and delivery
// displays do not.
const IDLE_LOCK_VIEWS = new Set(['pos', 'reservations', 'pos-clearance', 'pos-invoice', 'pos-return', 'pos-return-payments', 'pos-cash-receipts', 'pos-cash-payments', 'pos-settings'])
const IDLE_EXEMPT_VIEWS = new Set(['kitchen', 'waiter-display', 'customer-display', 'delivery-orders'])
const lock = createLock({
  t,
  locale,
  inputMode,
  pinStore,
  userName: CURRENT_USER.name,
  signInView,
  toast,
  trapFocus,
  releaseFocus,
  isSignedIn: () => !document.body.classList.contains('signed-out'),
  autoApplies: () => {
    const view = contentHost.getCurrentContentViewName()
    if (IDLE_EXEMPT_VIEWS.has(view)) return false
    return IDLE_LOCK_VIEWS.has(view) || getShifts().some(shift => shift.cashier === CURRENT_USER.name && !shift.closedAt)
  },
  isOffline: () => !navigator.onLine || Boolean(document.getElementById('pos-offline')?.checked),
  onSignIn: ({recover, another}) => {
    if (!signedInToggle) return
    if (recover) signin.startAtEmail({recoverEmail: CURRENT_USER.email})
    else if (another) signin.startAtEmail()
    leaveDestination = currentPlan()
    leavingForSignIn = true
    signedInToggle.checked = false
    signedInToggle.dispatchEvent(new Event('change', {bubbles: true}))
    leaveDestination = null
  },
})
document.getElementById('pos-offline')?.addEventListener('change', () => lock.refresh())
document.getElementById('pos-lock-warning')?.addEventListener('click', () => lock.warnNow())
const applySignedIn = (on, {destination = null} = {}) => {
  document.body.classList.toggle('signed-out', !on)
  if (!on) {
    lock.release()
    pendingRoutePlan = destination
    const frame = document.querySelector('.frame')
    const overlay = frame?.querySelector('.lp-view:not([hidden])')
    if (overlay) hideLaunchpad(frame)
    if (navigation.current() !== 'signin') navigation.navigate('signin')
  } else if (navigation.current() === 'signin') {
    const plan =
      pendingRoutePlan ?? resolveDefaultEntry({launchpadEnabled: getLaunchpadEnabled()})
    pendingRoutePlan = null
    if (plan.kind === 'launchpad') {
      const fbody = document.querySelector('.fbody')
      /* Overlay first, content second: showing pushes '/' and the URL sync
         pauses while the overlay is open, so the record view mounts
         underneath with no history entry of its own — closing the Launchpad
         reveals it, never the sign-in view left behind by the gate. */
      if (fbody && showLaunchpad(fbody, {mode: 'home'}) !== false) {
        navigation.navigate('record')
        return
      }
      applyRoutePlan(resolveDefaultEntry({launchpadEnabled: false}))
    } else {
      applyRoutePlan(plan)
    }
  }
}
signedInToggle?.addEventListener('change', () => applySignedIn(signedInToggle.checked !== false, {destination: leaveDestination}))
// A direct /signin boot means business: arrive signed out even when the
// persisted control says otherwise (replayed through change so kit
// persistence records it like a manual toggle).
if (bootPlan && bootPlan.id === 'signin' && signedInToggle && signedInToggle.checked) {
  signedInToggle.checked = false
  signedInToggle.dispatchEvent(new Event('change', {bubbles: true}))
} else {
  const on = signedInToggle ? signedInToggle.checked !== false : true
  // Booting signed out onto a real URL keeps that plan as the post-sign-in
  // destination; an explicit /signin entry means "show the gate, then land
  // on the default entry".
  applySignedIn(on, {
    destination: !on && bootPlan && bootPlan.id !== 'signin' ? bootPlan : null
  })
}
// A reload does not open a locked screen.
lock.restore()

/* ?tour=1 demo entry (?tour=<surface> forces one) — gated by the same
   kill switch, and never an auto-start: without the query param nothing
   tours on its own. Deferred past boot navigation so the record-view
   targets exist and are visible; retries briefly (then gives up) so the
   trigger also survives a boot that lands under the launchpad overlay
   until it is dismissed. */
const tourQuery = new URLSearchParams(location.search).get('tour')
if (tourQuery) {
  const forcedSurface = tourQuery === '1' ? undefined : tourQuery
  const attemptDemoStart = () => spotlight.isEnabled() && startTourForSurface(forcedSurface)
  requestAnimationFrame(() => setTimeout(() => {
    if (attemptDemoStart()) return
    let tries = 0
    const retry = setInterval(() => {
      if (attemptDemoStart() || ++tries >= 10) clearInterval(retry)
    }, 500)
  }, 60))
}

// Every icon only button names itself with a tooltip.
mountTooltips(document.body)
createProTipPresenter({
  document,
  t,
  locale,
  inputMode,
  motion,
  proTips,
  getScreen: () => contentHost.getCurrentContentViewName(),
  trapFocus,
  releaseFocus,
}).start()
// Shared sliding indicator on underline tablists (#233, Option B).
mountTabIndicators(document)
