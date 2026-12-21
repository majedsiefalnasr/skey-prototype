import {test, expect} from '@playwright/test'
import {boot} from './support/browser.mjs'

const mailSearch = page => page.getByRole('searchbox', {name: /Search this mailbox|البحث في صندوق البريد/})
const messages = page => page.getByRole('listbox').getByRole('option')

test.beforeEach(async ({page, baseURL}) => {
  await boot(page, baseURL)
})

test('Internal Mail combines text with its own screen and unread qualifiers', async ({page}) => {
  await page.goto('/help-screens/email')
  const search = mailSearch(page)
  await search.fill('Invoice')
  await expect(messages(page)).toHaveCount(2)
  await search.fill('screen:mail Invoice is:unread')
  await expect(messages(page)).toHaveCount(1)
  await expect(messages(page)).toContainText('Payment scheduled for Sales Invoice 126')
  await expect(search).toBeFocused()
})

test('Internal Mail keeps structured filters and distinguishes an unsupported screen from no matches', async ({page}, info) => {
  await page.goto('/help-screens/email')
  const rtl = info.project.use.rtl
  const search = mailSearch(page)
  await search.fill('screen:mail is:unread')
  await expect(messages(page)).toHaveCount(2)
  await page.getByRole('button', {name: rtl ? 'فلاتر البحث' : 'Search filters'}).click()
  const dialog = page.getByRole('dialog', {name: rtl ? 'فلاتر البحث' : 'Search filters'})
  await dialog.getByRole('checkbox', {name: rtl ? 'تحتوي على مرفقات' : 'Has attachments'}).check()
  await dialog.getByRole('button', {name: rtl ? 'تطبيق الفلاتر' : 'Apply filters'}).click()
  await expect(messages(page)).toHaveCount(1)
  await search.fill('screen:mail is:unread stock')
  const noMailMatches = rtl ? 'لا توجد رسائل تطابق عوامل التصفية هذه.' : 'No messages match these filters.'
  await expect(page.getByText(noMailMatches)).toBeVisible()
  await expect(page.getByRole('alert')).toHaveCount(0)
  await expect(page.getByRole('status').filter({hasText: noMailMatches})).toHaveCount(0)
  await search.fill('screen:notifications stock')
  await expect(page.getByRole('alert')).toHaveText(rtl ? 'معامل الشاشة هذا غير متاح هنا.' : 'This screen qualifier is not available here.')
  await search.press('Escape')
  await expect(messages(page)).toHaveCount(2)
})

test('Notifications combines qualifiers and structured filters with matching page counts', async ({page}, info) => {
  await page.goto('/help-screens/notifications')
  const rtl = info.project.use.rtl
  const toolbar = page.getByRole('toolbar', {name: rtl ? /جدول إشعارات/ : /notifications table controls/i})
  const table = page.getByRole('table')
  const search = toolbar.getByRole('searchbox')
  const rows = table.getByRole('row').filter({has: page.getByRole('cell')})
  const count = text => page.getByText(text)
  await search.fill('Invoice')
  await expect(rows).toHaveCount(3)
  await search.fill('screen:notifications Invoice is:unread')
  await expect(rows).toHaveCount(2)
  await expect(count(/(Showing|عرض)\s+1–2\s+(of|من)\s+2/)).toBeVisible()
  await expect(search).toBeFocused()
  await toolbar.getByText(rtl ? 'الكل' : 'All', {exact: true}).filter({visible: true}).click()
  await page.getByRole('menuitemradio', {name: rtl ? 'مقروء' : 'Read', exact: true}).click()
  const noNotificationMatches = rtl ? 'لا توجد نتائج تطابق هذا العرض.' : 'No notifications match this view.'
  await expect(page.getByText(noNotificationMatches)).toBeVisible()
  await expect(count(/(Showing|عرض)\s+0–0\s+(of|من)\s+0/)).toBeVisible()
  await expect(page.getByRole('alert')).toHaveCount(0)
  await expect(table.getByRole('status').filter({hasText: noNotificationMatches})).toHaveCount(0)
  await toolbar.getByRole('button', {name: rtl ? 'مسح البحث' : 'Clear search'}).click()
  await expect(rows).toHaveCount(1)
  await expect(rows).toContainText('Comment on Sales Invoice 126')
  await expect(count(/(Showing|عرض)\s+1–1\s+(of|من)\s+1/)).toBeVisible()
  await search.fill('screen:mail Invoice')
  await expect(page.getByRole('alert')).toHaveText(rtl ? 'معامل الشاشة هذا غير متاح هنا.' : 'This screen qualifier is not available here.')
})

test('Notifications matches Arabic visible source text', async ({page}, info) => {
  test.skip(!info.project.use.rtl, 'Arabic search is covered by the RTL project')
  await page.goto('/help-screens/notifications')
  const toolbar = page.getByRole('toolbar', {name: /جدول إشعارات/})
  const rows = page.getByRole('table').getByRole('row').filter({has: page.getByRole('cell')})
  await toolbar.getByRole('searchbox').fill('screen:notifications المبيعات')
  await expect(rows).toHaveCount(3)
  await expect(rows.first()).toContainText('المبيعات')
})
