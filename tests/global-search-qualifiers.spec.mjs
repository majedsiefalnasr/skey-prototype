import {test, expect} from '@playwright/test'
import {boot, openSurface, settle} from './support/browser.mjs'

test.beforeEach(async ({page, baseURL}) => {
  await boot(page, baseURL)
  await openSurface(page, 'customers-list')
  await settle(page)
})

async function search(page, query) {
  await page.keyboard.press('Control+k')
  const panel = page.getByRole('dialog', {name: /^(Search|بحث)$/})
  await panel.getByRole('textbox').fill(query)
  return panel
}

test('global search excludes trashed unread mail from matching and counts', async ({page}, info) => {
  const rtl = info.project.use.rtl
  await page.goto('/help-screens/email')
  const localSearch = page.getByRole('searchbox', {name: rtl ? /البحث في صندوق البريد/ : /Search this mailbox/})
  await localSearch.fill('Payment scheduled for Sales Invoice 126')
  const row = page.getByRole('option').filter({hasText: 'Payment scheduled for Sales Invoice 126'})
  await expect(row).toHaveCount(1)
  await row.getByRole('checkbox', {name: /Payment scheduled for Sales Invoice 126/}).check()
  const actions = page.getByRole('toolbar', {name: rtl ? 'إجراءات التحديد' : 'Selection actions'})
  const more = actions.getByLabel(rtl ? 'إجراءات أخرى' : 'More actions')
  if (await more.count()) await more.click()
  await actions.getByRole('button', {name: rtl ? 'حذف' : 'Delete', exact: true}).click()
  await expect(row).toHaveCount(0)

  const panel = await search(page, 'screen:mail Invoice 126 is:unread')
  await expect(panel.getByRole('option')).toHaveCount(0)
  await expect(panel.getByRole('listbox')).not.toContainText(/(Internal Mail|البريد الداخلي)\s*1/)
  await expect(panel.getByText(/Nothing matches|لا توجد نتائج تطابق/)).toBeVisible()
})

test('global search opens the matching unread mail and drops it from unread results after reading', async ({page}) => {
  const query = 'screen:mail Invoice 126 is:unread'
  const panel = await search(page, query)
  await expect(panel.getByRole('option')).toHaveCount(1)
  await expect(panel.getByRole('option')).toContainText('Payment scheduled for Sales Invoice 126')
  await expect(panel.getByRole('listbox')).toContainText(/(Internal Mail|البريد الداخلي)\s*1/)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', {name: 'Payment scheduled for Sales Invoice 126'})).toBeVisible()
  await settle(page)
  await search(page, query)
  await expect(panel.getByRole('option')).toHaveCount(0)
  await expect(panel.getByText(/Nothing matches|لا توجد نتائج تطابق/)).toBeVisible()
})

test('global search narrows notifications by screen and unread, combines across screens, and opens the notification modal', async ({page}) => {
  const cross = await search(page, 'is:unread Invoice 126')
  await expect(cross.getByRole('option')).toHaveCount(2)
  await expect(cross.getByRole('listbox')).toContainText(/(Internal Mail|البريد الداخلي)\s*1/)
  await expect(cross.getByRole('listbox')).toContainText(/(Notifications|الإشعارات)\s*1/)
  await page.keyboard.press('Escape')

  const panel = await search(page, 'screen:notifications Invoice 126 is:unread')
  await expect(panel.getByRole('option')).toHaveCount(1)
  await expect(panel.getByRole('option')).toContainText('Sales Invoice 126 was posted')
  await expect(panel.getByRole('listbox')).toContainText(/(Notifications|الإشعارات)\s*1/)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog', {name: 'Sales Invoice 126 was posted'})).toBeVisible()
  await expect(page.getByRole('heading', {name: 'Sales Invoice 126 was posted'})).toBeVisible()
  await page.keyboard.press('Escape')
  const afterRead = await search(page, 'screen:notifications Invoice 126 is:unread')
  await expect(afterRead.getByRole('option')).toHaveCount(0)
})

test('global search routes screen:invoices and screen:customers to their owning records', async ({page}) => {
  const inv = await search(page, 'screen:invoices 143')
  await expect(inv.getByRole('option')).toHaveCount(1)
  await expect(inv.getByRole('listbox')).toContainText(/(Sales Invoice|فاتورة المبيعات)\s*1/)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', {level: 1, name: /(Sales Invoice|فاتورة (ال)?مبيعات) 143|SI-2026-00143/})).toBeVisible()
  await settle(page)

  const cust = await search(page, 'screen:customers 200010')
  await expect(cust.getByRole('option')).toHaveCount(1)
  await expect(cust.getByRole('option')).toContainText('Al Noor Trading')
  await expect(cust.getByRole('listbox')).toContainText(/(Customers|العملاء)\s*1/)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', {level: 1, name: /200010 · Al Noor Trading/})).toBeVisible()
})

test('global search reports invalid and unsupported qualifiers distinctly from valid empty results and preserves F1 mode', async ({page}, info) => {
  const rtl = info.project.use.rtl
  const cases = [
    ['screen:invoices is:unread', rtl ? 'حالة عدم القراءة غير متاحة لهذه الشاشة.' : 'Unread status is not available for this screen.'],
    ['screen:unknown', rtl ? 'استخدم screen:invoices أو screen:customers أو screen:mail أو screen:notifications.' : 'Use screen:invoices, screen:customers, screen:mail or screen:notifications.'],
    ['screen:mail screen:mail', rtl ? 'استخدم معامل شاشة واحدًا فقط.' : 'Use only one screen qualifier.'],
    ['screen:', rtl ? 'أدخل قيمة بعد معامل البحث.' : 'Enter a value after the qualifier.'],
  ]
  const panel = await search(page, cases[0][0])
  for (const [query, message] of cases) {
    await panel.getByRole('textbox').fill(query)
    await expect(panel.getByRole('alert')).toHaveText(message)
    await expect(panel.getByRole('option')).toHaveCount(0)
  }

  const empty = await search(page, 'screen:mail definitely-missing')
  await expect(empty.getByRole('alert')).toHaveCount(0)
  await expect(empty.getByRole('option')).toHaveCount(0)
  await expect(empty.getByText(/Nothing matches|لا توجد نتائج تطابق/)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(empty).toBeHidden()

  await page.keyboard.press('F1')
  const help = page.getByRole('dialog', {name: /^(Search|بحث)$/})
  await help.getByRole('textbox').fill('screen:mail')
  await expect(help.getByRole('listbox')).not.toContainText(/(Internal Mail|البريد الداخلي)\s*1/)
})
