// Every screen starts its heading the same way: the same space above the
// breadcrumb, a loading skeleton on arrival, and a breadcrumb that wraps whole
// items on a phone instead of breaking them.
import {test, expect} from '@playwright/test'
import {PATH_BY_VIEW} from '../concepts/app/core/routes.js'

// Customer display has no breadcrumb: it faces the customer.
const VIEW_PATHS = Object.entries(PATH_BY_VIEW)
  .filter(([view]) => !['launchpad', 'signin', 'record', 'customer-record', 'geo-record', 'people-record'].includes(view))
  .map(([, path]) => path)
const PATHS = [...VIEW_PATHS, '/dashboard', '/customers/unavailable?screen=Test']
const RECORD_PATHS = [PATH_BY_VIEW.list, PATH_BY_VIEW['customers-list'], PATH_BY_VIEW['geo-list']]
const TOP_GAP = 12

test.beforeEach(async ({page}, info) => {
  test.skip(!['desktop', 'mobile-touch'].includes(info.project.name), 'Layout is checked at one desktop and one phone width')
  await page.addInitScript(() => {
    window.__skeletons = []
    new MutationObserver(records => records.forEach(record => record.addedNodes.forEach(node => {
      if (node.classList?.contains('skeleton-overlay')) window.__skeletons.push(node.children.length)
    }))).observe(document, {childList: true, subtree: true})
  })
})

async function open(page, path) {
  await page.goto(path)
  await expect.poll(() => page.evaluate(() => document.querySelector('.page-content > :not([hidden])') !== null)).toBe(true)
  await expect(page.locator('.skeleton-overlay')).toHaveCount(0)
}

const topGap = page => page.evaluate(() => {
  const content = document.querySelector('.page-content')
  const crumbs = [...content.querySelectorAll('nav')].find(nav => nav.querySelector('[data-home-link]') && nav.checkVisibility())
  return crumbs ? Math.round(crumbs.getBoundingClientRect().top - content.getBoundingClientRect().top + content.scrollTop) : null
})

// The text of each breadcrumb item that spans more than one line.
const brokenCrumbs = page => page.evaluate(() => {
  const crumbs = [...document.querySelectorAll('.page-content nav')].find(nav => nav.querySelector('[data-home-link]') && nav.checkVisibility())
  return [...crumbs.children].filter(item => {
    const range = document.createRange()
    range.selectNodeContents(item)
    return new Set([...range.getClientRects()].map(rect => Math.round(rect.top))).size > 1
  }).map(item => item.textContent.trim())
})

test('every screen leaves the same space above its breadcrumb', async ({page}) => {
  test.setTimeout(180000)
  for (const path of PATHS.filter(path => path !== PATH_BY_VIEW['customer-display'])) {
    await open(page, path)
    expect.soft(await topGap(page), path).toBe(TOP_GAP)
  }
  for (const path of RECORD_PATHS) {
    await open(page, path)
    await page.locator('[data-list-open-record]:visible').first().click()
    await expect(page.locator('.skeleton-overlay')).toHaveCount(0)
    expect.soft(await topGap(page), `${path} record`).toBe(TOP_GAP)
  }
})

test('every screen shows a loading skeleton on arrival', async ({page}) => {
  test.setTimeout(180000)
  for (const path of PATHS) {
    await page.goto(path)
    await expect.soft.poll(() => page.evaluate(() => window.__skeletons.length), {message: path, timeout: 3000}).toBeGreaterThan(0)
    expect.soft(await page.evaluate(() => Math.max(0, ...window.__skeletons)), `${path} shapes`).toBeGreaterThan(0)
  }
})

test('a narrow screen wraps the breadcrumb between items, not inside them', async ({page}, info) => {
  test.skip(info.project.name !== 'mobile-touch', 'Phone only')
  test.setTimeout(180000)
  await page.setViewportSize({width: 320, height: 700})
  for (const path of PATHS.filter(path => path !== PATH_BY_VIEW['customer-display'])) {
    await open(page, path)
    expect.soft(await brokenCrumbs(page), path).toEqual([])
    expect.soft(await page.evaluate(() => document.querySelector('.page-content').scrollWidth - document.querySelector('.page-content').clientWidth), `${path} overflow`).toBeLessThanOrEqual(0)
  }
})

test('a screen keeps its own name at the end of its breadcrumb', async ({page}) => {
  for (const view of ['notes', 'activities', 'events', 'people']) {
    await open(page, PATH_BY_VIEW[view])
    const title = await page.locator('.page-content h1:visible').first().textContent()
    await expect.soft(page.locator('.page-content nav [aria-current="page"]:visible'), view).toHaveText(title.trim())
  }
})

test('the screens on the shared page heading follow both languages', async ({page}) => {
  const screens = [
    ['customers-list', '.customer-list-view', 'Customers', 'العملاء'],
    ['list', '.list-view', 'Sales Invoice', 'فاتورة المبيعات'],
    ['geo-list', '.geo-list-view', 'Geographical Structure', 'الهيكل الجغرافي'],
    ['people', '.people-view', 'People Data', 'بيانات الأشخاص'],
    ['notifications', '.notifications-list-view', 'Notifications', 'الإشعارات'],
    ['notes', '.notes-view', 'Notes', 'الملاحظات'],
    ['activities', '.activities-view', 'Activities', 'الأنشطة'],
    ['events', '.events-view', 'Events', 'الأحداث'],
    ['email', '.email-view', 'Internal Mail', 'البريد الداخلي'],
    ['profile', '.profile-view', 'Profile', 'الملف الشخصي'],
    ['pos-settings', '.pos-settings-view', 'POS Settings', 'إعدادات نقاط البيع'],
    ['organization', '.organization-view', 'Organization Center', 'مركز المؤسسة']
  ]
  for (const [view, root, english, arabic] of screens) {
    await open(page, PATH_BY_VIEW[view])
    const head = page.locator(`${root} .phead`).first()
    await expect(head.locator('h1')).toHaveClass(/text-page-title/)
    await expect(head.locator('nav .sep:not([aria-hidden="true"])')).toHaveCount(0)
    for (const [rtl, title, home] of [[true, arabic, 'الرئيسية'], [false, english, 'Home']]) {
      await page.evaluate(on => {
        const box = document.getElementById('rtl')
        box.checked = on
        box.dispatchEvent(new Event('change', {bubbles: true}))
      }, rtl)
      await expect(head.locator('h1')).toHaveText(title)
      await expect(head.locator('nav [data-home-link]')).toHaveText(home)
      await expect(head.locator('nav [aria-current="page"]')).toHaveText(title)
    }
  }
})

test('People keeps its section link and purpose line in the shared heading', async ({page}) => {
  await open(page, PATH_BY_VIEW.people)
  const head = page.locator('.people-view .phead').first()
  const section = head.locator('nav [data-collab-home]')
  const note = head.locator('p')
  await page.evaluate(() => {
    const box = document.getElementById('rtl')
    box.checked = true
    box.dispatchEvent(new Event('change', {bubbles: true}))
  })
  await expect(section).toHaveText('الشاشات المساعدة')
  await expect(note).toHaveText(/الأشخاص/)
  await expect(note).toHaveAttribute('data-i18n', /People you deal with/)
  await section.click()
  await expect(page).toHaveURL(/\/help-screens$/)
})

test('Help Screens headings work by keyboard and add no Manage menu', async ({page}) => {
  const screens = [
    ['notes', '.notes-view', '[data-collab-new]'],
    ['activities', '.activities-view', '[data-collab-new]'],
    ['events', '.events-view', '[data-collab-new]'],
    ['email', '.email-view', '.email-compose']
  ]
  for (const [view, root, primary] of screens) {
    await open(page, PATH_BY_VIEW[view])
    const head = page.locator(`${root} .phead`).first()
    await expect(head.locator('.data-page-manage')).toHaveCount(0)
    await expect(head.locator('.r > button')).toHaveCount(1)
    await expect(head.locator(`.r > button${primary}`)).toBeVisible()
    await head.getByRole('link', {name: 'Help Screens'}).press('Enter')
    await expect(page).toHaveURL(/\/help-screens$/)
  }
})

test('the customer and location records use the shared record heading', async ({page}) => {
  const records = [
    [PATH_BY_VIEW['customers-list'], '.customer-list-view', '.customer-record-view', '.customer-back', 'Customers', 'العملاء'],
    [PATH_BY_VIEW['geo-list'], '.geo-list-view', '.geo-record-view', '.geo-back-list', 'Geographical Structure', 'الهيكل الجغرافي']
  ]
  for (const [path, list, record, back, english, arabic] of records) {
    await open(page, path)
    await page.locator(`${list} [data-list-open-record]:visible`).first().click()
    const head = page.locator(`${record} .phead`)
    const current = head.locator('nav [aria-current="page"]')
    await expect(head.locator('h1')).toHaveClass(/text-page-title/)
    await expect(head.locator('nav .sep:not([aria-hidden="true"])')).toHaveCount(0)
    await expect(head.locator('.recacts')).toBeVisible()
    await expect(current).toHaveText('All')
    for (const [rtl, crumb, name] of [[true, 'الكل', arabic], [false, 'All', english]]) {
      await page.evaluate(on => {
        const box = document.getElementById('rtl')
        box.checked = on
        box.dispatchEvent(new Event('change', {bubbles: true}))
      }, rtl)
      await expect(current).toHaveText(crumb)
      await expect(head.locator(back)).toHaveText(name)
    }
    await head.locator(back).press('Enter')
    await expect(page.locator(list)).toBeVisible()
  }
})

test('the invoice record uses the shared record heading and keeps its controls', async ({page}) => {
  await open(page, PATH_BY_VIEW.list)
  await page.locator('.list-view [data-list-open-record]:visible').first().click()
  await expect(page.locator('.skeleton-overlay')).toHaveCount(0)
  const head = page.locator('.page-content > .phead')
  const title = head.locator('h1')
  const current = head.locator('nav [aria-current="page"]')
  await expect(title).toHaveClass(/text-page-title/)
  await expect(title).toHaveText(/^Sales Invoice \d+$/)
  await expect(current).toHaveText('All')
  await expect(head.locator('.stpill')).toBeVisible()
  await expect(head.locator('nav .sep:not([aria-hidden="true"])')).toHaveCount(0)

  const favourite = head.locator('.fav-toggle')
  await favourite.click()
  await expect(favourite).toHaveAttribute('aria-pressed', 'true')

  for (const name of ['Change status', 'More']) {
    const trigger = head.locator(`[data-act="${name}"]`)
    await trigger.click()
    await expect(trigger).toHaveAttribute('aria-expanded', 'true')
    await page.keyboard.press('Escape')
    await expect(trigger).toHaveAttribute('aria-expanded', 'false')
  }

  for (const [rtl, name, crumb] of [[true, /^فاتورة مبيعات \d+$/, 'الكل'], [false, /^Sales Invoice \d+$/, 'All']]) {
    await page.evaluate(on => {
      const box = document.getElementById('rtl')
      box.checked = on
      box.dispatchEvent(new Event('change', {bubbles: true}))
    }, rtl)
    await expect(title).toHaveText(name)
    await expect(current).toHaveText(crumb)
  }

  await head.locator('[data-act="More"]').click()
  await head.locator('[role="menuitem"][data-act="New"]').click()
  await expect(title).toHaveText('New sales invoice')
  await expect(current).toHaveText('New')
  await expect(head.locator('[data-act="Save"]')).toBeVisible()
  await expect(head.locator('[data-act="Modify"]')).toBeHidden()

  // The back crumb still runs through the unsaved-work guard.
  await head.locator('.record-back').press('Enter')
  await expect(page.getByRole('dialog', {name: 'You have unsaved work'})).toBeVisible()
})
