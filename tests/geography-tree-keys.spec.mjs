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

// Opens Egypt, starts editing it and changes its name.
async function startEditing(page) {
  await openTree(page)
  // Enter opens the location without folding its branch, unlike a click.
  await row(page, 'EG').focus()
  await page.keyboard.press('Enter')
  await page.locator('.geo-record-view [data-geo-record-action="modify"]').last().evaluate(el => el.click())
  const name = page.locator('#geo-field-name')
  const value = `${await name.inputValue()} edited`
  await name.fill(value)
  return {name, value}
}

const confirmBox = page => page.locator('#collab-confirm.open')
const keepEditing = page => confirmBox(page).locator('[data-confirm-cancel]').click()
const showFlow = page => page.locator('#geo-hierarchy-panel [data-geo-view="flow"]').click()
// The node toolbar only shows on hover, so its button is clicked directly.
const flowAction = (page, action, code) =>
  page.locator(`#geo-flow-pane [data-geo-flow-node-action="${action}"][data-geo-node-target="${code}"]`).evaluate(el => el.click())

test('clicking the location being edited keeps its edits', async ({page}) => {
  const {name, value} = await startEditing(page)
  await row(page, 'EG').click()
  await expect(name).toHaveValue(value)
  await row(page, 'EG').press('Enter')
  await expect(name).toHaveValue(value)
  await expect(confirmBox(page)).toHaveCount(0)
})

test('a new location is not dropped by clicking its parent', async ({page}) => {
  await openTree(page)
  await showFlow(page)
  await flowAction(page, 'new', 'EG')
  const name = page.locator('#geo-field-name')
  await name.fill('Unsaved child')
  await page.locator('#geo-hierarchy-panel [data-geo-view="tree"]').click()
  await row(page, 'EG').click()
  await expect(confirmBox(page)).toBeVisible()
  await keepEditing(page)
  await expect(name).toHaveValue('Unsaved child')
})

test('flow toolbar actions ask before dropping unsaved edits', async ({page}) => {
  const {name, value} = await startEditing(page)
  await showFlow(page)
  await flowAction(page, 'modify', 'EG')
  await expect(confirmBox(page)).toHaveCount(0)
  await expect(name).toHaveValue(value)
  for (const action of ['modify', 'new']) {
    await flowAction(page, action, 'CAI')
    await expect(confirmBox(page)).toBeVisible()
    await keepEditing(page)
    await expect(confirmBox(page)).toHaveCount(0)
    await expect(name).toHaveValue(value)
  }
  await flowAction(page, 'modify', 'CAI')
  await confirmBox(page).locator('[data-confirm-ok]').click()
  await expect(recordCode(page)).toHaveValue('CAI')
})

test('a fullscreen flow node click asks before opening its details', async ({page}) => {
  const {name, value} = await startEditing(page)
  await showFlow(page)
  await page.locator('[data-geo-flow-fullscreen]:visible').first().click()
  await page.locator('#geo-flow-pane [data-geo-node="CAI"]').dispatchEvent('click')
  await expect(confirmBox(page)).toBeVisible()
  await expect(page.locator('#geo-flow-node-scrim.open')).toHaveCount(0)
  await keepEditing(page)
  await expect(name).toHaveValue(value)
})

test('refreshing the tree asks before dropping unsaved edits', async ({page}) => {
  test.skip(page.viewportSize().width < 1200, 'no refresh button on a narrow screen')
  const {name, value} = await startEditing(page)
  await page.locator('.geo-tree-refresh').click()
  await expect(confirmBox(page)).toBeVisible()
  await keepEditing(page)
  await expect(name).toHaveValue(value)
})

test('Escape closes only the confirm, also after a click on its text', async ({page}) => {
  const {name, value} = await startEditing(page)
  await row(page, 'CAI').click()
  await confirmBox(page).locator('#collab-confirm-body').click()
  await page.keyboard.press('Escape')
  await expect(confirmBox(page)).toHaveCount(0)
  await expect(row(page, 'CAI')).toBeVisible()
  await expect(name).toHaveValue(value)
})

test('a held Enter does not discard the edits', async ({page}) => {
  const {name, value} = await startEditing(page)
  await row(page, 'CAI').focus()
  await page.keyboard.down('Enter')
  await expect(confirmBox(page).locator('[data-confirm-cancel]')).toBeFocused()
  await page.keyboard.down('Enter')
  await page.keyboard.down('Enter')
  await page.keyboard.up('Enter')
  await expect(name).toHaveValue(value)
  await expect(recordCode(page)).not.toHaveValue('CAI')
})

test('the Discard button follows a language change', async ({page}) => {
  test.skip(page.viewportSize().width < 1200, 'behaviour is the same in every appearance')
  await startEditing(page)
  const rtl = on => page.locator('#rtl').evaluate((control, checked) => {
    control.checked = checked
    control.dispatchEvent(new Event('change', {bubbles: true}))
  }, on)
  await row(page, 'CAI').click()
  const discard = confirmBox(page).locator('[data-confirm-ok]')
  await rtl(true)
  await expect(discard).toHaveText(/[\u0600-\u06ff]/)
  await rtl(false)
  await expect(discard).toHaveText('Discard')
})
