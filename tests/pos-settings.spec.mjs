import {test, expect} from '@playwright/test'

async function boot(page, path = '/pos-system-management/settings') {
  await page.route('https://cdn.jsdelivr.net/**', route => route.abort())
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
  await expect(view(page).locator('kbd')).toHaveCount(3)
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
  const images = view(page).locator('#pos-item-images')
  const details = view(page).locator('#pos-item-detail-images')
  await expect(images).toBeChecked()
  await expect(details).toBeChecked()
  await expect(details).toBeEnabled()
  await images.focus()
  await page.keyboard.press('Space')
  await expect(images).not.toBeChecked()
  await expect(details).toBeDisabled()
  await expect(images).toBeFocused()
  expect(await page.evaluate(() => localStorage.getItem('skey-pos-item-images'))).toBe('off')
  await page.reload()
  await section(page, 'menu').click()
  await expect(view(page).locator('#pos-item-images')).not.toBeChecked()
})

test('the administrator section is read only', async ({page}) => {
  await boot(page)
  await section(page, 'admin').click()
  await expect(view(page).getByText('14%')).toBeVisible()
  await expect(view(page).locator('input, select')).toHaveCount(0)
})

test('the lock minutes are saved', async ({page}) => {
  await boot(page)
  await view(page).locator('#pos-auto-lock').selectOption('10')
  await page.reload()
  await expect(view(page).locator('#pos-auto-lock')).toHaveValue('10')
})
