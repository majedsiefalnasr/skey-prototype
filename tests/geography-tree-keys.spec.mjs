import {test, expect} from '@playwright/test'
import {boot, openSurface} from './support/browser.mjs'

const pageErrors = new WeakMap()
test.beforeEach(async ({page}) => {
  const errors = []
  pageErrors.set(page, errors)
  page.on('pageerror', error => errors.push(error.message))
  await boot(page, process.env.PARITY_URL ?? 'http://127.0.0.1:4173')
})

test.afterEach(async ({page}) => {
  expect(pageErrors.get(page) ?? []).toEqual([])
})

// Opens the first record (Egypt) and returns the location tree; on a narrow
// screen it lives in the hierarchy dialog behind the panel toggle.
async function openTree(page) {
  await openSurface(page, 'geo-list')
  await page.locator('[data-list-open-record]').first().click()
  if (page.viewportSize().width < 1200) await page.locator('[data-geo-tree-collapse]').click()
  return page.getByRole('tree', {name: /.+/})
}

const row = (page, code) => page.locator(`#geo-tree [data-geo-node="${code}"]`)
const recordCode = page => page.locator('#geo-field-code')

async function arrows(page) {
  const rtl = await page.evaluate(() => document.documentElement.dir === 'rtl')
  return {forward: rtl ? 'ArrowLeft' : 'ArrowRight', back: rtl ? 'ArrowRight' : 'ArrowLeft'}
}

test('the location tree is one Tab stop and arrows move without changing the record', async ({page}) => {
  const tree = await openTree(page)
  const {forward, back} = await arrows(page)
  await expect(tree.locator('[data-geo-node][tabindex="0"]')).toHaveCount(1)
  await expect(tree.locator('[data-geo-node][tabindex="-1"]').first()).toBeAttached()
  const opened = await recordCode(page).inputValue()

  await row(page, 'EG').focus()
  if (await row(page, 'EG').getAttribute('aria-expanded') === 'false') await page.keyboard.press(forward)
  await page.keyboard.press('ArrowDown')
  await expect(row(page, 'CAI')).toBeFocused()
  await expect(row(page, 'CAI')).toHaveAttribute('tabindex', '0')

  if (await row(page, 'CAI').getAttribute('aria-expanded') === 'true') await page.keyboard.press(back)
  await expect(row(page, 'CAI')).toHaveAttribute('aria-expanded', 'false')
  await page.keyboard.press(forward)
  await expect(row(page, 'CAI')).toHaveAttribute('aria-expanded', 'true')
  await expect(row(page, 'CAI')).toBeFocused()
  await page.keyboard.press(forward)
  await expect(row(page, 'NSC')).toBeFocused()
  await page.keyboard.press(back)
  await expect(row(page, 'CAI')).toBeFocused()
  await page.keyboard.press('End')
  const last = tree.locator('[data-geo-node]').last()
  await expect(last).toBeFocused()
  await expect(last).toHaveAttribute('data-geo-node', 'AIN')
  // The last row does not wrap to the first.
  await page.keyboard.press('ArrowDown')
  await expect(last).toBeFocused()
  // A location with no children has nothing to open: focus stays.
  await page.keyboard.press(forward)
  await expect(last).toBeFocused()
  await page.keyboard.press('Home')
  await expect(row(page, 'EG')).toBeFocused()
  await expect(recordCode(page)).toHaveValue(opened)
})

for (const key of ['Enter', 'Space']) {
  test(`${key} opens the focused location, keeps focus and leaves its children as they were`, async ({page}) => {
    await openTree(page)
    await row(page, 'EG').focus()
    const {forward} = await arrows(page)
    if (await row(page, 'EG').getAttribute('aria-expanded') === 'false') await page.keyboard.press(forward)
    await page.keyboard.press('ArrowDown')
    const before = await row(page, 'CAI').getAttribute('aria-expanded')
    await page.keyboard.press(key)
    await expect(recordCode(page)).toHaveValue('CAI')
    await expect(row(page, 'CAI')).toHaveAttribute('aria-current', 'true')
    await expect(row(page, 'CAI')).toHaveAttribute('aria-expanded', before)
    await expect(row(page, 'CAI')).toBeFocused()
  })
}

test('each level of the location tree is indented past its parent', async ({page}) => {
  await openTree(page)
  const {forward} = await arrows(page)
  for (const code of ['EG', 'CAI']) {
    await row(page, code).focus()
    if (await row(page, code).getAttribute('aria-expanded') === 'false') await page.keyboard.press(forward)
  }
  const rtl = forward === 'ArrowLeft'
  const start = async code => {
    const box = await row(page, code).locator('strong').boundingBox()
    return rtl ? -(box.x + box.width) : box.x
  }
  const [country, governorate, district] = [await start('EG'), await start('CAI'), await start('NSC')]
  expect(governorate - country).toBeGreaterThanOrEqual(16)
  expect(district - governorate).toBeGreaterThanOrEqual(16)
})

test('Tab leaves the tree in one step', async ({page}) => {
  const tree = await openTree(page)
  await row(page, 'EG').focus()
  await page.keyboard.press('Tab')
  await expect(tree.locator('[data-geo-node]:focus')).toHaveCount(0)
})

test('arrows walk search results without hiding the children the search keeps shown', async ({page}) => {
  await openTree(page)
  const {back} = await arrows(page)
  await page.locator('#geo-tree-search').fill('nasr')
  await row(page, 'NSC').focus()
  await page.keyboard.press(back)
  await expect(row(page, 'CAI')).toBeFocused()
  await page.keyboard.press(back)
  await expect(row(page, 'EG')).toBeFocused()
  await expect(row(page, 'EG')).toHaveAttribute('aria-expanded', 'true')
})

test('a search with no match leaves no tree stop, and clearing it brings one back', async ({page}) => {
  const tree = await openTree(page)
  await page.locator('#geo-tree-search').fill('zzzz')
  await expect(tree.locator('[data-geo-node]')).toHaveCount(0)
  await page.keyboard.press('ArrowDown')
  await expect(page.locator('#geo-tree-search')).toBeFocused()
  await page.locator('#geo-tree-search').fill('')
  await expect(tree.locator('[data-geo-node][tabindex="0"]')).toHaveCount(1)
})

test('Tab stays inside the hierarchy dialog from the tree stop', async ({page}) => {
  test.skip(page.viewportSize().width >= 1200, 'The tree is a dialog only below 1200px')
  await openTree(page)
  await row(page, 'EG').focus()
  for (const key of ['Tab', 'Shift+Tab']) {
    for (let press = 0; press < 8; press += 1) {
      await page.keyboard.press(key)
      await expect(page.locator('#geo-hierarchy-scrim :focus')).toHaveCount(1)
    }
  }
})

// Some screen readers activate a row with a click that carries no pointer detail.
test('a click with no pointer detail opens the location and toggles its children', async ({page}) => {
  await openTree(page)
  await row(page, 'EG').focus()
  const {forward} = await arrows(page)
  if (await row(page, 'EG').getAttribute('aria-expanded') === 'false') await page.keyboard.press(forward)
  const before = await row(page, 'CAI').getAttribute('aria-expanded')
  await row(page, 'CAI').evaluate(element => element.click())
  await expect(recordCode(page)).toHaveValue('CAI')
  await expect(row(page, 'CAI')).toHaveAttribute('aria-expanded', before === 'true' ? 'false' : 'true')
})

test('a tree click while editing asks before dropping unsaved edits', async ({page}) => {
  await openTree(page)
  await page.locator('.geo-record-view [data-geo-record-action="modify"]').last().evaluate(el => el.click())
  const name = page.locator('#geo-field-name')
  const original = await name.inputValue()
  await name.fill(`${original} edited`)
  await row(page, 'CAI').click()
  const confirm = page.locator('#collab-confirm.open')
  await expect(confirm).toBeVisible()
  await expect(name).toHaveValue(`${original} edited`)
  await confirm.locator('[data-confirm-cancel]').click()
  await expect(recordCode(page)).not.toHaveValue('CAI')
  await row(page, 'CAI').click()
  await confirm.locator('[data-confirm-ok]').click()
  await expect(recordCode(page)).toHaveValue('CAI')
})
