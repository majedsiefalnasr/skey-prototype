// Drawer motion (#210), watched through the animations the browser runs. The
// assistant drawer wraps its panel in the scrim; Invoice Activity's scrim is a
// sibling before the panel, and both must slide the same way.

import {test, expect} from '@playwright/test'
import {PATH_BY_VIEW} from '../concepts/app/core/routes.js'
import {boot, openSurface, settle} from './support/browser.mjs'

/** Opens the app on a device reporting `device`, with `motion` saved, and animations slowed so they can be read. */
async function start(page, device, motion, path = PATH_BY_VIEW['customers-list']) {
  await page.emulateMedia({reducedMotion: device})
  await page.addInitScript(value => localStorage.setItem('skey-motion', value), motion)
  await page.goto(path)
  if (await page.locator('#kit-hide').isVisible()) await page.locator('#kit-hide').click()
  if (test.info().project.use.rtl) {
    await page.locator('#rtl').evaluate(control => {
      control.checked = true
      control.dispatchEvent(new Event('change', {bubbles: true}))
    })
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
  }
  await expect(page.locator('html')).toHaveAttribute('data-motion', motion)
  const session = await page.context().newCDPSession(page)
  await session.send('Animation.enable')
  await session.send('Animation.setPlaybackRate', {playbackRate: 0.01})
}

/** What is running on an element, as `{property: [from, to, ms]}`. */
const running = locator =>
  locator.evaluate(element => {
    const found = {}
    for (const animation of element.getAnimations()) {
      const frames = animation.effect.getKeyframes()
      for (const name of ['opacity', 'scale', 'transform'])
        if (frames[0]?.[name] !== undefined)
          found[name] = [String(frames[0][name]), String(frames.at(-1)[name]), animation.effect.getTiming().duration]
    }
    return found
  })

const finishAnimations = locator => locator.evaluate(element => element.getAnimations().forEach(animation => animation.finish()))

const onScreen = locator => locator.evaluate(element => element.getClientRects().length > 0)

// Named in the page language, and icon only on a phone, so found by its place in the top bar.
const assistantButton = page => page.locator('.gtop .ai-btn')
const assistantScrim = page => page.locator('#aiscrim')
const assistantDrawer = page => page.locator('#aiscrim .ai-drawer')

const invoiceScrim = page => page.locator('#drscrim')
const invoiceDrawer = page => page.locator('#drawer')

const OPEN = {device: 'reduce', motion: 'full'}
const REDUCED = {device: 'no-preference', motion: 'reduced'}

/** The side away from the drawer, where the scrim shows. */
const awayFromDrawer = async page =>
  test.info().project.use.rtl ? {x: (await page.evaluate(() => innerWidth)) - 5, y: 5} : {x: 5, y: 5}

test.beforeEach(({}, info) => {
  test.skip(!['desktop', 'mobile-rtl'].includes(info.project.name), 'Measured at one desktop width and in RTL')
})

test('Full: the assistant drawer slides in from the inline end and leaves', async ({page}) => {
  await start(page, OPEN.device, OPEN.motion)
  await assistantButton(page).click()

  const slide = test.info().project.use.rtl ? 'translateX(-100%)' : 'translateX(100%)'
  expect(await running(assistantScrim(page))).toEqual({opacity: ['0', '1', 250]})
  expect(await running(assistantDrawer(page))).toEqual({transform: [slide, 'none', 250]})

  await assistantScrim(page).click({position: await awayFromDrawer(page)})

  expect(await running(assistantScrim(page))).toEqual({opacity: ['1', '0', 200]})
  expect(await running(assistantDrawer(page))).toEqual({transform: ['none', slide, 200]})
  // The closing drawer is only a picture: still seen, takes no input, and focus is back already.
  expect(await onScreen(assistantDrawer(page))).toBe(true)
  await expect(assistantScrim(page)).toHaveJSProperty('inert', true)
  await expect(assistantButton(page)).toBeFocused()
})

test('Reduced: the drawer fades without the slide', async ({page}) => {
  await start(page, REDUCED.device, REDUCED.motion)
  await assistantButton(page).click()

  expect(await running(assistantScrim(page))).toEqual({opacity: ['0', '1', 100]})
  expect(await running(assistantDrawer(page))).toEqual({})

  await assistantScrim(page).click({position: await awayFromDrawer(page)})

  expect(await running(assistantScrim(page))).toEqual({opacity: ['1', '0', 100]})
  expect(await running(assistantDrawer(page))).toEqual({})
})

test('a keyboard open and close are instant', async ({page}) => {
  await start(page, OPEN.device, OPEN.motion)
  await assistantButton(page).focus()
  await page.keyboard.press('Enter')

  expect(await running(assistantScrim(page))).toEqual({})
  expect(await running(assistantDrawer(page))).toEqual({})
  await expect(assistantDrawer(page)).toBeVisible()

  await page.keyboard.press('Escape')

  expect(await onScreen(assistantDrawer(page))).toBe(false)
  expect(await running(assistantScrim(page))).toEqual({})
})

test('a close during its own entry, and a reopen during its exit, settle open and usable', async ({page}) => {
  await start(page, OPEN.device, OPEN.motion)
  await assistantButton(page).click()
  await assistantScrim(page).click({position: await awayFromDrawer(page)})
  await finishAnimations(assistantScrim(page))

  expect(await onScreen(assistantDrawer(page))).toBe(false)
  await expect(assistantScrim(page)).not.toHaveJSProperty('inert', true)

  await assistantButton(page).click()
  await assistantScrim(page).click({position: await awayFromDrawer(page)})
  await assistantButton(page).click({force: true})
  await finishAnimations(assistantScrim(page))
  await finishAnimations(assistantDrawer(page))

  await expect(assistantDrawer(page)).toBeVisible()
  await expect(assistantScrim(page)).not.toHaveJSProperty('inert', true)
})

test('Escape closes the drawer and returns focus', async ({page}) => {
  await start(page, OPEN.device, OPEN.motion)
  await assistantButton(page).click()
  await page.keyboard.press('Escape')

  // Escape is a keyboard close, so it has no picture: the drawer is gone at once.
  expect(await running(assistantScrim(page))).toEqual({})
  expect(await onScreen(assistantDrawer(page))).toBe(false)
  await expect(assistantButton(page)).toBeFocused()
})

test('the page keeps its scroll lock while a drawer opens and closes', async ({page}) => {
  await start(page, OPEN.device, OPEN.motion)
  const overflow = () => page.locator('body').evaluate(body => getComputedStyle(body).overflow)
  const before = await overflow()
  await assistantButton(page).click()
  expect(await overflow()).toBe(before)
  await page.keyboard.press('Escape')
  expect(await overflow()).toBe(before)
})

test('Invoice Activity slides its panel beside a sibling scrim', async ({page}) => {
  test.skip(test.info().project.name === 'mobile-rtl', 'The Activity trigger is not shown on a phone; checked on desktop')
  await start(page, OPEN.device, OPEN.motion, PATH_BY_VIEW.list)
  await page.locator('.skeleton-overlay').waitFor({state: 'hidden'})
  await page.locator('[data-list-open-record]').first().click()
  const trigger = page.locator('[data-act="User Log"]')
  await expect(trigger).toBeVisible()
  await trigger.click()

  const slide = test.info().project.use.rtl ? 'translateX(-100%)' : 'translateX(100%)'
  expect(await running(invoiceScrim(page))).toEqual({opacity: ['0', '1', 250]})
  expect(await running(invoiceDrawer(page))).toEqual({transform: [slide, 'none', 250]})

  await page.keyboard.press('Escape')
  expect(await running(invoiceScrim(page))).toEqual({})
  expect(await onScreen(invoiceDrawer(page))).toBe(false)

  await trigger.click()
  await finishAnimations(invoiceScrim(page))
  await finishAnimations(invoiceDrawer(page))
  await invoiceScrim(page).click({position: await awayFromDrawer(page)})

  expect(await running(invoiceScrim(page))).toEqual({opacity: ['1', '0', 200]})
  expect(await running(invoiceDrawer(page))).toEqual({transform: ['none', slide, 200]})
  await expect(invoiceScrim(page)).toHaveJSProperty('inert', true)
})

async function openCustomerUnit(page) {
  await boot(page, process.env.PARITY_URL ?? 'http://127.0.0.1:4173')
  await openSurface(page, 'customer-record')
  await settle(page)
  await page.evaluate(() => { document.documentElement.dataset.motion = 'full' })
  await page.locator('#customer-mode').selectOption('edit', {force: true})
  await page.locator('[data-customer-lookup="operationUnit"]').first().click()
  // Slowed, so a busy machine cannot finish the slide before it is read.
  const session = await page.context().newCDPSession(page)
  await session.send('Animation.enable')
  await session.send('Animation.setPlaybackRate', {playbackRate: 0.01})
  await page.locator('[data-customer-lookup-action="add"]').click()
  const scrim = page.locator('#customer-unit-drawer-scrim')
  const drawer = scrim.locator('.customer-unit-drawer').first()
  await expect(drawer).toBeVisible()
  return {scrim, drawer}
}

test('Customer unit drawer slides from its physical right edge and closes by outside click', async ({page}) => {
  test.skip(test.info().project.name !== 'desktop', 'The customer record trigger is checked on desktop')
  const {scrim, drawer} = await openCustomerUnit(page)
  expect(await running(scrim)).toEqual({opacity: ['0', '1', 250]})
  expect(await running(drawer)).toEqual({transform: ['translateX(100%)', 'none', 250]})
  await scrim.click({position: {x: 5, y: 5}})
  expect(await running(scrim)).toEqual({opacity: ['1', '0', 200]})
  expect(await running(drawer)).toEqual({transform: ['none', 'translateX(100%)', 200]})
})

test('Customer parent unit drawer stacks above its unit drawer and closes alone', async ({page}) => {
  test.skip(test.info().project.name !== 'desktop', 'The customer record trigger is checked on desktop')
  const {drawer} = await openCustomerUnit(page)
  await finishAnimations(page.locator('#customer-unit-drawer-scrim'))
  await finishAnimations(drawer)
  await drawer.locator('#customer-unit-parent-trigger').click()
  await page.locator('#customer-unit-lookup-menu [data-customer-lookup-action="add"]').click()
  const parentScrim = page.locator('#customer-parent-unit-drawer-scrim')
  const parent = parentScrim.locator('.customer-nested-unit-drawer')
  await expect(parent).toBeVisible()
  expect(await running(parentScrim)).toEqual({opacity: ['0', '1', 250]})
  expect(await running(parent)).toEqual({transform: ['translateX(100%)', 'none', 250]})
  await finishAnimations(parentScrim)
  await finishAnimations(parent)
  await parentScrim.click({position: {x: 5, y: 5}})
  await finishAnimations(parentScrim)
  await finishAnimations(parent)
  await expect(parent).toBeHidden()
  await expect(drawer).toBeVisible()
})

test('Collaboration panel uses the shared drawer motion and returns focus', async ({page}) => {
  test.skip(test.info().project.name !== 'desktop', 'Collaboration drawer is checked on desktop')
  await start(page, OPEN.device, OPEN.motion, '/help-screens/notes')
  const card = page.locator('[data-card-open]', {hasText: 'Month-end checklist'})
  await expect(card).toBeVisible()
  await card.focus()
  await card.click()
  const scrim = page.locator('#collab-panel-scrim')
  const panel = page.locator('#collab-panel')
  expect(await running(scrim)).toEqual({opacity: ['0', '1', 250]})
  expect(await running(panel)).toEqual({transform: ['translateX(100%)', 'none', 250]})
  await page.keyboard.press('Escape')
  expect(await running(scrim)).toEqual({})
  await expect(panel).toBeHidden()
  expect(await page.locator('.notes-view').evaluate(el => el.contains(document.activeElement))).toBe(true)
})
