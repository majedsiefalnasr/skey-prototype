import {test, expect} from '@playwright/test'
import {blockJsDelivr} from './support/browser.mjs'

async function boot(page, path = '/pos-system-management/settings') {
  await blockJsDelivr(page)
  await page.goto(path)
  if (test.info().project.use.rtl)
    await page.locator('#rtl').evaluate(control => {
      control.checked = true
      control.dispatchEvent(new Event('change', {bubbles: true}))
    })
}

const view = page => page.locator('.pos-settings-view')
const section = (page, key) => view(page).locator(`[data-pos-settings-section="${key}"]`)

test('POS Settings lists four sections and shows the current one', async ({page}) => {
  await boot(page)
  await expect(view(page).locator('[data-pos-settings-section]')).toHaveCount(4)
  await expect(section(page, 'device')).toHaveAttribute('aria-current', 'page')
  await expect(view(page).locator('#pos-auto-lock')).toBeVisible()
  await expect(view(page).getByRole('heading', {level: 2, name: await section(page, 'device').innerText()})).toBeVisible()
  // A phone has no keyboard to take the shortcuts.
  const keys = view(page).locator('kbd')
  await expect(keys).toHaveCount(3)
  if (page.viewportSize().width < 640) await expect(keys.first()).toBeHidden()
  else await expect(keys.first()).toBeVisible()
})

test('choosing a section keeps focus on its entry and shows only that section', async ({page}) => {
  await boot(page)
  await section(page, 'chef').click()
  await expect(section(page, 'chef')).toHaveAttribute('aria-current', 'page')
  await expect(section(page, 'chef')).toBeFocused()
  await expect(view(page).locator('#pos-chef-sound')).toBeVisible()
  await expect(view(page).locator('#pos-auto-lock')).toHaveCount(0)
})

test('the Chef display settings are kept on this device and read by the Chef display', async ({page}) => {
  await boot(page)
  await section(page, 'chef').click()
  const sound = view(page).locator('#pos-chef-sound')
  await expect(sound).toBeChecked()
  await sound.focus()
  await page.keyboard.press('Space')
  await expect(sound).not.toBeChecked()
  expect(await page.evaluate(() => localStorage.getItem('skey-chef-sound'))).toBe('off')
  await page.goto('/pos-system-management/kitchen')
  await expect(page.locator('.kitchen-view [data-action="sound"]')).toHaveAttribute('aria-pressed', 'false')
})

test('the Menu section keeps the item image choices and ties the details choice to the first', async ({page}) => {
  await boot(page)
  await section(page, 'menu').click()
  const photos = view(page).locator('#pos-item-images-on')
  const names = view(page).locator('#pos-item-images-off')
  const details = view(page).locator('#pos-item-detail-images')
  await expect(photos).toBeChecked()
  await expect(details).toBeChecked()
  await expect(details).toBeEnabled()
  await photos.focus()
  await page.keyboard.press('ArrowDown')
  await expect(names).toBeChecked()
  await expect(names).toBeFocused()
  await expect(details).toBeDisabled()
  expect(await page.evaluate(() => localStorage.getItem('skey-pos-item-images'))).toBe('off')
  await page.reload()
  await section(page, 'menu').click()
  await expect(view(page).locator('#pos-item-images-off')).toBeChecked()
})

test('the administrator section is read only and says once who changes it', async ({page}) => {
  await boot(page)
  await section(page, 'admin').click()
  await expect(view(page).getByText('14%')).toBeVisible()
  await expect(view(page).locator('input, select')).toHaveCount(0)
  await expect(view(page).locator('dd li')).toHaveCount(4)
  await expect(view(page).locator('.badge')).toHaveCount(0)
  await expect(view(page).locator('#pos-settings-section-admin p')).toHaveCount(1)
})

test('the lock minutes are saved', async ({page}) => {
  await boot(page)
  await view(page).locator('#pos-auto-lock').selectOption('10')
  await page.reload()
  await expect(view(page).locator('#pos-auto-lock')).toHaveValue('10')
})
