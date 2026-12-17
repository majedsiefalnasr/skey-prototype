import {test, expect} from '@playwright/test'
import {blockJsDelivr, settle} from './support/browser.mjs'

async function go(page, info, path) {
  await blockJsDelivr(page)
  await page.goto(`/help-screens/${path}`)
  await page.locator('#simulate-loading').evaluate(el => {el.checked = false; el.dispatchEvent(new Event('change', {bubbles: true}))})
  await page.locator('#rtl').evaluate((el, rtl) => {el.checked = rtl; el.dispatchEvent(new Event('change', {bubbles: true}))}, Boolean(info.project.use.rtl))
  await settle(page)
  if (await page.locator('#kit-hide').isVisible()) await page.locator('#kit-hide').click()
}

async function fits(page, group, controls) {
  const boxes = await Promise.all(controls.map(async control => {
    await expect(control).toBeVisible()
    return control.boundingBox()
  }))
  const viewport = page.viewportSize().width
  for (const box of boxes) {
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(viewport + 1)
  }
  expect(Math.max(...boxes.map(b => b.y)) - Math.min(...boxes.map(b => b.y))).toBeLessThan(12)
  expect(await group.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
}

test.beforeEach(({}, info) => test.skip(!['mobile-touch', 'mobile-rtl'].includes(info.project.name), 'phone only'))

test('People selection retains Modify as the primary action', async ({page}, info) => {
  await go(page, info, 'people-data')
  const root = page.locator('.people-view')
  await root.locator('[data-list-row-select]').first().check()
  const bar = root.locator('.data-selection-toolbar')
  await fits(page, bar, [bar.locator('[data-list-action="modify"]'), bar.locator('.data-selection-more summary'), bar.locator('[data-list-clear-selection]')])
  await expect(bar.locator('[data-list-action="display"]')).toBeHidden()
})

for (const appearance of ['light', 'dark', 'high-contrast-dark']) test.describe(appearance, () => {
  test.use({colorScheme: appearance === 'light' ? 'light' : 'dark', contrast: appearance.startsWith('high-contrast') ? 'more' : 'no-preference'})

  test('mail bulk actions fit and Move to reaches a folder', async ({page}, info) => {
    await go(page, info, 'email')
    await expect(page.locator('html')).toHaveAttribute('data-theme', appearance)
    const rtl = Boolean(info.project.use.rtl)
    const checks = page.locator('[data-mail-check]')
    const selected = await checks.evaluateAll(els => els.slice(0, 2).map(el => el.getAttribute('aria-label')))
    await checks.nth(0).check()
    await checks.nth(1).check()
    const bar = page.locator('[data-mail-toolbar] [role="toolbar"]')
    const more = bar.locator('.data-menu > summary').first()
    await fits(page, bar, [bar.locator('[data-bulk="read"]'), more, bar.locator('[data-bulk="clear"]')])
    await expect(bar.locator('[data-bulk="read"]')).toContainText(rtl ? 'تحديد كمقروء' : 'Mark read')
    await more.focus()
    await page.keyboard.press('Enter')
    await expect(bar.locator('[data-bulk="archive"]:visible')).toBeVisible()
    await expect(bar.locator('[data-bulk="trash"]:visible')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(more).toBeFocused()
    await more.click()
    await bar.locator('[data-bulk="move"]:visible').click()
    await bar.locator('[data-bulk-move-to="archive"]:visible').click()
    await expect(bar).toBeHidden()
    for (const name of selected) await expect(page.getByRole('checkbox', {name, exact: true})).toHaveCount(0)
    await page.locator('[data-folder-select]').selectOption('archive')
    for (const name of selected) await expect(page.getByRole('checkbox', {name, exact: true})).toBeVisible()
  })

  test('meeting keeps Mark done and then Schedule follow-up with accessible event actions', async ({page}, info) => {
    await go(page, info, 'activities')
    await expect(page.locator('html')).toHaveAttribute('data-theme', appearance)
    const rtl = Boolean(info.project.use.rtl)
    await page.locator('[data-card-open="act-1"]').click()
    const panel = page.locator('#collab-panel')
    await panel.locator('[data-panel-edit]').click()
    await page.locator('#activity-kind').selectOption('meeting')
    await page.locator('#activity-schedule-clear').click()
    await panel.locator('[data-panel-save]').click()
    await page.locator('[data-card-open="act-1"]').click()
    const bar = panel.locator('[data-activity-actions]')
    const more = bar.locator('.data-menu > summary')
    await fits(page, bar, [bar.locator('[data-action="done"]'), more])
    await more.click()
    const create = bar.locator('[data-action="create-event"]:visible')
    await expect(create).toBeDisabled()
    await expect(create).toContainText(rtl ? 'إنشاء حدث' : 'Create event')
    await expect(create).toHaveAccessibleDescription(rtl ? 'حدد موعدًا واحفظ لإنشاء حدث من هذا الاجتماع.' : 'Schedule a time and save to create an event from this meeting.')
    await expect(panel.locator('#activity-event-hint')).toBeVisible()
    await expect(bar.locator('[data-action="link-event"]:visible')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(more).toBeFocused()
    await bar.locator('[data-action="done"]').click()
    await fits(page, bar, [bar.locator('[data-action="follow-up"]'), more])
    await more.click()
    await expect(create).toBeDisabled()
    await bar.locator('[data-action="link-event"]:visible').click()
    await expect(page.locator('#collab-picker')).toBeVisible()
  })

  test('completed email keeps Schedule follow-up and can compose from More actions', async ({page}, info) => {
    await go(page, info, 'activities')
    await page.locator('[data-card-open="act-4"]').click()
    const bar = page.locator('#collab-panel [data-activity-actions]')
    await bar.locator('[data-action="done"]').click()
    const more = bar.locator('.data-menu > summary')
    await fits(page, bar, [bar.locator('[data-action="follow-up"]'), more])
    await more.click()
    await bar.locator('[data-action="compose"]').click()
    await expect(page.locator('.email-view #email-compose-subject')).toBeVisible()
  })
})
