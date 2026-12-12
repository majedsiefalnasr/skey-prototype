import {test, expect} from '@playwright/test'
import {boot, openSurface, settle} from './support/browser.mjs'

const BASE = process.env.PARITY_URL ?? 'http://127.0.0.1:4173'

// Advanced search is reached from two real triggers: the customer record's
// Search action and the geography record's Search item. Each pair is [English, Arabic].
const CASES = {
  customer: {
    surface: 'customer-record',
    trigger: '[data-customer-action="search"]',
    labels: {
      customerNo: ['Customer No.', 'رقم العميل'],
      customerName: ['Customer Name', 'اسم العميل'],
      typeGroup: ['Type or Group', 'النوع أو المجموعة'],
      country: ['Country', 'الدولة'],
      status: ['Status', 'الحالة'],
    },
    placeholders: {
      customerNo: ['e.g. 200010', 'مثال: 200010'],
      customerName: ['e.g. customer_412', 'مثال: customer_412'],
      typeGroup: ['e.g. Retail or General', 'مثال: تجزئة أو عام'],
      country: ['e.g. Egypt', 'مثال: مصر'],
    },
    options: {
      status: [['All statuses', 'كل الحالات'], ['Active', 'نشط'], ['Inactive', 'غير نشط']],
    },
    search: ['Search by customer number, name, type, or country', 'ابحث برقم العميل أو اسمه أو نوعه أو دولته'],
    heading: ['Matching customers', 'العملاء المطابقون'],
  },
  geo: {
    surface: 'geo-record',
    trigger: '[data-geo-record-action="search"]',
    labels: {
      code: ['Location Code', 'رمز الموقع'],
      name: ['Location Name', 'اسم الموقع'],
      type: ['Type', 'النوع'],
      status: ['Status', 'الحالة'],
    },
    placeholders: {
      code: ['e.g. CAI', 'مثال: CAI'],
      name: ['e.g. Cairo', 'مثال: القاهرة'],
    },
    options: {
      type: [['All types', 'كل الأنواع'], ['Country', 'الدولة'], ['Governorate', 'المحافظة'], ['City', 'المدينة'], ['District', 'الحي']],
      status: [['All statuses', 'كل الحالات'], ['Active', 'نشط'], ['Inactive', 'غير نشط']],
    },
    search: ['Search by location code, name, parent, or type', 'ابحث برمز الموقع أو اسمه أو الموقع الأعلى أو نوعه'],
    heading: ['Matching locations', 'المواقع المطابقة'],
  },
}

const pick = (pair, arabic) => (arabic ? pair[1] : pair[0])

async function setArabic(page, on) {
  await page.locator('#rtl').evaluate((el, arabic) => {
    el.checked = arabic
    el.dispatchEvent(new Event('change', {bubbles: true}))
  }, on)
  await expect(page.locator('html')).toHaveAttribute('lang', on ? 'ar' : 'en')
}

// The Search item lives in the closed Record menu, so open that menu first, as a user does.
async function openSearchFromRecord(page, context) {
  const item = page.locator(CASES[context].trigger).first()
  await page.locator('.menu', {has: item}).first().locator('button[aria-haspopup="menu"]').first().click()
  await item.click()
  await expect(page.locator('#adv-search-scrim')).toHaveClass(/open/)
}

async function expectSearchLanguage(page, context, arabic) {
  const config = CASES[context]
  for (const [key, pair] of Object.entries(config.labels)) {
    await expect(page.locator(`#adv-search-scrim label[for="as-${key}"]`)).toHaveText(pick(pair, arabic))
  }
  for (const [key, pair] of Object.entries(config.placeholders)) {
    await expect(page.locator(`#as-${key}`)).toHaveAttribute('placeholder', pick(pair, arabic))
  }
  for (const [key, pairs] of Object.entries(config.options)) {
    await expect(page.locator(`#as-${key} option`)).toHaveText(pairs.map(pair => pick(pair, arabic)))
  }
  await expect(page.locator('#adv-search-scrim .as-inp input')).toHaveAttribute('placeholder', pick(config.search, arabic))
  await expect(page.locator('#adv-search-scrim .as-list .as-grp')).toHaveText(pick(config.heading, arabic))
  // Static footer text is translated by data-i18n; the Esc key name stays as typed.
  await expect(page.locator('#adv-search-scrim .adv-search-close')).toHaveText(pick(['Close', 'إغلاق'], arabic))
  await expect(page.locator('#adv-search-scrim .as-foot [data-i18n="Navigate"]')).toHaveText(pick(['Navigate', 'التنقل'], arabic))
  await expect(page.locator('#adv-search-scrim .as-foot [data-i18n="Open"]')).toHaveText(pick(['Open', 'فتح'], arabic))
  await expect(page.locator('#adv-search-apply')).toHaveText(pick(['Apply', 'تطبيق'], arabic))
}

for (const context of Object.keys(CASES)) {
  test(`advanced search (${context}) follows the app language`, async ({page}) => {
    await boot(page, BASE)
    // RTL projects boot in Arabic, so pin the starting language rather than assume it.
    await setArabic(page, false)
    await openSurface(page, CASES[context].surface)
    await settle(page)
    await openSearchFromRecord(page, context)
    await expectSearchLanguage(page, context, false)
    await page.locator('#adv-search-scrim .adv-search-close').click()
    await setArabic(page, true)
    await openSearchFromRecord(page, context)
    await expectSearchLanguage(page, context, true)
  })
}
