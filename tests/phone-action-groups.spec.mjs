import {test, expect} from '@playwright/test'
import {boot, openSurface, settle} from './support/browser.mjs'

// Part of the mobile action-group audit (#178, #199): at 390px touch a group of actions keeps its
// primary actions in view and moves the secondary ones into the existing "…" menu.
const BASE = process.env.PARITY_URL ?? 'http://127.0.0.1:4173'
const PHONE_PROJECTS = ['mobile-touch', 'mobile-rtl']
const visible = (page, selector) => page.locator(selector).filter({visible: true}).first()

test.describe('phone', () => {
  test.beforeEach(({}, info) => test.skip(!PHONE_PROJECTS.includes(info.project.name), 'phone layout only'))

  test('geography flow toolbar fits the screen; Fit and Center sit in the menu', async ({page}) => {
    await boot(page, BASE)
    await openSurface(page, 'geo-record')
    await settle(page)
    await visible(page, '[data-geo-tree-collapse]').click()
    await visible(page, '#geo-hierarchy-panel [data-geo-view="flow"]').click()
    const tools = visible(page, '.geo-flow-tools')
    await expect(tools).toBeVisible()
    const box = await tools.boundingBox()
    const viewport = page.viewportSize().width
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(viewport + 1)
    expect(await tools.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
    const fullscreen = await visible(page, '[data-geo-flow-fullscreen]').boundingBox()
    expect(fullscreen.x).toBeGreaterThanOrEqual(0)
    expect(fullscreen.x + fullscreen.width).toBeLessThanOrEqual(viewport + 1)
    await expect(visible(page, '[data-geo-flow-zoom="out"]')).toBeVisible()
    await expect(visible(page, '[data-geo-flow-zoom="in"]')).toBeVisible()
    const more = tools.locator('.geo-flow-more > summary')
    await expect(more).toHaveAccessibleName(/\S/)
    expect((await more.boundingBox()).width).toBeGreaterThanOrEqual(44)
    await expect(tools.locator('[data-geo-flow-fit]:visible')).toHaveCount(0)
    await more.click()
    await expect(tools.locator('[data-geo-flow-fit]:visible')).toHaveCount(1)
    await expect(tools.locator('[data-geo-flow-center]:visible')).toHaveCount(1)
    await tools.locator('[data-geo-flow-fit]:visible').click()
    await expect(tools.locator('.geo-flow-more[open]')).toHaveCount(0)
  })

  for (const guard of [
    {name: 'customer', surface: 'customer-record', scrim: '#customer-gscrim', stay: 'customer-g-stay', save: 'customer-g-save', moved: ['customer-g-discard']},
    {name: 'invoice', surface: 'record', scrim: '#gscrim', stay: 'g-stay', save: 'g-save', moved: ['g-discard', 'g-newtab']},
  ]) {
    test(`${guard.name} unsaved-changes guard keeps Save and Stay on one row; the rest sit in the menu`, async ({page}) => {
      await boot(page, BASE)
      await openSurface(page, guard.surface)
      await settle(page)
      await page.evaluate(sel => document.querySelector(sel).classList.add('open'), guard.scrim)
      const scrim = page.locator(`${guard.scrim}.open`)
      await expect(scrim).toBeVisible()
      const stay = await scrim.locator(`#${guard.stay}`).boundingBox()
      const save = await scrim.locator(`#${guard.save}`).boundingBox()
      expect(Math.abs(stay.y - save.y)).toBeLessThanOrEqual(2)
      const foot = await scrim.locator('.dfoot').boundingBox()
      expect(foot.height).toBeLessThanOrEqual(stay.height + 40)
      const dlg = await scrim.locator('.dlg').boundingBox()
      for (const box of [stay, save]) {
        expect(box.x).toBeGreaterThanOrEqual(dlg.x)
        expect(box.x + box.width).toBeLessThanOrEqual(dlg.x + dlg.width + 1)
      }
      const more = scrim.locator('.guard-more > summary')
      await expect(more).toHaveAccessibleName(/\S/)
      expect((await more.boundingBox()).width).toBeGreaterThanOrEqual(44)
      for (const id of guard.moved) await expect(scrim.locator(`#${id}`)).toBeHidden()
      await more.click()
      for (const id of guard.moved) {
        await expect(scrim.locator(`[data-guard-proxy="${id}"]`)).toBeVisible()
      }
    })
  }
})

test.describe('desktop', () => {
  test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop', 'wide layout only'))

  test('geography flow toolbar keeps Fit and Center inline', async ({page}) => {
    await boot(page, BASE)
    await openSurface(page, 'geo-record')
    await settle(page)
    const flow = page.locator('[data-geo-view="flow"]').filter({visible: true}).first()
    await flow.click()
    const tools = visible(page, '.geo-flow-tools')
    await expect(tools.locator('[data-geo-flow-fit]:visible')).toHaveCount(1)
    await expect(tools.locator('[data-geo-flow-center]:visible')).toHaveCount(1)
    await expect(tools.locator('.geo-flow-more')).toBeHidden()
  })
})


test.describe('phone sidebar customize', () => {
  test.beforeEach(({}, info) => test.skip(!PHONE_PROJECTS.includes(info.project.name), 'phone layout only'))

  test('groups use the full width; Add screens opens a sheet; row actions sit in the menu', async ({page}) => {
    await boot(page, BASE)
    await settle(page)
    await page.locator('.side-customize-menu').first().dispatchEvent('click')
    const dialog = page.locator('#cscrim.open .dlg')
    await expect(dialog).toBeVisible()
    const viewport = page.viewportSize().width
    const group = dialog.locator('.cs-group').first()
    await expect(group).toBeVisible()
    await expect(dialog.locator('.cs-col-tree')).toBeHidden()
    const box = await group.boundingBox()
    expect(box.width).toBeGreaterThan(viewport * 0.8)
    // every control in the header and the first item is touch size and inside the screen
    for (const selector of ['.cs-group-expand', '.cs-group-hd .cs-more > summary', '.cs-group-item .cs-more > summary', '.cs-add-screens']) {
      const b = await group.locator(selector).first().boundingBox()
      expect(b.width, selector).toBeGreaterThanOrEqual(44)
      expect(b.height, selector).toBeGreaterThanOrEqual(44)
      expect(b.x, selector).toBeGreaterThanOrEqual(0)
      expect(b.x + b.width, selector).toBeLessThanOrEqual(viewport + 1)
    }
    expect((await group.locator('.cs-group-name').boundingBox()).width).toBeGreaterThan(100)
    await expect(group.locator('.cs-group-del')).toBeHidden()
    await expect(group.locator('.cs-item-del').first()).toBeHidden()
    // add a screen through the sheet
    const before = await group.locator('.cs-group-item').count()
    await group.locator('.cs-add-screens').click()
    const sheet = dialog.locator('.cs-col-tree')
    await expect(sheet).toBeVisible()
    await expect(page.locator('#cs-picker-close')).toBeFocused()
    const sheetBox = await sheet.boundingBox()
    expect(sheetBox.x).toBeGreaterThanOrEqual(0)
    expect(sheetBox.x + sheetBox.width).toBeLessThanOrEqual(viewport + 1)
    await sheet.locator('.cs-expand').first().click()
    await sheet.locator('.cs-tree-sub .cs-tree-row:not(.disabled)').first().click()
    await page.locator('#cs-picker-close').click()
    await expect(sheet).toBeHidden()
    await expect(group.locator('.cs-add-screens')).toBeFocused()
    await expect(group.locator('.cs-group-item')).toHaveCount(before + 1)
    // remove it through the item menu; focus stays in the group
    await group.locator('.cs-group-item .cs-more > summary').last().click()
    await page.locator('[data-cs-remove]:visible').click()
    await expect(group.locator('.cs-group-item')).toHaveCount(before)
    await expect(group.locator('.cs-more > summary').first()).toBeFocused()
  })
})

test.describe('phone sidebar customize keyboard', () => {
  test.beforeEach(({}, info) => test.skip(!PHONE_PROJECTS.includes(info.project.name), 'phone layout only'))

  test('the screens sheet works from the keyboard and Escape closes only the sheet', async ({page}) => {
    await boot(page, BASE)
    await settle(page)
    await page.locator('.side-customize-menu').first().dispatchEvent('click')
    const dialog = page.locator('#cscrim.open .dlg')
    const group = dialog.locator('.cs-group').first()
    const opener = group.locator('.cs-add-screens')
    await opener.focus()
    await page.keyboard.press('Enter')
    const sheet = dialog.locator('.cs-col-tree')
    await expect(sheet).toBeVisible()
    await expect(page.locator('#cs-picker-close')).toBeFocused()
    await sheet.locator('.cs-expand').first().click()
    const row = sheet.locator('.cs-tree-sub .cs-tree-row:not(.disabled)').first()
    await expect(row).toHaveAttribute('role', 'button')
    const before = await group.locator('.cs-group-item').count()
    await row.focus()
    await page.keyboard.press('Space')
    await expect(group.locator('.cs-group-item')).toHaveCount(before + 1)
    // a row whose screens are all in a group is disabled and says why
    const used = sheet.locator('.cs-tree-row.disabled').first()
    await expect(used).toHaveAttribute('aria-disabled', 'true')
    await expect(used).toHaveAttribute('title', /\S/)
    await page.keyboard.press('Escape')
    await expect(sheet).toBeHidden()
    await expect(dialog).toBeVisible()
    await expect(opener).toBeFocused()
  })
})

test.describe('phone geography flow focused', () => {
  test.beforeEach(({}, info) => test.skip(!PHONE_PROJECTS.includes(info.project.name), 'phone layout only'))

  test('focusing a node keeps the toolbar inside the screen with Clear focus reachable', async ({page}) => {
    await boot(page, BASE)
    await openSurface(page, 'geo-record')
    await settle(page)
    await visible(page, '[data-geo-tree-collapse]').click()
    await visible(page, '#geo-hierarchy-panel [data-geo-view="flow"]').click()
    await page.locator('#geo-flow-pane [data-geo-flow-node-action="focus"]').first().dispatchEvent('click')
    const clear = visible(page, '#geo-flow-clear-focus')
    await expect(clear).toBeVisible()
    const tools = visible(page, '.geo-flow-tools')
    const viewport = page.viewportSize().width
    expect(await tools.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
    for (const selector of ['#geo-flow-clear-focus', '[data-geo-flow-fullscreen]', '.geo-flow-more > summary']) {
      const b = await visible(page, selector).boundingBox()
      expect(b.x, selector).toBeGreaterThanOrEqual(0)
      expect(b.x + b.width, selector).toBeLessThanOrEqual(viewport + 1)
    }
  })
})
