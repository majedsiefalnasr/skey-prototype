import {test, expect} from '@playwright/test'
import {blockJsDelivr} from './support/browser.mjs'
import {POS_PATH, pointCard, preparePos, openShift, openTableOrder} from './support/pos.mjs'

// An open dialog or side panel stays open when the app language changes: it redraws in the
// new language and keeps what was typed (#180).
test.beforeEach(({}, info) => test.skip(!['desktop', 'mobile-touch'].includes(info.project.name), 'behaviour is the same in every appearance'))

const ARABIC = /[؀-ۿ]/
const ENGLISH = /[A-Za-z]{4,}/

// On a phone a secondary action sits in its group's More actions menu (#201): open it first.
async function openFromMenu(scope, selector) {
  const visible = scope.locator(`${selector}:visible`).first()
  if (!(await visible.count())) await scope.locator('.tables-more > summary, .refund-more > summary').first().click()
  await visible.click()
}

async function switchToArabic(page) {
  await page.locator('#rtl').evaluate(control => {
    control.checked = true
    control.dispatchEvent(new Event('change', {bubbles: true}))
  })
}

for (const [route, view] of [
  ['pos-return', 'pos-return-view'],
  ['cash-receipts', 'cash-receipts-view'],
  ['cash-payments', 'cash-payments-view'],
  ['return-payments', 'return-payments-view'],
  ['pos-invoice', 'pos-invoice-view'],
  ['sales-clearance', 'clearance-view'],
]) {
  test(`${route}: the open details dialog redraws in Arabic`, async ({page}, info) => {
    test.skip(route === 'sales-clearance' && info.project.name === 'mobile-touch', 'the details button is hidden on a phone')
    await blockJsDelivr(page)
    await page.goto(`/pos-system-management/${route}`)
    const host = page.locator(`.${view}`)
    await openFromMenu(host, '[data-action="details"]')
    const dialog = host.getByRole('dialog')
    await expect(dialog).toBeVisible()
    await expect(dialog.locator('.dfoot, .dhd').first()).toContainText(ENGLISH)
    await switchToArabic(page)
    await expect(dialog).toBeVisible()
    await expect(dialog.locator('.dhd h3')).toContainText(ARABIC)
    // Not only the heading: the buttons are translated too.
    await expect(dialog.getByRole('button', {name: ARABIC}).first()).toBeVisible()
    // Close still works on the redrawn dialog.
    await dialog.locator('[data-action="dialog-close"]').first().click()
    await expect(host.getByRole('dialog')).toHaveCount(0)
  })
}

test('delivery-orders: the Not delivered dialog redraws in Arabic and keeps the reason and note', async ({page}) => {
  await blockJsDelivr(page)
  await page.goto('/pos-system-management/follow-delivery-orders')
  const view = page.locator('.delivery-orders-view')
  await view.locator('article[data-order="1056"] [data-action="fail"]').click()
  const reasons = page.locator('input[name="delivery-failure-reason"]')
  await reasons.last().check()
  await page.locator('#delivery-failure-note').fill('Gate was locked')
  await expect(page.locator('#delivery-failure-confirm')).toBeEnabled()
  await switchToArabic(page)
  await expect(view.getByRole('dialog')).toBeVisible()
  await expect(view.getByRole('dialog').locator('.dhd h3')).toContainText(ARABIC)
  await expect(reasons.last()).toBeChecked()
  await expect(page.locator('#delivery-failure-note')).toHaveValue('Gate was locked')
  await expect(page.locator('#delivery-failure-confirm')).toBeEnabled()
})

test('sales-clearance: the Correct a count dialog redraws in Arabic and keeps what was typed', async ({page}, info) => {
  test.skip(info.project.name === 'mobile-touch', 'the Correct a count button is hidden on a phone')
  await blockJsDelivr(page)
  await page.goto('/pos-system-management/sales-clearance')
  const view = page.locator('.clearance-view')
  await view.locator('[data-action="correct"]:visible').first().click()
  await page.locator('#clearance-amount').fill('123.45')
  await page.locator('#clearance-reason').fill('Miscounted coins')
  await switchToArabic(page)
  const dialog = view.getByRole('dialog')
  await expect(dialog).toBeVisible()
  await expect(dialog.locator('.dhd h3')).toContainText(ARABIC)
  await expect(page.locator('#clearance-amount')).toHaveValue('123.45')
  await expect(page.locator('#clearance-reason')).toHaveValue('Miscounted coins')
})

test('invoices: Export translates the default name and columns and keeps export choices', async ({page}) => {
  await blockJsDelivr(page)
  await page.goto('/sales-systems-management/sales-invoices')
  const openExport = async () => {
    await page.locator('.data-page-manage > summary').filter({visible: true}).first().click()
    await page.locator('[data-list-manage-action="export"]').filter({visible: true}).first().click()
  }
  await openExport()
  const dialog = page.locator('#data-export-scrim').getByRole('dialog')
  const name = dialog.locator('#data-export-filename')
  const columns = dialog.locator('#data-export-columns label')
  const column = dialog.locator('[data-export-column="no"]')
  const csv = dialog.locator('[data-export-format="csv"]')
  const scope = dialog.locator('#data-export-scope')
  await expect(name).toHaveValue(/^Invoices - \d{4}-\d{2}-\d{2}$/)
  const date = (await name.inputValue()).split(' - ')[1]
  await csv.click()
  await scope.selectOption('all')
  await column.uncheck()
  await switchToArabic(page)
  await expect(dialog).toBeVisible()
  await expect(name).toHaveValue(`فواتير - ${date}`)
  for (const label of await columns.all()) await expect(label).toContainText(ARABIC)
  await expect(csv).toHaveAttribute('aria-checked', 'true')
  await expect(scope).toHaveValue('all')
  await expect(column).not.toBeChecked()
  await page.keyboard.press('Escape')
  await openExport()
  await expect(name).toHaveValue(`فواتير - ${date}`)
  for (const label of await columns.all()) await expect(label).toContainText(ARABIC)
  await name.fill('My invoice report')
  await page.locator('#rtl').evaluate(control => {
    control.checked = false
    control.dispatchEvent(new Event('change', {bubbles: true}))
  })
  await expect(name).toHaveValue('My invoice report')
  await expect(name).toBeFocused()
  await expect(columns.first()).toContainText(ENGLISH)
})

test('invoices: Filter translates its fields and keeps the entered criteria', async ({page}) => {
  await blockJsDelivr(page)
  await page.goto('/sales-systems-management/sales-invoices')
  await page.locator('#filter-mode').evaluate(control => {
    control.value = 'modal'
    control.dispatchEvent(new Event('change', {bubbles: true}))
  })
  const openFilter = () => page.locator('[data-list-open-filters]').filter({visible: true}).first().click()
  await openFilter()
  const dialog = page.locator('#geo-filter-scrim').getByRole('dialog')
  const number = dialog.locator('[data-geo-filter-field="no"]')
  const operator = dialog.locator('[data-geo-filter-operator-key="no"]')
  const payment = dialog.locator('[data-geo-filter-field="pay"]')
  const preset = dialog.locator('[data-list-date-preset="date"]')
  const amount = dialog.locator('[data-list-date-amount="date"]')
  const unit = dialog.locator('[data-list-date-unit="date"]')
  await dialog.locator('[data-geo-filter-quick="cash"]').click()
  await operator.selectOption('starts')
  await payment.selectOption('Cash')
  await preset.selectOption('previous')
  await amount.fill('3')
  await unit.selectOption('week')
  await number.fill(' 123 ')
  await expect(operator.locator('option:checked')).toHaveText('starts with')
  await expect(preset.locator('option:checked')).toHaveText('Previous')
  await switchToArabic(page)
  const expectArabicFields = async () => {
    await expect(dialog).toBeVisible()
    await expect(dialog.locator('.dhd h3')).toHaveText('تصفية فواتير')
    for (const label of await dialog.locator('.geo-filter-fields .rec-field > span, .geo-filter-quick button span, .geo-filter-fields option').all()) {
      await expect(label).toContainText(ARABIC)
    }
    await expect(number).toHaveAttribute('placeholder', ARABIC)
  }
  await expectArabicFields()
  await expect(operator).toHaveValue('starts')
  await expect(number).toHaveValue(' 123 ')
  await expect(number).toBeFocused()
  await expect(payment).toHaveValue('Cash')
  await expect(preset).toHaveValue('previous')
  await expect(amount).toHaveValue('3')
  await expect(unit).toHaveValue('week')
  await expect(amount).toHaveAttribute('aria-label', ARABIC)
  await expect(unit).toHaveAttribute('aria-label', ARABIC)
  await expect(dialog.locator('[data-geo-filter-clear-field="date"]')).toHaveAttribute('aria-label', ARABIC)
  await expect(dialog.locator('[data-geo-filter-quick="cash"]')).toHaveAttribute('aria-checked', 'true')
  await page.keyboard.press('Escape')
  await openFilter()
  await expectArabicFields()
  await preset.selectOption('range')
  const from = dialog.locator('[data-list-date-range-from="date"]')
  const to = dialog.locator('[data-list-date-range-to="date"]')
  await from.fill('2026-12-01')
  await to.fill('2026-12-17')
  await page.locator('#rtl').evaluate(control => {
    control.checked = false
    control.dispatchEvent(new Event('change', {bubbles: true}))
  })
  await expect(from).toHaveValue('2026-12-01')
  await expect(to).toHaveValue('2026-12-17')
  await expect(from).toHaveAttribute('aria-label', 'From')
  await expect(to).toHaveAttribute('aria-label', 'To')
  await expect(number).toHaveAttribute('placeholder', 'Enter doc no.')
  await expect(dialog.getByText('to', {exact: true})).toBeVisible()
  await switchToArabic(page)
  await expect(from).toHaveAttribute('aria-label', ARABIC)
  await expect(to).toHaveAttribute('aria-label', ARABIC)
  await expect(to).toHaveValue('2026-12-17')
  await expect(dialog.getByText('to', {exact: true})).toHaveCount(0)
})

const OPEN = /(^|\s)open(\s|$)/
const firstText = panel => panel.locator('[data-panel-body] input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([readonly])').first()

for (const [screen, typed] of [
  ['notes', 'Supplier call'],
  ['events', 'Quarterly review'],
  ['activities', 'Call the supplier'],
]) {
  test(`${screen}: the open New panel redraws in Arabic and keeps what was typed`, async ({page}) => {
    await blockJsDelivr(page)
    await page.goto(`/help-screens/${screen}`)
    if (await page.locator('#kit-hide').isVisible()) await page.locator('#kit-hide').click()
    await page.locator('[data-collab-new]').first().click()
    const panel = page.locator('#collab-panel')
    await expect(panel).toHaveClass(OPEN)
    const title = panel.locator('#collab-panel-title')
    const before = await title.textContent()
    await firstText(panel).fill(typed)
    await switchToArabic(page)
    await expect(panel).toHaveClass(OPEN)
    await expect(title).not.toHaveText(before ?? '')
    await expect(title).toContainText(ARABIC)
    await expect(firstText(panel)).toHaveValue(typed)
    // The edit is still an unsaved edit: Cancel asks before throwing it away.
    await panel.locator('[data-panel-cancel]').click()
    await expect(page.locator('#collab-confirm')).toHaveClass(OPEN)
    await expect(page.locator('#collab-confirm-title')).toContainText(ARABIC)
  })
}

test('events: a switch that adds or removes fields keeps its value across a language change', async ({page}) => {
  await blockJsDelivr(page)
  await page.goto('/help-screens/events')
  if (await page.locator('#kit-hide').isVisible()) await page.locator('#kit-hide').click()
  await page.locator('[data-collab-new]').first().click()
  const panel = page.locator('#collab-panel')
  await expect(panel).toHaveClass(OPEN)
  const allDay = panel.locator('#event-allday')
  await allDay.setChecked(true)
  const fields = await panel.locator('[data-panel-body] input, [data-panel-body] select, [data-panel-body] textarea').count()
  await switchToArabic(page)
  await expect(panel).toHaveClass(OPEN)
  await expect(panel.locator('#collab-panel-title')).toContainText(ARABIC)
  await expect(allDay).toBeChecked()
  await expect(panel.locator('[data-panel-body] input, [data-panel-body] select, [data-panel-body] textarea')).toHaveCount(fields)
  // Still an unsaved edit.
  await panel.locator('[data-panel-cancel]').click()
  await expect(page.locator('#collab-confirm')).toHaveClass(OPEN)
})

test('sales-clearance: the Received amounts dialog redraws in Arabic and keeps what was typed', async ({page}) => {
  await blockJsDelivr(page)
  await page.goto('/pos-system-management/sales-clearance')
  const view = page.locator('.clearance-view')
  const received = page.locator('[id^="clearance-received-"]').first()
  // Approving a shift that has non-cash methods opens this dialog first.
  const approve = view.locator('[data-action="approve"]:visible')
  for (let index = 0; index < await approve.count() && !(await received.isVisible()); index++) await approve.nth(index).click()
  await expect(received).toBeVisible()
  await received.fill('12.5')
  await switchToArabic(page)
  const dialog = view.getByRole('dialog')
  await expect(dialog).toBeVisible()
  await expect(dialog.locator('.dhd h3')).toContainText(ARABIC)
  await expect(received).toHaveValue('12.5')
})

test('notes: Manage note groups, a list editor that cannot be redrawn, closes on a language change', async ({page}) => {
  await blockJsDelivr(page)
  await page.goto('/help-screens/notes')
  if (await page.locator('#kit-hide').isVisible()) await page.locator('#kit-hide').click()
  await page.locator('[data-manage-columns]').click()
  const panel = page.locator('#collab-panel')
  await expect(panel).toHaveClass(OPEN)
  await switchToArabic(page)
  await expect(panel).not.toHaveClass(OPEN)
})
test('notes: the shared confirm redraws in Arabic over the panel and keeps it open', async ({page}) => {
  await blockJsDelivr(page)
  await page.goto('/help-screens/notes')
  if (await page.locator('#kit-hide').isVisible()) await page.locator('#kit-hide').click()
  await page.locator('[data-collab-new]').first().click()
  const panel = page.locator('#collab-panel')
  await expect(panel).toHaveClass(OPEN)
  await firstText(panel).fill('Supplier call')
  await panel.locator('[data-panel-cancel]').click()
  const confirm = page.locator('#collab-confirm')
  await expect(confirm).toHaveClass(OPEN)
  await expect(page.locator('#collab-confirm-title')).not.toContainText(ARABIC)
  await switchToArabic(page)
  await expect(confirm).toHaveClass(OPEN)
  await expect(page.locator('#collab-confirm-title')).toContainText(ARABIC)
  await expect(confirm.getByRole('button', {name: ARABIC}).first()).toBeVisible()
  // The panel under it is still open with what was typed.
  await expect(panel).toHaveClass(OPEN)
  await expect(firstText(panel)).toHaveValue('Supplier call')
  // Closing the confirm still works.
  await confirm.locator('[data-confirm-cancel]').click()
  await expect(confirm).not.toHaveClass(OPEN)
})
// "Change status" dialogs (invoices, customers, locations): they fill their words when they
// open. A language change redraws them and keeps the reason that was typed (#190).
const signedIn = page => page.addInitScript(() => sessionStorage.setItem('skey-proto-state', JSON.stringify({'signed-in': true, launchpad: true, 'simulate-loading': false})))
for (const {name, route, list, scrim, reason, title, target} of [
  {name: 'invoices', route: '/sales-systems-management/sales-invoices', list: 'invoice', scrim: '#invoice-status-scrim', reason: '#invoice-status-reason', title: '#invoice-status-title', target: 'Pending'},
  {name: 'customers', route: '/customers/list', list: 'customer', scrim: '#customer-status-scrim', reason: '#customer-status-reason', title: '#customer-status-title'},
  {name: 'locations', route: '/system-setup/geographical-structure', list: 'geo', scrim: '#geo-status-scrim', reason: '#geo-status-reason', title: '#geo-status-title'},
]) {
  test(`${name}: the open Change status dialog redraws in Arabic and keeps the reason`, async ({page}, info) => {
    test.skip(info.project.name === 'mobile-touch' && name !== 'invoices', 'the row menu is a desktop control')
    await signedIn(page)
    await blockJsDelivr(page)
    await page.goto(route)
    if (await page.locator('#kit-hide').isVisible()) await page.locator('#kit-hide').click()
    const row = page.locator(`[data-data-list="${list}"] [data-list-row-key]:visible`).first()
    await row.locator('details.data-row-menu > summary').click()
    if (target) await page.locator('.data-manage-submenu >> visible=true >> summary').first().click()
    const item = target
      ? page.locator(`[data-list-row-action="change-status"][data-status-target="${target}"]:visible`)
      : page.locator('[data-list-row-action="change-status"]:visible').first()
    await item.click()
    const dialog = page.locator(`${scrim} .dlg`)
    await expect(page.locator(scrim)).toHaveClass(OPEN)
    const field = page.locator(reason)
    // A row that is inactive opens the read-only "Activate" form: nothing to type there.
    const typed = await field.isVisible()
    if (typed) await field.fill('Waiting for approval')
    await expect(page.locator(title)).not.toContainText(ARABIC)
    await switchToArabic(page)
    await expect(page.locator(scrim)).toHaveClass(OPEN)
    await expect(page.locator(title)).toContainText(ARABIC)
    await expect(dialog.getByRole('button', {name: ARABIC}).first()).toBeVisible()
    if (typed) await expect(field).toHaveValue('Waiting for approval')
    // Close still works on the redrawn dialog.
    await dialog.locator('[class*="status-close"], [data-action="dialog-close"], .dhd button').first().click()
    await expect(page.locator(scrim)).not.toHaveClass(OPEN)
  })
}
test('notifications: the open detail dialog redraws in Arabic', async ({page}) => {
  await signedIn(page)
  await blockJsDelivr(page)
  await page.goto('/help-screens/notifications')
  if (await page.locator('#kit-hide').isVisible()) await page.locator('#kit-hide').click()
  await page.locator('[data-list-open-record]:visible').first().click()
  const modal = page.locator('#notification-modal')
  await expect(modal).toBeVisible()
  const dialog = modal.locator('#notification-modal-dlg')
  await expect(dialog.locator('#notification-modal-note')).not.toContainText(ARABIC)
  await switchToArabic(page)
  await expect(modal).toBeVisible()
  await expect(dialog.locator('#notification-modal-note')).toContainText(ARABIC)
  await expect(page.locator('#notification-modal-actions').getByRole('button', {name: ARABIC}).first()).toBeVisible()
  // Close still works on the redrawn dialog.
  await page.locator('#notification-modal-close').click()
  await expect(modal).toBeHidden()
})
test('customers: the open lookup search dialog redraws in Arabic and keeps what was typed', async ({page}, info) => {
  test.skip(info.project.name === 'mobile-touch', 'the record opens from a desktop row')
  await signedIn(page)
  await blockJsDelivr(page)
  await page.goto('/customers/list')
  if (await page.locator('#kit-hide').isVisible()) await page.locator('#kit-hide').click()
  await page.locator('[data-data-list="customer"] [data-list-open-record]:visible').first().click()
  await page.locator('#customer-mode').selectOption('edit', {force: true})
  await page.locator('[data-customer-lookup="operationUnit"]').first().click()
  await page.locator('[data-customer-lookup-action="search"]').click()
  const scrim = page.locator('#customer-lookup-search-scrim')
  await expect(scrim).toHaveClass(OPEN)
  const title = page.locator('#customer-lookup-search-title')
  await expect(title).not.toContainText(ARABIC)
  await page.locator('#customer-lookup-search-query').fill('Cairo')
  await switchToArabic(page)
  await expect(scrim).toHaveClass(OPEN)
  await expect(title).toContainText(ARABIC)
  await expect(page.locator('#customer-lookup-search-query')).toHaveValue('Cairo')
  await expect(page.locator('#customer-lookup-search-query')).toHaveAttribute('placeholder', ARABIC)
  await expect(scrim.getByRole('button', {name: ARABIC}).first()).toBeVisible()
})
test('organization: the open Revoke session dialog redraws in Arabic and keeps the reason', async ({page}, info) => {
  test.skip(info.project.name === 'mobile-touch', 'the organization menu is a desktop control')
  await signedIn(page)
  await blockJsDelivr(page)
  await page.goto('/sales-systems-management/sales-invoices')
  if (await page.locator('#kit-hide').isVisible()) await page.locator('#kit-hide').click()
  await page.locator('.avatar-btn').click()
  await page.locator('.organization-menu[data-organization-section="overview"]').click()
  await page.locator('[data-organization-section="application-sessions"]').click()
  await page.locator('#organization-app-sessions-canvas [data-list-row-key="app-2"] [data-organization-session-action="revoke"]').click()
  const dialog = page.locator('#organization-session-dialog')
  await expect(dialog).toHaveClass(OPEN)
  await page.locator('#organization-session-reason').fill('Lost laptop')
  await expect(page.locator('#organization-session-title')).not.toContainText(ARABIC)
  await switchToArabic(page)
  await expect(dialog).toHaveClass(OPEN)
  await expect(page.locator('#organization-session-title')).toContainText(ARABIC)
  await expect(page.locator('#organization-session-confirm')).toContainText(ARABIC)
  await expect(page.locator('#organization-session-reason')).toHaveValue('Lost laptop')
  // The redrawn dialog still revokes: it kept the session it was opened for.
  await page.locator('#organization-session-confirm').click()
  await expect(dialog).not.toHaveClass(OPEN)
})
test('invoices: the open Screen Parameters dialog redraws its title in Arabic', async ({page}, info) => {
  test.skip(info.project.name === 'mobile-touch', 'the record menu is a desktop control')
  await signedIn(page)
  await blockJsDelivr(page)
  await page.goto('/sales-systems-management/sales-invoices')
  if (await page.locator('#kit-hide').isVisible()) await page.locator('#kit-hide').click()
  await page.locator('[data-data-list="invoice"] [data-list-open-record]:visible').first().click()
  await page.getByRole('button', {name: 'More', exact: true}).click()
  await page.locator('[data-act="Screen Parameters"]:visible').click()
  const scrim = page.locator('#screen-parameters-scrim')
  await expect(scrim).toHaveClass(OPEN)
  const title = page.locator('#screen-parameters-title')
  await expect(title).not.toContainText(ARABIC)
  await switchToArabic(page)
  await expect(scrim).toHaveClass(OPEN)
  await expect(title).toContainText(ARABIC)
  await scrim.locator('.screen-parameters-close').first().click()
  await expect(scrim).not.toHaveClass(OPEN)
})
test('invoices: the open Print settings dialog redraws its subtitle in Arabic', async ({page}, info) => {
  test.skip(info.project.name === 'mobile-touch', 'the record menu is a desktop control')
  await signedIn(page)
  await blockJsDelivr(page)
  await page.goto('/sales-systems-management/sales-invoices')
  if (await page.locator('#kit-hide').isVisible()) await page.locator('#kit-hide').click()
  await page.locator('[data-data-list="invoice"] [data-list-open-record]:visible').first().click()
  await page.locator('.menu:has([data-act="Print"]) > button[aria-haspopup="menu"]:visible').first().click()
  await page.locator('[data-act="Print"]:visible').first().click()
  const scrim = page.locator('#pscrim')
  await expect(scrim).toHaveClass(OPEN)
  const subtitle = scrim.locator('.dhd-subtitle')
  await expect(subtitle).not.toContainText(ARABIC)
  await switchToArabic(page)
  await expect(scrim).toHaveClass(OPEN)
  await expect(subtitle).toContainText(ARABIC)
  await scrim.locator('.p-close').first().click()
  await expect(scrim).not.toHaveClass(OPEN)
})
test('locations: the open Advanced search dialog redraws in Arabic and keeps what was typed', async ({page}, info) => {
  test.skip(info.project.name === 'mobile-touch', 'the record menu is a desktop control')
  await signedIn(page)
  await blockJsDelivr(page)
  await page.goto('/system-setup/geographical-structure')
  if (await page.locator('#kit-hide').isVisible()) await page.locator('#kit-hide').click()
  await page.locator('[data-data-list="geo"] [data-list-open-record]:visible').first().click()
  const item = page.locator('[data-geo-record-action="search"]').first()
  await page.locator('.menu', {has: item}).first().locator('button[aria-haspopup="menu"]').first().click()
  await item.click()
  const scrim = page.locator('#adv-search-scrim')
  await expect(scrim).toHaveClass(OPEN)
  const search = scrim.locator('.as-inp input')
  await search.fill('Cairo')
  const status = page.locator('#as-status')
  await status.selectOption({index: 1})
  const group = scrim.locator('.as-list .as-grp')
  await expect(group).not.toContainText(ARABIC)
  await switchToArabic(page)
  await expect(scrim).toHaveClass(OPEN)
  await expect(group).toContainText(ARABIC)
  await expect(scrim.locator('.as-field label').first()).toContainText(ARABIC)
  await expect(search).toHaveValue('Cairo')
  await expect(status).toHaveJSProperty('selectedIndex', 1)
  await scrim.locator('.adv-search-close').click()
  await expect(scrim).not.toHaveClass(OPEN)
})
async function openInvoiceRecord(page) {
  await signedIn(page)
  await blockJsDelivr(page)
  await page.goto('/sales-systems-management/sales-invoices')
  if (await page.locator('#kit-hide').isVisible()) await page.locator('#kit-hide').click()
  await page.locator('[data-data-list="invoice"] [data-list-open-record]:visible').first().click()
}
test('invoices: the open Delete dialog redraws its title in Arabic and closes', async ({page}, info) => {
  test.skip(info.project.name === 'mobile-touch', 'the record menu is a desktop control')
  await openInvoiceRecord(page)
  // A posted invoice cannot be deleted, so save a new draft first.
  await page.locator('#mode').selectOption('create', {force: true})
  await page.locator('#items-body .items-code').first().fill('Demo item')
  await page.locator('#items-body .items-qty').first().fill('1')
  await page.locator('[data-act="Save"]:visible').first().click()
  await expect(page.locator('#mode')).toHaveValue('record')
  await page.locator('.menu:has([data-act="Delete"]) > button[data-act="More"]:visible').first().click()
  await page.locator('[data-act="Delete"]:visible').first().click()
  const scrim = page.locator('#rscrim')
  await expect(scrim).toHaveClass(OPEN)
  const title = page.locator('#del-title')
  await expect(title).not.toContainText(ARABIC)
  await switchToArabic(page)
  await expect(scrim).toHaveClass(OPEN)
  await expect(title).toContainText(ARABIC)
  await scrim.locator('.dlg:not([hidden]) .r-close').first().click()
  await expect(scrim).not.toHaveClass(OPEN)
})
test('invoice record: the open Change status dialog redraws in Arabic and keeps the reason', async ({page}, info) => {
  test.skip(info.project.name === 'mobile-touch', 'the record menu is a desktop control')
  await openInvoiceRecord(page)
  await page.locator('#st').evaluate(control => { control.value = 'open'; control.dispatchEvent(new Event('change', {bubbles: true})) }).catch(() => {})
  await page.locator('.statuswrap [data-act="Change status"]:visible').first().click()
  await page.locator('[data-status-action="pending"]:visible, [data-status-action="returned"]:visible').first().click()
  const scrim = page.locator('#rscrim')
  await expect(scrim).toHaveClass(OPEN)
  const title = page.locator('#sf-title')
  const reason = scrim.locator('.status-reason textarea')
  await reason.fill('Waiting for approval')
  await expect(title).not.toContainText(ARABIC)
  await switchToArabic(page)
  await expect(scrim).toHaveClass(OPEN)
  await expect(title).toContainText(ARABIC)
  await expect(page.locator('#sf-confirm')).toContainText(ARABIC)
  await expect(reason).toHaveValue('Waiting for approval')
})
// Posting and Cancel go through the same title code as Delete, which #190 changed.
for (const [name, dialogKind, title, open] of [
  ['Posting', 'posting', '#pf-title', async page => {
    await page.locator('#st').evaluate(control => { control.value = 'pending'; control.dispatchEvent(new Event('change', {bubbles: true})) })
    await page.locator('.statuswrap [data-act="Change status"]:visible').first().click()
    await page.locator('[data-status-action="posted"]:visible').first().click()
  }],
  ['Cancel document', 'cancel', '#cf-title', async page => {
    await page.locator('.menu:has([data-act="Cancel Document"]) > button:visible').first().click()
    await page.locator('[data-act="Cancel Document"]:visible').first().click()
  }],
]) {
  test(`invoice record: the open ${name} dialog redraws its title in Arabic`, async ({page}, info) => {
    test.skip(info.project.name === 'mobile-touch', 'the record menu is a desktop control')
    await openInvoiceRecord(page)
    await open(page)
    const dialog = page.locator(`#rscrim .dlg[data-dlg="${dialogKind}"]`)
    await expect(dialog).toBeVisible()
    await expect(dialog.locator(title)).not.toContainText(ARABIC)
    await switchToArabic(page)
    await expect(dialog).toBeVisible()
    await expect(dialog.locator(title)).toContainText(ARABIC)
  })
}
test('pos: the open Set your PIN dialog redraws in Arabic and keeps the typed digits', async ({page}, info) => {
  test.skip(info.project.name === 'mobile-touch', 'the lock control is a desktop control')
  await blockJsDelivr(page)
  await page.goto('/pos-system-management/point-of-sale')
  await page.locator('.lock-menu').first().evaluate(node => node.click())
  const pin = page.locator('#lock-new-pin')
  await pin.fill('12')
  const dialog = page.locator('.dlg:has(#lock-new-pin)')
  await expect(dialog).not.toContainText(ARABIC)
  await switchToArabic(page)
  await expect(dialog).toContainText(ARABIC)
  await expect(page.locator('#lock-new-pin')).toHaveValue('12')
})
test('sidebar customize: the dialog is Arabic when opened in Arabic and when switched while open', async ({page}, info) => {
  test.skip(info.project.name === 'mobile-touch', 'the user menu is a desktop control')
  await signedIn(page)
  await blockJsDelivr(page)
  await page.goto('/sales-systems-management/sales-invoices')
  if (await page.locator('#kit-hide').isVisible()) await page.locator('#kit-hide').click()
  await page.locator('.avatar-btn').click()
  await page.locator('.side-customize-menu').click()
  const dialog = page.locator('#cscrim .dlg')
  await expect(dialog.locator('.dhd h3')).not.toContainText(ARABIC)
  await switchToArabic(page)
  await expect(page.locator('#cscrim')).toHaveClass(OPEN)
  await expect(dialog.locator('.dhd h3')).toContainText(ARABIC)
  for (const sel of ['.dhd-subtitle', '.cs-intro', '.cs-col-tree .cs-col-hd', '#cs-add-group', '#cs-save', '.dfoot .c-close', '#cs-count', '.cs-tree .cs-lbl']) {
    await expect(dialog.locator(sel).first()).toContainText(ARABIC)
  }
})

// The POS terminal keeps one dialog host; an order in progress sits behind it (#188).
async function openPosOrder(page) {
  await preparePos(page)
  await page.goto(POS_PATH)
  await pointCard(page, 'main-hall').click()
  await openTableOrder(page, 'A3')
}
const posDialog = page => page.locator('[data-pos-dialog] [role="dialog"]')

test('pos: the open Cash in / out dialog redraws in Arabic and keeps the typed amount', async ({page}, info) => {
  await openPosOrder(page)
  await page.locator('.pos-view [data-fk="more"]').click()
  await page.getByRole('menuitem', {name: 'Cash in / out'}).click()
  await expect(posDialog(page)).toBeVisible()
  // A phone enters the amount on the keypad; a desktop types it.
  const touch = info.project.name === 'mobile-touch'
  if (touch) for (const key of ['2', '5']) await posDialog(page).locator(`[data-action="cash-key"][data-key="${key}"]`).click()
  else await posDialog(page).locator('#pos-cash-amount').fill('25')
  const amount = () => (touch ? posDialog(page).locator('[data-cash-amount]') : posDialog(page).locator('#pos-cash-amount'))
  const check = touch ? e => expect(e).toContainText('25') : e => expect(e).toHaveValue('25')
  await expect(posDialog(page)).not.toContainText(ARABIC)
  await switchToArabic(page)
  await expect(posDialog(page)).toContainText(ARABIC)
  await check(amount())
})

test('pos: the open item dialog redraws in Arabic and stays open', async ({page}) => {
  await openPosOrder(page)
  await page.locator('.pos-view [data-action="item"]', {hasText: 'Kofta'}).first().click()
  await expect(posDialog(page)).toBeVisible()
  await switchToArabic(page)
  await expect(posDialog(page)).toBeVisible()
  await expect(posDialog(page).locator('h3')).toContainText(ARABIC)
})

// The rest of the POS terminal dialogs, one per kind (#188).
async function openPosTables(page) {
  await preparePos(page)
  await page.goto(POS_PATH)
  await openShift(page, 'main-hall', '1500')
  await page.keyboard.press('Escape')
  await expect(posDialog(page)).toHaveCount(0)
}
async function openPosPoints(page) {
  await preparePos(page)
  await page.goto(POS_PATH)
  await expect(pointCard(page, 'main-hall')).toBeVisible()
}
async function addFirstItem(page) {
  await page.locator('.pos-view [data-action="item"]:not([disabled])').first().click()
  const save = page.locator('[data-pos-dialog] [data-action="dialog-save"]')
  if (await save.isVisible()) await save.click()
}
async function redrawnInArabic(page) {
  await expect(posDialog(page)).not.toContainText(ARABIC)
  await switchToArabic(page)
  await expect(posDialog(page)).toBeVisible()
  await expect(posDialog(page)).toContainText(ARABIC)
}

test('pos: the open opening-count dialog redraws in Arabic and keeps the typed count', async ({page}, info) => {
  await preparePos(page)
  await page.goto(POS_PATH)
  await page.locator('#pos-end-shift').evaluate(element => element.click())
  await pointCard(page, 'clothing-store').click()
  await expect(page.locator('[data-shift-amount]')).toBeFocused()
  await page.keyboard.type('12')
  await redrawnInArabic(page)
  // A phone shows the count on the keypad display; a desktop keeps it in the field.
  if (info.project.name === 'mobile-touch') await expect(posDialog(page).locator('[data-shift-amount]')).toContainText('12')
  else await expect(page.locator('#pos-shift-amount')).toHaveValue('12')
})

test('pos: the open closing-count dialog redraws in Arabic and keeps the note', async ({page}) => {
  await openPosPoints(page)
  await page.locator('[data-fk="close-mine"]').click()
  await page.locator('[data-pos-dialog] [data-action="shift-transfer"]').click()
  await page.keyboard.type('1480')
  await page.keyboard.press('Enter')
  await page.locator('[data-pos-dialog] [data-action="shift-confirm-count"]').click()
  await page.locator('#pos-shift-note').fill('Wrong change')
  await redrawnInArabic(page)
  await expect(page.locator('#pos-shift-note')).toHaveValue('Wrong change')
})

test('pos: the open handover dialog redraws in Arabic and stays open', async ({page}) => {
  await openPosPoints(page)
  await page.locator('[data-fk="close-mine"]').click()
  await page.locator('[data-pos-dialog] [data-action="shift-transfer"]').click()
  await page.keyboard.type('1500')
  await page.keyboard.press('Enter')
  await page.locator('[data-pos-dialog] [data-action="shift-confirm-count"]').click()
  await page.locator('[data-pos-dialog] [data-action="shift-close"]').click()
  await pointCard(page, 'main-hall').click()
  await page.locator('[data-shift-amount]').waitFor()
  await page.keyboard.type('1500')
  await page.locator('[data-pos-dialog] [data-action="shift-open-confirm"]').click()
  await expect(posDialog(page)).toBeVisible()
  await redrawnInArabic(page)
})

test('pos: the open table dialog redraws in Arabic and stays open', async ({page}) => {
  await openPosTables(page)
  await page.locator('.pos-view [data-action="table"][data-id="A3"]').evaluate(element => element.click())
  await expect(posDialog(page)).toBeVisible()
  await redrawnInArabic(page)
})

test('pos: the open reservation dialog redraws in Arabic and stays open', async ({page}) => {
  await openPosTables(page)
  await page.locator('.pos-view [data-action="table"][data-id="A9"]').evaluate(element => element.click())
  await expect(posDialog(page)).toBeVisible()
  await redrawnInArabic(page)
})

test('pos: the open New reservation dialog redraws in Arabic and keeps what was typed', async ({page}) => {
  await openPosTables(page)
  await openFromMenu(page.locator('.pos-view'), '[data-action="reserve-new"]')
  await page.locator('#pos-res-name').fill('Nour Adel')
  await redrawnInArabic(page)
  await expect(page.locator('#pos-res-name')).toHaveValue('Nour Adel')
})

test('pos: the open New customer dialog redraws in Arabic and keeps what was typed', async ({page}) => {
  await openPosOrder(page)
  await page.locator('.pos-view [data-action="customer-new"]:visible').click()
  await page.locator('#pos-customer-name').fill('Sara Adel')
  await redrawnInArabic(page)
  await expect(page.locator('#pos-customer-name')).toHaveValue('Sara Adel')
})

test('pos: the open Cancel order dialog redraws in Arabic and keeps the reason and note', async ({page}) => {
  await openPosOrder(page)
  await page.locator('.pos-view [data-fk="cancel-order"]').click()
  await page.locator('input[name="pos-cancel-reason"]').first().check({force: true})
  await page.locator('#pos-cancel-note').fill('No show')
  await redrawnInArabic(page)
  await expect(page.locator('#pos-cancel-note')).toHaveValue('No show')
  await expect(page.locator('input[name="pos-cancel-reason"]').first()).toBeChecked()
})

test('pos: the open Cancel item dialog redraws in Arabic and keeps the reason and note', async ({page}) => {
  await openPosOrder(page)
  await page.locator('.pos-view [data-pos-line]').first().locator('[data-action="remove"]').click()
  await page.locator('input[name="pos-void-reason"][value="other"]').check({force: true})
  await page.locator('#pos-void-note').fill('Out of rice')
  await redrawnInArabic(page)
  await expect(page.locator('#pos-void-note')).toHaveValue('Out of rice')
  await expect(page.locator('input[name="pos-void-reason"][value="other"]')).toBeChecked()
})

test('pos: the open Held orders dialog redraws in Arabic and stays open', async ({page}) => {
  await openPosOrder(page)
  await addFirstItem(page)
  await page.locator('.pos-view [data-fk="hold"]').click()
  await page.locator('.pos-view [data-fk="held"]').click()
  await expect(posDialog(page)).toBeVisible()
  await redrawnInArabic(page)
})

test('pos: the open Return items dialog redraws in Arabic and keeps the chosen quantity', async ({page}) => {
  await preparePos(page)
  await page.goto(POS_PATH)
  await openShift(page, 'clothing-store')
  await page.keyboard.press('Escape')
  await page.locator('[data-pos-sections] [data-value="orders"]').click()
  await page.locator('.pos-view [data-list-row-key="1033"] [data-list-open-record]').first().click()
  await page.locator('.pos-view [data-action="return-start"]').click()
  await posDialog(page).locator('[data-action="return-qty"][data-delta="1"]:not([disabled])').first().click()
  await expect(posDialog(page).locator('[data-pos-stepper-value]').first()).toHaveText('1')
  await redrawnInArabic(page)
  await expect(posDialog(page).locator('[data-pos-stepper-value]').first()).toHaveText('1')
})

test('pos: an error shown in the New reservation dialog is shown again in Arabic', async ({page}) => {
  await openPosTables(page)
  await openFromMenu(page.locator('.pos-view'), '[data-action="reserve-new"]')
  await page.locator('[data-action="reserve-save"]').click()
  const error = page.locator('#pos-res-table-error')
  await expect(error).toBeVisible()
  await expect(error).not.toContainText(ARABIC)
  await switchToArabic(page)
  await expect(error).toBeVisible()
  await expect(error).toContainText(ARABIC)
  await expect(page.locator('#pos-res-table')).toHaveAttribute('aria-invalid', 'true')
})

test('pos: focus stays on the same option when the Cancel item dialog is redrawn', async ({page}) => {
  await openPosOrder(page)
  await page.locator('.pos-view [data-pos-line]').first().locator('[data-action="remove"]').click()
  const other = page.locator('input[name="pos-void-reason"][value="other"]')
  await other.focus()
  await switchToArabic(page)
  await expect(posDialog(page)).toContainText(ARABIC)
  await expect(page.locator('input[name="pos-void-reason"][value="other"]')).toBeFocused()
})

test('pos: focus stays on the same keypad key when the Cash in / out dialog is redrawn', async ({page}, info) => {
  test.skip(info.project.name !== 'mobile-touch', 'the keypad is the phone entry')
  await openPosOrder(page)
  await page.locator('.pos-view [data-fk="more"]').click()
  await page.getByRole('menuitem', {name: 'Cash in / out'}).click()
  await posDialog(page).locator('[data-action="cash-key"][data-key="5"]').focus()
  await switchToArabic(page)
  await expect(posDialog(page)).toContainText(ARABIC)
  await expect(posDialog(page).locator('[data-action="cash-key"][data-key="5"]')).toBeFocused()
})

test('pos: the open item dialog keeps its options, note and quantity across a language change', async ({page}) => {
  await openPosOrder(page)
  await page.locator('.pos-view [data-action="item"]', {hasText: 'Kofta'}).first().click()
  const dialog = posDialog(page)
  await expect(dialog).toBeVisible()
  const addon = dialog.locator('input[name="pos-addon"]').first()
  const size = dialog.locator('input[name="pos-size"]:not([disabled])').last()
  await addon.check({force: true})
  await size.check({force: true})
  await dialog.locator('#pos-item-note').fill('No onions')
  await dialog.locator('[data-action="dialog-qty"][data-delta="1"]').click()
  const quantity = await dialog.locator('[data-pos-stepper-value]').innerText()
  expect(quantity).toBe('2')
  const sizeValue = await size.getAttribute('value')
  const addonValue = await addon.getAttribute('value')
  await switchToArabic(page)
  await expect(dialog).toContainText(ARABIC)
  await expect(dialog.locator(`input[name="pos-addon"][value="${addonValue}"]`)).toBeChecked()
  await expect(dialog.locator(`input[name="pos-size"][value="${sizeValue}"]`)).toBeChecked()
  await expect(dialog.locator('#pos-item-note')).toHaveValue('No onions')
  await expect(dialog.locator('[data-pos-stepper-value]')).toHaveText('2')
})
