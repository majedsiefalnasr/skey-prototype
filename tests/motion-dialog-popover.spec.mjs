import {test, expect} from '@playwright/test'
import {preparePos, pointCard, POS_PATH} from './support/pos.mjs'

// Dialog and popover motion (#164), watched through the animations the browser runs.

/** Opens the app on a device reporting `device`, with `motion` saved, and animations slowed so they can be read. */
async function start(page, device, motion, path = '/') {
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

/** Finishes the running animations on an element. `start()` slows animations to 1%, and a click waits for its target to stop moving, so without this a click on a menu item still sliding in waits about 15s. */
const finishAnimations = locator => locator.evaluate(element => element.getAnimations().forEach(animation => animation.finish()))

const onScreen = locator => locator.evaluate(element => element.getClientRects().length > 0)

const help = page => page.locator('button[aria-label="Help"]')
const helpMenu = page => help(page).locator('+ .mlist')
const shortcutsItem = page => helpMenu(page).locator('[data-act="Help"]')
const scrim = page => page.locator('#kscrim')
const sheet = page => page.locator('#kscrim .kbdsheet')

// Full on a device that asks for less motion, Reduced on one that does not: the saved choice decides.
const MODES = [
  {device: 'reduce', motion: 'full'},
  {device: 'no-preference', motion: 'reduced'},
]

for (const {device, motion} of MODES) {
  const full = motion === 'full'

  test(`${motion} motion on a ${device} device: a dialog opened and closed by pointer`, async ({page}) => {
    test.skip(Boolean(test.info().project.use.hasTouch), 'Help is hidden on the phone layout')
    await start(page, device, motion)
    await help(page).click()
    await finishAnimations(helpMenu(page))
    await shortcutsItem(page).click()

    expect(await running(scrim(page))).toEqual({opacity: ['0', '1', full ? 250 : 100]})
    expect(await running(sheet(page))).toEqual(full ? {scale: ['0.95', '1', 250]} : {})

    await scrim(page).click({position: {x: 5, y: 5}})

    expect(await running(scrim(page))).toEqual({opacity: ['1', '0', full ? 200 : 100]})
    expect(await running(sheet(page))).toEqual(full ? {scale: ['1', '0.95', 200]} : {})
    // The closing dialog is only a picture: still seen, takes no input, and focus is back already.
    expect(await onScreen(sheet(page))).toBe(true)
    await expect(scrim(page)).toHaveJSProperty('inert', true)
    await expect(help(page)).toBeFocused()
  })

  test(`${motion} motion on a ${device} device: a popover opened and closed by pointer`, async ({page}) => {
    test.skip(Boolean(test.info().project.use.hasTouch), 'Help is hidden on the phone layout')
    await start(page, device, motion)
    await help(page).click()

    const moved = full ? {transform: ['translateY(-8px)', 'none', 150]} : {}
    expect(await running(helpMenu(page))).toEqual({opacity: ['0', '1', full ? 150 : 100], ...moved})
    await finishAnimations(helpMenu(page))

    await help(page).click()

    const left = full ? {transform: ['none', 'translateY(-8px)', 100]} : {}
    expect(await running(helpMenu(page))).toEqual({opacity: ['1', '0', 100], ...left})
    await expect(helpMenu(page)).toHaveCSS('pointer-events', 'none')
    const focusable = await shortcutsItem(page).evaluate(item => {
      item.focus()
      return document.activeElement === item
    })
    expect(focusable).toBe(false)
  })

  test(`${motion} motion on a ${device} device: keyboard open and close are instant`, async ({page}) => {
    test.skip(Boolean(test.info().project.use.hasTouch), 'Help is hidden on the phone layout')
    await start(page, device, motion)

    await help(page).focus()
    await page.keyboard.press('Enter')
    expect(await running(helpMenu(page))).toEqual({})
    await page.keyboard.press('Escape')
    expect(await onScreen(helpMenu(page))).toBe(false)

    await page.keyboard.press('Enter')
    await shortcutsItem(page).focus()
    await page.keyboard.press('Enter')
    expect(await running(scrim(page))).toEqual({})
    expect(await running(sheet(page))).toEqual({})
    await expect(sheet(page).locator('.k-close')).toBeFocused()
    await page.keyboard.press('Escape')
    expect(await onScreen(sheet(page))).toBe(false)
    await expect(help(page)).toBeFocused()

    await help(page).click()
    await finishAnimations(helpMenu(page))
    await shortcutsItem(page).click()
    expect(await running(scrim(page))).toHaveProperty('opacity')
    await page.keyboard.press('Escape')
    expect(await onScreen(sheet(page))).toBe(false)
    await help(page).press('Enter')
    await shortcutsItem(page).press('Enter')
    expect(await running(scrim(page))).toEqual({})
    expect(await running(sheet(page))).toEqual({})
  })
}

// Two dialogs that hold focus themselves instead of joining the shared stack.
const HELD = {
  'related item preview': async (page, device, motion) => {
    await start(page, device, motion, '/help-screens/notes')
    await page.locator('[data-card-open="note-1"]').click()
    const opener = page.locator('#collab-panel [data-related-row][data-type="person"] [data-related-open]').first()
    const scrim = page.locator('#collab-preview')
    return {opener, scrim, box: scrim.locator('[data-preview-box]'), close: scrim.locator('[data-preview-done]'),
      focus: scrim.locator('[data-preview-box]'), body: scrim.locator('[data-preview-body]')}
  },
  'mail search filters': async (page, device, motion) => {
    await start(page, device, motion, '/help-screens/email')
    const scrim = page.locator('[data-mail-filter-dialog]')
    return {opener: page.locator('[data-mail-filters]'), scrim, box: scrim.locator('form'),
      close: scrim.locator('[data-mail-filter-cancel]').first(), focus: scrim.locator('form input').first(),
      body: scrim.locator('.dbody')}
  },
}

for (const [name, setup] of Object.entries(HELD)) {
  for (const {device, motion} of MODES) {
    const full = motion === 'full'

    test(`${motion}: the ${name} animates for pointer`, async ({page}) => {
      const activate = test.info().project.use.hasTouch ? 'tap' : 'click'
      const {opener, scrim, box, close, focus, body} = await setup(page, device, motion)
      await opener[activate]()
      await expect(focus).toBeFocused()
      expect(await running(scrim)).toEqual({opacity: ['0', '1', full ? 250 : 100]})
      expect(await running(box)).toEqual(full ? {scale: ['0.95', '1', 250]} : {})
      await box.evaluate(element => element.getAnimations().forEach(animation => animation.finish()))
      await scrim.evaluate(element => element.getAnimations().forEach(animation => animation.finish()))

      await close[activate]()

      expect(await running(scrim)).toEqual({opacity: ['1', '0', full ? 200 : 100]})
      expect(await running(box)).toEqual(full ? {scale: ['1', '0.95', 200]} : {})
      // The closing dialog is only a picture: still seen with its content, takes no input, focus is back.
      expect(await onScreen(box)).toBe(true)
      await expect(body).not.toBeEmpty()
      await expect(scrim).toHaveJSProperty('inert', true)
      await expect(opener).toBeFocused()
      await scrim.evaluate(element => element.getAnimations().forEach(animation => animation.finish()))
      await expect(scrim).toBeHidden()
    })

    test(`${motion}: the ${name} opens and closes by keyboard without motion`, async ({page}) => {
      const {opener, scrim, box, focus} = await setup(page, device, motion)
      await opener.press('Enter')
      await expect(focus).toBeFocused()
      expect(await running(scrim)).toEqual({})
      expect(await running(box)).toEqual({})
      await page.keyboard.press('Escape')
      expect(await onScreen(box)).toBe(false)
      expect(await running(scrim)).toEqual({})
      await expect(opener).toBeFocused()
    })

    test(`${motion}: the ${name} reopened during its exit stays open`, async ({page}) => {
      const activate = test.info().project.use.hasTouch ? 'tap' : 'click'
      const {opener, scrim, box, close, focus, body} = await setup(page, device, motion)
      await opener[activate]()
      await box.evaluate(element => element.getAnimations().forEach(animation => animation.finish()))
      await scrim.evaluate(element => element.getAnimations().forEach(animation => animation.finish()))
      await close[activate]()
      // Still inside the exit: the picture is running, so the reopen lands mid-exit.
      expect(await running(scrim)).toHaveProperty('opacity')
      await opener[activate]()
      await expect(focus).toBeFocused()
      await expect(scrim).toHaveJSProperty('inert', false)
      await scrim.evaluate(element => element.getAnimations().forEach(animation => animation.finish()))
      await expect(box).toBeVisible()
      await expect(body).not.toBeEmpty()
      await page.keyboard.press('Escape')
      await expect(scrim).toBeHidden()
    })
  }
}

// Menus the panels toggle themselves. `from` is the side they slide in from.
const PANEL_MENUS = {
  'record More actions menu': {from: '-8px', setup: async page => {
    await page.locator('[data-row-open="per-1"]').click()
    const record = page.locator('.people-record-view')
    return {trigger: record.locator('[data-panel-menu]'), menu: record.locator('[data-panel-menu-list]')}
  }, path: '/help-screens/people-data'},
  'panel More actions menu': {from: '-8px', setup: async page => {
    await page.locator('[data-card-open="note-1"]').click()
    const panel = page.locator('#collab-panel')
    return {trigger: panel.locator('[data-panel-menu]'), menu: panel.locator('[data-panel-menu-list]')}
  }, path: '/help-screens/notes'},
  'Create related menu': {from: '8px', setup: async page => {
    await page.locator('[data-card-open="note-1"]').click()
    const panel = page.locator('#collab-panel')
    await panel.locator('[data-panel-edit]').click()
    const trigger = panel.locator('[data-related-create]')
    return {trigger, menu: trigger.locator('+ [role="menu"]')}
  }, path: '/help-screens/notes'},
}

for (const [name, {from, path, setup}] of Object.entries(PANEL_MENUS)) {
  for (const {device, motion} of MODES) {
    const full = motion === 'full'

    test(`${motion}: the ${name} animates for pointer`, async ({page}) => {
      const activate = test.info().project.use.hasTouch ? 'tap' : 'click'
      await start(page, device, motion, path)
      const {trigger, menu} = await setup(page)
      await trigger[activate]()
      await expect(menu.locator('[role="menuitem"]').first()).toBeFocused()

      const moved = full ? {transform: [`translateY(${from})`, 'none', 150]} : {}
      expect(await running(menu)).toEqual({opacity: ['0', '1', full ? 150 : 100], ...moved})
      await menu.evaluate(element => element.getAnimations().forEach(animation => animation.finish()))

      await trigger[activate]()

      const left = full ? {transform: ['none', `translateY(${from})`, 100]} : {}
      expect(await running(menu)).toEqual({opacity: ['1', '0', 100], ...left})
      await expect(menu).toHaveCSS('pointer-events', 'none')
      await menu.evaluate(element => element.getAnimations().forEach(animation => animation.finish()))
      await expect(menu).toBeHidden()
    })

    test(`${motion}: the ${name} opens and closes by keyboard without motion`, async ({page}) => {
      await start(page, device, motion, path)
      const {trigger, menu} = await setup(page)
      await trigger.press('Enter')
      await expect(menu.locator('[role="menuitem"]').first()).toBeFocused()
      expect(await running(menu)).toEqual({})
      await page.keyboard.press('Escape')
      expect(await onScreen(menu)).toBe(false)
      await expect(trigger).toBeFocused()
    })
  }
}

// The point of sale builds its dialog on open and removes it on close.
test('a dialog the screen removes still leaves, and can be opened again at once', async ({page}) => {
  const activate = test.info().project.use.hasTouch ? 'tap' : 'click'
  await preparePos(page)
  await start(page, 'no-preference', 'full', POS_PATH)
  await page.locator('#pos-end-shift').evaluate(element => element.click())
  await pointCard(page, 'clothing-store')[activate]()
  const host = page.locator('[data-pos-dialog]')

  expect(await running(host.locator('.dlg'))).toEqual({scale: ['0.95', '1', 250]})
  await host.locator('.dlg').evaluate(dialog => dialog.getAnimations().forEach(animation => animation.finish()))
  await host.locator('[data-action="dialog-close"]').first()[activate]()
  const leaving = page.locator('.dlg:visible')
  expect(await running(leaving)).toEqual({scale: ['1', '0.95', 200]})
  expect(await onScreen(leaving)).toBe(true)
  await expect(host.locator('> *')).toHaveCount(0)

  await pointCard(page, 'clothing-store')[activate]()
  await expect(page.locator('.dlg:visible')).toHaveCount(1)
  expect(await running(host.locator('.dlg'))).toEqual({scale: ['0.95', '1', 250]})
})

test('a filter popover redrawn while open does not arrive again', async ({page}) => {
  await start(page, 'no-preference', 'full', '/customers/list')
  const activate = test.info().project.use.hasTouch ? 'tap' : 'click'
  const filter = page.locator('details.data-menu').filter({has: page.locator('[data-list-add-filter]')}).filter({visible: true})
  await filter.locator(':scope > summary')[activate]()
  expect(await running(filter.locator(':scope > .data-menu-popover'))).toEqual({opacity: ['0', '1', 150], transform: ['translateY(-8px)', 'none', 150]})
  await filter.locator(':scope > .data-menu-popover').evaluate(popover => popover.getAnimations().forEach(animation => animation.finish()))
  await page.locator('[data-list-add-filter]:visible').first()[activate]()
  const editor = page.locator('details.data-list-filter-editor[open] > .data-menu-popover')
  await editor.evaluate(popover => popover.getAnimations().forEach(animation => animation.finish()))

  // Choosing an operator or an option redraws the list and reopens the editor.
  await editor.locator('[data-list-filter-operator], [data-list-filter-select-option]').last()[activate]()
  await expect(editor).toBeVisible()
  expect(await running(editor)).toEqual({})
})

for (const {device, motion} of MODES) {
  test(`${motion}: a row action popover leaves by pointer but not by keyboard`, async ({page}) => {
    test.skip(test.info().project.name !== 'desktop', 'Desktop row actions')
    await start(page, device, motion, '/customers/list')
    const trigger = page.locator('details.data-row-menu > summary').first()
    await trigger.click()
    const menu = page.locator('body > .data-menu-popover').filter({has: page.locator('[data-list-row-action]')})
    await expect(menu).toBeVisible()
    await menu.evaluate(element => element.getAnimations().forEach(animation => animation.finish()))
    const exiting = await menu.elementHandle()
    await trigger.click()
    await expect(trigger.locator('..')).not.toHaveAttribute('open')
    await expect.poll(() => exiting.evaluate(element => element.getAnimations().some(animation => animation.effect?.getTiming().duration === 100))).toBe(true)
    await expect(menu).toHaveCSS('pointer-events', 'none')

    await trigger.press('Enter')
    await expect(menu).toBeVisible()
    expect(await running(menu)).toEqual({})
    await trigger.press('Escape')
    await expect(menu).toBeHidden()
  })

  for (const kind of ['confirm', 'picker']) {
    const setup = async (page, device, motion) => {
      await start(page, device, motion, '/help-screens/notes')
      await page.locator('[data-card-open]', {hasText: 'Payment terms for Al Noor'}).click()
      const panel = page.locator('#collab-panel')
      const isPicker = kind === 'picker'
      const opener = panel.getByRole('button', {name: isPicker ? 'Edit' : 'More actions'})
      const trigger = isPicker ? panel.locator('[data-related-link]') : page.getByRole('menuitem', {name: 'Delete'})
      const scrim = page.locator(`#collab-${kind}`)
      const box = scrim.locator(isPicker ? '[data-picker-box]' : '[data-confirm-box]')
      const close = scrim.locator(isPicker ? '[data-picker-done]' : '[data-confirm-cancel]')
      const focus = isPicker ? scrim.getByRole('searchbox') : scrim.locator('[data-confirm-ok]')
      await finishAnimations(panel)
      return {opener, trigger, scrim, box, close, focus}
    }

    test(`${motion}: the collaboration ${kind} animates for pointer only`, async ({page}) => {
      test.skip(test.info().project.name !== 'desktop', 'Desktop collaboration flow')
      const {opener, trigger, scrim, box, close, focus} = await setup(page, device, motion)
      await opener.click()
      await finishAnimations(page.locator('#collab-panel'))
      await trigger.click()
      await expect(focus).toBeFocused()
      expect(await running(scrim)).toEqual({opacity: ['0', '1', motion === 'full' ? 250 : 100]})
      expect(await running(box)).toEqual(motion === 'full' ? {scale: ['0.95', '1', 250]} : {})
      await finishAnimations(scrim)
      await finishAnimations(box)
      await close.click()
      expect(await running(scrim)).toEqual({opacity: ['1', '0', motion === 'full' ? 200 : 100]})
    })

    test(`${motion}: the collaboration ${kind} opens and closes by keyboard without motion`, async ({page}) => {
      test.skip(test.info().project.name !== 'desktop', 'Desktop collaboration flow')
      const {opener, trigger, scrim, focus} = await setup(page, device, motion)
      await opener.press('Enter')
      await trigger.press('Enter')
      await expect(focus).toBeFocused()
      expect(await running(scrim)).toEqual({})
      await page.keyboard.press('Escape')
      await expect(scrim).toBeHidden()
      expect(await running(scrim)).toEqual({})
    })

    for (const via of ['pointer', 'keyboard']) {
      test(`${motion}: the collaboration ${kind} reopened by ${via} during its exit stays open and acts once`, async ({page}) => {
        test.skip(test.info().project.name !== 'desktop', 'Desktop collaboration flow')
        const {opener, trigger, scrim, box, close, focus} = await setup(page, device, motion)
        await opener.click()
        await trigger.click()
        await expect(focus).toBeFocused()
        await box.evaluate(element => element.getAnimations().forEach(animation => animation.finish()))
        await scrim.evaluate(element => element.getAnimations().forEach(animation => animation.finish()))
        await close.click()
        // Still inside the exit: the picture is running, so the reopen lands mid-exit.
        expect(await scrim.evaluate(element => element.getAnimations().length)).toBeGreaterThan(0)
        if (via === 'pointer') {
          if (kind === 'confirm') await opener.click()
          await trigger.click()
        } else {
          if (kind === 'confirm') await opener.press('Enter')
          await trigger.press('Enter')
        }
        await expect(scrim).toBeVisible()
        await expect(focus).toBeFocused()
        await expect(box).toBeVisible()
        if (kind === 'confirm') {
          await box.evaluate(element => element.getAnimations().forEach(animation => animation.finish()))
          await scrim.locator('[data-confirm-ok]').click()
        } else {
          await page.keyboard.press('Escape')
        }
        // Slowed playback would keep the exit running; finish it, then the dialog must be gone.
        await scrim.evaluate(element => element.getAnimations().forEach(animation => animation.finish()))
        await expect(scrim).toBeHidden()
      })
    }
  }
}
