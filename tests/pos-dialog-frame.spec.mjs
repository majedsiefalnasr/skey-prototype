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

const dialog = page => page.locator('[data-pos-dialog] [role="dialog"]')
const scrim = page => page.locator('[data-pos-dialog-scrim]')

test('a POS dialog is framed like the shared dialogs and keeps its 400 and 600px widths', async ({page}, info) => {
  test.skip(info.project.name !== 'desktop', 'a window wide enough for both sizes')
  await openOrder(page)
  await page.locator('.pos-view [data-fk="more"]').click()
  await page.getByRole('menuitem', {name: 'Cash in / out'}).click()
  await expect(dialog(page)).toBeVisible()
  await expect(scrim(page)).toHaveCSS('z-index', '130')
  await expect(scrim(page)).toHaveCSS('padding-top', '24px')
  await expect(dialog(page)).toHaveCSS('width', '400px')
  await page.keyboard.press('Escape')
  await expect(dialog(page)).toHaveCount(0)

  await page.locator('.pos-view [data-action="item"]', {hasText: 'Kofta'}).first().click()
  await expect(dialog(page)).toBeVisible()
  await expect(dialog(page)).toHaveCSS('width', '600px')
})

test('a POS dialog fills a phone with no padding around it', async ({page}, info) => {
  test.skip(info.project.name !== 'mobile-touch', 'a phone layout')
  await openOrder(page)
  await page.locator('.pos-view [data-fk="more"]').tap()
  await page.getByRole('menuitem', {name: 'Cash in / out'}).tap()
  await expect(dialog(page)).toBeVisible()
  await expect(scrim(page)).toHaveCSS('padding-top', '0px')
  const box = await dialog(page).boundingBox()
  expect(box).toMatchObject({x: 0, y: 0, width: 390})
})
