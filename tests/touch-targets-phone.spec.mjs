// #202: on a phone with touch, every control that was found under the documented
// size is 44px, the Buttons rule in DESIGN.md. The only 48px controls are the
// main selling actions (POS touch size), so the Pay button that pays a refund
// from the return payments list stays 44px.
import {test, expect} from '@playwright/test'
import {PATH_BY_VIEW} from '../concepts/app/core/routes.js'
import {CURRENT_USER} from '../concepts/app/prototype/fixtures/profile.js'
import {preparePos} from './support/pos.mjs'

const TOUCH = 44

test.beforeEach(({}, info) => test.skip(!['mobile-touch', 'mobile-rtl'].includes(info.project.name), 'touch sizes at 390px, in English and Arabic'))

const setLocale = async (page, rtl) => {
  await page.locator('#rtl').evaluate((el, value) => {
    el.checked = value
    el.dispatchEvent(new Event('change', {bubbles: true}))
  }, rtl)
  await expect(page.locator('html')).toHaveAttribute('lang', rtl ? 'ar' : 'en')
}

async function sizeOf(locator) {
  await expect(locator).toBeVisible()
  const box = await locator.boundingBox()
  return {width: Math.round(box.width), height: Math.round(box.height)}
}

const atLeastTouch = async locator => {
  const {width, height} = await sizeOf(locator)
  expect({width: width >= TOUCH, height: height >= TOUCH}).toEqual({width: true, height: true})
}

test('the assistant composer buttons are touch size', async ({page}, info) => {
  await page.goto(PATH_BY_VIEW['customers-list'])
  await setLocale(page, Boolean(info.project.use.rtl))
  await page.locator('.gtop .ai-btn').click()
  const toolbar = page.locator('.ai-toolbar')
  await expect(toolbar).toBeVisible()
  for (const control of [toolbar.locator('.ibtn').first(), toolbar.locator('.ai-slash-btn'), toolbar.locator('#ai-send')]) await atLeastTouch(control)
})

test('the invoice Save button is touch size, clean and edited', async ({page}, info) => {
  // A posted invoice cannot be modified, so open rows until one can.
  const modify = page.locator('.page-content > .phead [data-act="Modify"]')
  const open = async row => {
    await page.goto(PATH_BY_VIEW.list)
    await setLocale(page, Boolean(info.project.use.rtl))
    await page.locator('.list-view [data-list-open-record]:visible').nth(row).click()
    await expect(modify).toBeVisible()
  }
  await open(0)
  for (let row = 1; !(await modify.isEnabled()); row++) {
    expect(row).toBeLessThan(8)
    await open(row)
  }
  await modify.click()
  const save = page.locator('.page-content > .phead [data-act="Save"]')
  await atLeastTouch(save)
  const field = page.locator('#record-field-10')
  await field.fill('5')
  await field.press('Tab')
  await expect(save).toBeEnabled()
  await atLeastTouch(save)
})

test('the accent colour swatches are touch size', async ({page}, info) => {
  await page.goto('/system/profile?section=appearance')
  await setLocale(page, Boolean(info.project.use.rtl))
  const swatches = page.locator('.accent-swatch')
  await expect(swatches).toHaveCount(6)
  for (const swatch of await swatches.all()) await atLeastTouch(swatch)
})

test('the sign-in password pane controls are touch size', async ({page}, info) => {
  await page.addInitScript(() => {
    if (!window.sessionStorage.getItem('skey-proto-state')) window.sessionStorage.setItem('skey-proto-state', JSON.stringify({'signed-in': false, launchpad: true}))
  })
  await page.goto('/')
  await setLocale(page, Boolean(info.project.use.rtl))
  await page.locator('#si-email').fill(CURRENT_USER.email)
  await page.locator('#si-to2').click()
  const branchGo = page.locator('#si-branch-go')
  if (await branchGo.isVisible()) await branchGo.click()
  await atLeastTouch(page.locator('#si-show'))
  await atLeastTouch(page.locator('#si-change'))
})

test('the refund Pay button stays 44px, not the 48px of the selling actions', async ({page}, info) => {
  await preparePos(page)
  await page.goto('/pos-system-management/return-payments')
  await setLocale(page, Boolean(info.project.use.rtl))
  const pay = page.locator('.return-payments-view article[data-pos-status="due"] [data-pos-pay-refund]').first()
  expect((await sizeOf(pay)).height).toBe(TOUCH)
})
