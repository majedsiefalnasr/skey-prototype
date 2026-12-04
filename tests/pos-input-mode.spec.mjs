import {test, expect} from '@playwright/test'
import {CURRENT_USER} from '../concepts/app/prototype/fixtures/profile.js'

test.beforeEach(({}, info) => test.skip(!['desktop', 'mobile-touch'].includes(info.project.name), 'behaviour is the same in every appearance'))

async function openOrder(page) {
  await page.route('https://cdn.jsdelivr.net/**', route => route.abort())
  await page.addInitScript(email => {
    if (!localStorage.getItem('skey-proto-accounts')) localStorage.setItem('skey-proto-accounts', JSON.stringify([{email, pinHash: 'set'}]))
  }, CURRENT_USER.email)
  await page.goto('/pos-system-management/point-of-sale')
  await page.locator('.pos-view article[data-list-row-key="main-hall"] footer button').click()
  await page.getByRole('button', {name: /^A3, Occupied/}).click()
  await expect(page.locator('[data-fk="pay"]:visible')).toBeVisible()
}

const more = page => page.locator('.pos-view [data-fk="more"]')
const choice = (page, name) => page.getByRole('menuitemradio', {name, exact: true})
const inputMode = page => page.evaluate(() => ({applied: document.documentElement.dataset.input, saved: localStorage.getItem('skey-input-mode')}))

test('the More menu changes the input mode, keeps it and gives focus back', async ({page}, info) => {
  test.skip(info.project.name !== 'desktop', 'a device that can choose')
  await openOrder(page)
  await more(page).click()
  await expect(choice(page, 'Automatic')).toHaveAttribute('aria-checked', 'true')
  await expect(choice(page, 'Touch')).toHaveAttribute('aria-checked', 'false')
  expect(await inputMode(page)).toEqual({applied: 'pointer', saved: null})

  await choice(page, 'Touch').click()
  await expect(page.locator('.pos-view .mlist.open')).toHaveCount(0)
  await expect(more(page)).toBeFocused()
  expect(await inputMode(page)).toEqual({applied: 'touch', saved: 'touch'})

  await more(page).click()
  await expect(choice(page, 'Touch')).toHaveAttribute('aria-checked', 'true')
  await expect(page.getByRole('menuitem', {name: 'Settings'})).toHaveCSS('min-height', '44px')
  await choice(page, 'Mouse and keyboard').click()
  expect(await inputMode(page)).toEqual({applied: 'pointer', saved: 'pointer'})

  await page.reload()
  expect(await inputMode(page)).toEqual({applied: 'pointer', saved: 'pointer'})
})

test('the input mode choices work from the keyboard and Automatic follows the device', async ({page}, info) => {
  test.skip(info.project.name !== 'desktop', 'a device that can choose')
  await openOrder(page)
  await more(page).focus()
  await page.keyboard.press('Enter')
  await choice(page, 'Touch').focus()
  await page.keyboard.press('Enter')
  expect((await inputMode(page)).saved).toBe('touch')
  await expect(more(page)).toBeFocused()

  await more(page).click()
  await choice(page, 'Automatic').click()
  await page.mouse.move(300, 400)
  await page.mouse.click(300, 600)
  expect(await inputMode(page)).toEqual({applied: 'pointer', saved: 'auto'})
})

test('a phone can only use touch, and the menu says so', async ({page}, info) => {
  test.skip(info.project.name !== 'mobile-touch', 'a phone layout')
  await openOrder(page)
  await more(page).tap()
  await expect(choice(page, 'Touch')).toHaveAttribute('aria-checked', 'true')
  await expect(choice(page, 'Automatic')).toBeDisabled()
  await expect(choice(page, 'Mouse and keyboard')).toBeDisabled()
  await expect(page.getByText('A phone always uses touch.')).toBeVisible()
  await choice(page, 'Touch').tap()
  expect(await inputMode(page)).toEqual({applied: 'touch', saved: 'touch'})
})
