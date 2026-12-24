import {test, expect} from '@playwright/test'
import {blockJsDelivr} from './support/browser.mjs'

// #218 — pin or unpin a note from its card menu. note-1 starts pinned,
// note-2 (a Draft) starts unpinned.

async function go(page, rtl) {
  await blockJsDelivr(page)
  await page.goto('/help-screens/notes')
  for (const [name, checked] of [['Simulate loading', false], ['Right-to-left (RTL)', rtl]]) {
    const toggle = page.getByLabel(name)
    await toggle.evaluate((element, value) => {
      element.checked = value
      element.dispatchEvent(new Event('change', {bubbles: true}))
    }, checked)
  }
  const hideKit = page.getByLabel('Hide')
  if (await hideKit.isVisible()) await hideKit.click()
}

const card = (page, id) => page.getByTestId(`collab-card-${id}`)
const menuButton = (page, id) => page.getByTestId(`note-card-menu-${id}`)
const pinned = (page, id) => page.getByTestId(`note-pinned-${id}`)
const pinItem = (page, id) => page.getByTestId(`note-card-pin-${id}`)
const choosePinned = async page => {
  await page.getByTestId('quick-menu-summary').click()
  await page.getByRole('menuitemradio', {name: /Pinned|مثبتة/}).click()
}

// The card test id is added by the shared Kanban card renderer for stable
// component-level assertions; interaction locators use roles or test ids.

test('the card menu pins a note and the card shows it', async ({page}, info) => {
  await go(page, Boolean(info.project.use.rtl))
  await expect(pinned(page, 'note-2')).toHaveCount(0)
  await menuButton(page, 'note-2').click()
  await pinItem(page, 'note-2').click()
  await expect(pinned(page, 'note-2')).toHaveCount(1)
  await expect(page.getByRole('status').getByText(/Note pinned|تم تثبيت الملاحظة/)).toBeVisible()
  await menuButton(page, 'note-2').click()
  await expect(pinItem(page, 'note-2')).toContainText(/Unpin note|إلغاء تثبيت الملاحظة/)
})

test('the card menu unpins a note and the Pinned results drop it', async ({page}, info) => {
  await go(page, Boolean(info.project.use.rtl))
  await expect(pinned(page, 'note-1')).toHaveCount(1)
  await menuButton(page, 'note-1').click()
  await pinItem(page, 'note-1').click()
  await expect(pinned(page, 'note-1')).toHaveCount(0)
  await choosePinned(page)
  await expect(page.getByTestId(/^collab-card-/)).toHaveCount(0)
})

test('a note pinned from the menu appears in the Pinned results and survives a reload', async ({page}, info) => {
  await go(page, Boolean(info.project.use.rtl))
  await menuButton(page, 'note-2').click()
  await pinItem(page, 'note-2').click()
  // The pin is saved when the simulated work ends, not on the click.
  await expect(pinned(page, 'note-2')).toHaveCount(1)
  await page.reload()
  await expect(pinned(page, 'note-2')).toHaveCount(1)
  const saved = await page.evaluate(() => JSON.parse(sessionStorage.getItem('skey-proto-collab')))
  expect(saved.entities.note.find(note => note.id === 'note-2').pinned).toBe(true)
  await choosePinned(page)
  await expect(page.getByTestId(/^collab-card-/)).toHaveCount(2)
  await expect(card(page, 'note-2')).toBeVisible()
})

test('unpinning from Pinned results returns focus to the quick filter', async ({page}, info) => {
  await go(page, Boolean(info.project.use.rtl))
  await choosePinned(page)
  await menuButton(page, 'note-1').click()
  await pinItem(page, 'note-1').click()
  await expect(page.getByTestId('quick-menu-summary')).toBeFocused()
})

test('the card menu pins by keyboard and returns focus to its button', async ({page}, info) => {
  test.skip(info.project.name === 'mobile-touch' || info.project.name === 'mobile-rtl', 'Keyboard path is checked on desktop')
  await go(page, Boolean(info.project.use.rtl))
  await menuButton(page, 'note-2').focus()
  await page.keyboard.press('Enter')
  await expect(pinItem(page, 'note-2')).toBeVisible()
  await page.keyboard.press('ArrowDown')
  await expect(pinItem(page, 'note-2')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(pinned(page, 'note-2')).toHaveCount(1)
  await expect(menuButton(page, 'note-2')).toBeFocused()
})
