import {test, expect} from '@playwright/test'
import {preparePos, openTableOrder} from './support/pos.mjs'
import {steadyFrameTimes} from './support/motion.mjs'

// Primary button press, Toasts and the launchpad in Full and Reduced motion (#170).

const PRESSED = '--ds-background-brand-bold-pressed'
const OK_CUE = '[:where(html[data-motion-level=expressive])_&]:animate-[toast-check-bounce_720ms_ease-out_both]'
const INFO_CUE = '[:where(html[data-motion-level=expressive])_&]:animate-[toast-info-highlight_250ms_ease-out_both]'

/**
 * Saves `motion` through the appearance settings on a device that asks for the
 * opposite, so the choice has to win, then opens `path`.
 */
async function open(page, motion, path) {
  await page.emulateMedia({reducedMotion: motion === 'full' ? 'reduce' : 'no-preference'})
  if (motion === 'expressive') await steadyFrameTimes(page)
  await page.goto('/system/profile?section=appearance')
  if (await page.locator('#kit-hide').isVisible()) await page.locator('#kit-hide').click()
  await page.locator(`[data-appearance-motion="${motion}"]`).click()
  await expect(page.locator('html')).toHaveAttribute('data-motion', motion === 'expressive' ? 'full' : motion)
  await go(page, path)
}

async function go(page, path) {
  await page.goto(path)
  await expect(page.locator('#app-main, .lp-view, .profile-view').first()).toBeVisible()
  if (await page.locator('#kit-hide').isVisible()) await page.locator('#kit-hide').click()
  if (!test.info().project.use.rtl) return
  await page.locator('#rtl').evaluate(control => {
    control.checked = true
    control.dispatchEvent(new Event('change', {bubbles: true}))
  })
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
}

const colourOf = (locator, token) => locator.evaluate((element, name) => {
  const probe = document.createElement('i')
  probe.style.background = `var(${name})`
  element.parentElement.append(probe)
  const colour = getComputedStyle(probe).backgroundColor
  probe.remove()
  return colour
}, token)

/**
 * Holds a press on `target` with a finger on a touch screen, else the mouse.
 * On Linux headless Chromium no touch input sets :active (tried the tap gesture, raw
 * touch events and mouse-to-touch emulation), so the phone projects press with the mouse there.
 * Resolves once the button is pressed, with the function that lets go.
 */
async function hold(page, target) {
  const box = await target.boundingBox()
  const x = box.x + box.width / 2
  const y = box.y + box.height / 2
  let release
  if (test.info().project.use.hasTouch && process.platform !== 'linux') {
    // A long tap through the gesture recogniser; raw touch events set no :active.
    const touch = await page.context().newCDPSession(page)
    const tap = touch.send('Input.synthesizeTapGesture', {x, y, duration: 2000, gestureSourceType: 'touch'})
    release = () => tap
  } else {
    await page.mouse.move(x, y)
    await page.mouse.down()
    release = () => page.mouse.up()
  }
  await expect.poll(() => target.evaluate(element => element.matches(':active'))).toBe(true)
  return release
}

for (const motion of ['full', 'reduced']) {
  test(`${motion} motion: a primary press only changes colour, over 100ms`, async ({page}) => {
    await open(page, motion, '/system/profile')
    await page.locator('#profile-job-title').fill('Press check')
    const save = page.locator('#profile-profile-save')
    await save.scrollIntoViewIfNeeded()
    const pressed = await colourOf(save, PRESSED)
    await expect(save).not.toHaveCSS('background-color', pressed)

    const release = await hold(page, save)
    await expect(save).toHaveCSS('background-color', pressed)
    await expect(save).toHaveCSS('transition-property', 'background-color')
    await expect(save).toHaveCSS('transition-duration', '0.1s')
    await expect(save).toHaveCSS('transform', 'none')
    await expect(save).toHaveCSS('scale', 'none')
    await release()

    await page.locator('#profile-job-title').fill('Press check by keyboard')
    await page.locator('.toast').evaluateAll(toasts => toasts.forEach(toast => toast.remove()))
    await save.focus()
    await page.keyboard.down('Space')
    await expect(save).toHaveCSS('background-color', pressed)
    await page.keyboard.up('Space')
    await expect(page.locator('.toast h2')).toBeVisible()
  })
}

test('neutral and toned dialog buttons take no brand pressed colour', async ({page}) => {
  await open(page, 'full', '/system/profile')
  await page.evaluate(() => document.body.insertAdjacentHTML('beforeend',
    '<div style="position:fixed;inset:120px auto auto 24px;z-index:99999">' +
      '<button type="button" class="lbtn out" id="neutral">Neutral</button>' +
      '<div class="dlg" data-tone="danger"><button type="button" class="lbtn pri" id="toned">Delete</button></div>' +
    '</div>'))
  for (const id of ['#neutral', '#toned']) {
    const button = page.locator(id)
    const pressed = await colourOf(button, PRESSED)
    const release = await hold(page, button)
    await expect(button).not.toHaveCSS('background-color', pressed)
    await release()
  }
  await expect(page.locator('#neutral')).toHaveCSS('transition-duration', '0s')
})

/** Raises the success toast of a profile save and records what it transitions. */
async function saveProfile(page) {
  await page.evaluate(() => {
    window.__runs = []
    document.addEventListener('transitionrun', event => {
      if (!event.target.classList?.contains('toast')) return
      const {top, left} = event.target.getBoundingClientRect()
      window.__runs.push({property: event.propertyName, top: Math.round(top), left: Math.round(left)})
    }, true)
  })
  await page.locator('#profile-job-title').fill('Toast check')
  await page.locator('#profile-profile-save').click()
  const toast = page.locator('.toast')
  await expect(toast).toHaveCSS('opacity', '1')
  return toast
}

/**
 * Raises a plain info toast (no `avoid`) from the collaboration reset in the prototype
 * controls. Ctrl+S does not answer here: with nothing eligible to save it is silent (#217).
 */
const raiseInfo = page => page.locator('#collab-reset').evaluate(button => button.click())

const runs = page => page.evaluate(() => window.__runs)
const properties = async page => [...new Set((await runs(page)).map(run => run.property))].sort()
const position = locator => locator.evaluate(element => {
  const {top, left} = element.getBoundingClientRect()
  return {top: Math.round(top), left: Math.round(left)}
})

/** Lets go of a downward drag past the dismiss distance. */
async function swipeDown(page, toast) {
  const box = await toast.boundingBox()
  await page.mouse.move(box.x + 40, box.y + 12)
  await page.mouse.down()
  await page.mouse.move(box.x + 40, box.y + 72, {steps: 4})
  await page.mouse.up()
}

test('Expressive motion: a success Toast cues its icon once', async ({page}) => {
  await page.clock.install()
  await open(page, 'expressive', '/system/profile')
  await page.addStyleTag({content: '.toast .ic { animation-play-state: paused !important }'})
  const toast = await saveProfile(page)
  const icon = toast.locator('.ic')
  await expect(icon).toHaveCSS('animation-name', 'toast-check-bounce')
  expect(await icon.getAttribute('class')).toContain('toast-check-bounce')
  await expect(icon).toHaveCSS('animation-duration', '0.72s')
  await expect(toast.locator('h2')).toHaveText(test.info().project.use.rtl ? 'تم حفظ الملف الشخصي' : 'Profile saved')
})

test('Expressive Toast cue stops when the effective motion level changes', async ({page}) => {
  await page.clock.install()
  await open(page, 'expressive', '/system/profile')
  const stopped = await page.evaluate(async () => {
    const {createToast} = await import('/concepts/app/components/toast/toast.js')
    let notify
    let stops = 0
    const motion = {
      fallback: false,
      watchAdvancedMotion: () => () => { stops++ },
      subscribe: listener => { notify = listener; return () => {} },
    }
    const toast = createToast(document.getElementById('toasts'), {motion})
    toast({tone: 'ok', title: 'Lifecycle check', ms: null})
    document.documentElement.dataset.motion = 'full'
    delete document.documentElement.dataset.motionLevel
    notify({mode: 'full'})
    return {className: document.querySelector('.toast .ic').className, stops}
  })
  expect(stopped.className).not.toContain('toast-check-bounce')
  expect(stopped.stops).toBe(1)
})

test('Expressive motion: rapid concurrent Toasts cue all four tones', async ({page}) => {
  await page.clock.install()
  await open(page, 'expressive', '/system/profile')
  const lifecycle = await page.evaluate(async () => {
    const {createToast} = await import('/concepts/app/components/toast/toast.js')
    const host = document.getElementById('toasts')
    let watches = 0
    let stops = 0
    const motion = {
      fallback: false,
      watchAdvancedMotion: () => {
        watches++
        return () => { stops++ }
      },
      subscribe: () => () => {},
    }
    const toast = createToast(host, {motion})
    for (const tone of ['ok', 'info', 'warn', 'bad']) toast({tone, title: `${tone} cue`, ms: 8000})
    return {watches, stops}
  })
  expect(lifecycle.watches).toBe(1)
  for (const [tone, cue, duration] of [['ok', 'toast-check-bounce', '0.72s'], ['info', 'toast-info-highlight', '0.25s'], ['warn', 'toast-warning-pulse', '0.4s'], ['bad', 'toast-error-cue', '0.4s']]) {
    const toast = page.locator(`.toast.${tone}`).filter({hasText: `${tone} cue`})
    await expect(toast.locator('.ic')).toHaveClass(new RegExp(cue))
    await expect(toast.locator('.ic')).toHaveCSS('animation-duration', duration)
    await expect(toast.locator('.ic')).toHaveCSS('animation-iteration-count', '1')
  }
})

test('Expressive motion: concurrent cues share one sampler until the last cue ends', async ({page}) => {
  await page.clock.install()
  await open(page, 'expressive', '/system/profile')
  const result = await page.evaluate(async ({OK_CUE, INFO_CUE}) => {
    const {createToast} = await import('/concepts/app/components/toast/toast.js')
    const host = document.getElementById('toasts')
    let watches = 0
    let stops = 0
    let notify
    const motion = {
      fallback: false,
      watchAdvancedMotion: () => {
        watches++
        return () => { stops++ }
      },
      subscribe: listener => {
        notify = listener
        return () => {}
      },
    }
    const toast = createToast(host, {motion})
    toast({tone: 'ok', title: 'Shared watcher ok', ms: null})
    toast({tone: 'info', title: 'Shared watcher info', ms: null})
    const okIcon = [...host.querySelectorAll('.toast.ok')].at(-1).querySelector('.ic')
    const infoIcon = [...host.querySelectorAll('.toast.info')].at(-1).querySelector('.ic')
    infoIcon.dispatchEvent(new Event('animationend'))
    const afterShort = {watches, stops, infoCue: infoIcon.classList.contains(INFO_CUE), okCue: okIcon.classList.contains(OK_CUE)}
    okIcon.dispatchEvent(new Event('animationend'))
    const afterBoth = {watches, stops, okCue: okIcon.classList.contains(OK_CUE)}
    return {afterShort, afterBoth}
  }, {OK_CUE, INFO_CUE})
  expect(result.afterShort).toEqual({watches: 1, stops: 0, infoCue: false, okCue: true})
  expect(result.afterBoth).toEqual({watches: 1, stops: 1, okCue: false})
})

test('Expressive motion: an early dismissal cleans up its shared cue', async ({page}) => {
  await page.clock.install()
  await open(page, 'expressive', '/system/profile')
  const result = await page.evaluate(async INFO_CUE => {
    const {createToast} = await import('/concepts/app/components/toast/toast.js')
    const host = document.getElementById('toasts')
    let watches = 0
    let stops = 0
    const motion = {
      fallback: false,
      watchAdvancedMotion: () => {
        watches++
        return () => { stops++ }
      },
      subscribe: () => () => {},
    }
    const toast = createToast(host, {motion})
    toast({tone: 'info', title: 'Dismiss cue', ms: null})
    const el = [...host.querySelectorAll('.toast.info')].at(-1)
    const icon = el.querySelector('.ic')
    const hadCue = icon.classList.contains(INFO_CUE)
    el.querySelector('.x').click()
    return {watches, stops, hadCue, cue: icon.classList.contains(INFO_CUE)}
  }, INFO_CUE)
  expect(result).toEqual({watches: 1, stops: 1, hadCue: true, cue: false})
})

test('Expressive motion: an unmanaged createToast call never starts a cue', async ({page}) => {
  await page.clock.install()
  await open(page, 'expressive', '/system/profile')
  const className = await page.evaluate(async () => {
    const {createToast} = await import('/concepts/app/components/toast/toast.js')
    const host = document.getElementById('toasts')
    const toast = createToast(host)
    toast({tone: 'ok', title: 'Unmanaged cue', ms: null})
    return [...host.querySelectorAll('.toast.ok')].at(-1).querySelector('.ic').className
  })
  expect(className).not.toContain('toast-check-bounce')
})

test('Expressive motion: Escape dismisses a dismissible Toast after its cue', async ({page}) => {
  test.skip(test.info().project.use.hasTouch, 'keyboard behaviour is checked on desktop')
  await page.clock.install()
  const errors = []
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()) })
  await open(page, 'expressive', '/system/profile')
  await raiseInfo(page)
  const toast = page.locator('.toast.info')
  await expect(toast).toBeVisible()
  await toast.locator('.x').focus()
  await page.keyboard.press('Escape')
  await expect(toast).toHaveAttribute('data-exit')
  await page.clock.runFor(400)
  await expect(toast).toHaveCount(0)
  expect(errors).toEqual([])
})

test('Expressive motion: an explicit Expressive choice cues even when the device asks for reduced motion', async ({page}) => {
  await page.clock.install()
  await open(page, 'expressive', '/system/profile')
  await page.emulateMedia({reducedMotion: 'reduce'})
  await page.addStyleTag({content: '.toast .ic { animation-play-state: paused !important }'})
  const toast = await saveProfile(page)
  await expect(toast.locator('.ic')).toHaveClass(/toast-check-bounce/)
  await expect(page.locator('html')).toHaveAttribute('data-motion-level', 'expressive')
})

test('Toast live region stays status/polite and does not announce atomically', async ({page}) => {
  await page.clock.install()
  await open(page, 'expressive', '/system/profile')
  await expect(page.locator('#toasts')).toHaveAttribute('role', 'status')
  await expect(page.locator('#toasts')).toHaveAttribute('aria-live', 'polite')
  await expect(page.locator('#toasts')).toHaveAttribute('aria-atomic', 'false')
})

test('Expressive motion: a failed invoice save cues the error icon', async ({page}) => {
  await page.clock.install()
  await open(page, 'expressive', '/sales-systems-management/sales-invoices')
  await page.locator('[data-list-open-record="145"]').first().click()
  await page.locator('#mode').evaluate(element => {
    element.value = 'edit'
    element.dispatchEvent(new Event('change', {bubbles: true}))
  })
  await page.locator('#dirty').evaluate(element => {
    element.checked = true
    element.dispatchEvent(new Event('change', {bubbles: true}))
  })
  await page.locator('#items-body .items-code').first().fill('Demo item')
  await page.locator('#items-body .items-qty').first().fill('1')
  await page.locator('#failsim').evaluate(element => {
    element.checked = true
    element.dispatchEvent(new Event('change', {bubbles: true}))
  })
  await page.addStyleTag({content: '.toast .ic { animation-play-state: paused !important }'})
  await page.locator('.content .lbtn[data-act="Save"]').click()
  const toast = page.locator('.toast.bad')
  await expect(toast).toBeVisible()
  await expect(toast).toHaveAttribute('role', 'alert')
  await expect(toast.locator('.ic')).toHaveClass(/toast-error-cue/)
})

test('reduced motion: a toast fades in and out over 100ms without moving', async ({page}) => {
  await page.clock.install()
  await open(page, 'reduced', '/system/profile')
  const toast = await saveProfile(page)
  await expect(toast.locator('.ic')).not.toHaveClass(/toast-/)
  await expect(toast).toHaveCSS('transition-property', 'opacity, visibility')
  await expect(toast).toHaveCSS('transition-duration', '0.1s')
  expect(await properties(page)).toEqual(['opacity'])
  const rest = await position(toast)
  expect((await runs(page))[0]).toEqual({property: 'opacity', ...rest})

  // Auto dismissal, the exit that slides in full motion.
  await page.clock.pauseAt(await page.evaluate(() => Date.now()) + 1000)
  await page.evaluate(() => (window.__runs = []))
  while (!(await page.locator('.toast[data-exit]').count())) await page.clock.runFor(50)
  await expect.poll(() => properties(page)).toContain('opacity')
  expect(await properties(page)).not.toContain('transform')
  expect(await position(toast)).toEqual(rest)
  await page.clock.runFor(100)
  await expect(toast).toHaveCount(0)
})

test('full motion: a toast keeps its 400ms rise and exit', async ({page}) => {
  await page.clock.install()
  await open(page, 'full', '/system/profile')
  const toast = await saveProfile(page)
  await expect(toast.locator('.ic')).not.toHaveClass(/toast-/)
  await expect(toast).toHaveCSS('transition-property', 'transform, opacity, height, visibility, translate')
  await expect(toast).toHaveCSS('transition-duration', '0.4s')
  expect(await properties(page)).toEqual(expect.arrayContaining(['opacity', 'transform']))

  await page.clock.pauseAt(await page.evaluate(() => Date.now()) + 1000)
  while (!(await page.locator('.toast[data-exit]').count())) await page.clock.runFor(50)
  expect(await toast.evaluate(element => element.style.transform)).toContain('translateY(100%)')
  await page.clock.runFor(100)
  await expect(toast).toHaveCount(1)
  await page.clock.runFor(300)
  await expect(toast).toHaveCount(0)
})

for (const [motion, after] of [['reduced', /^0px [56]\dpx$/], ['full', /^0(px)? 100%$/]]) {
  test(`${motion} motion: a swiped toast ${motion === 'reduced' ? 'fades where it is let go' : 'slides off'}`, async ({page}) => {
    test.skip(test.info().project.use.hasTouch, 'the drag is the same pointer code; driven with a mouse')
    await page.clock.install()
    await open(page, motion, '/system/profile')
    const toast = await saveProfile(page)
    await page.clock.pauseAt(await page.evaluate(() => Date.now()) + 1000)
    await swipeDown(page, toast)
    await expect(toast).toHaveAttribute('data-exit')
    expect(await toast.evaluate(element => element.style.translate)).toMatch(after)
  })
}

test('reduced motion: Escape dismisses a toast with the same fade', async ({page}) => {
  test.skip(test.info().project.use.hasTouch, 'keyboard behaviour is checked on desktop')
  await page.clock.install()
  await open(page, 'reduced', '/system/profile')
  await raiseInfo(page)
  const toast = page.locator('.toast.info')
  await expect(toast).toHaveCSS('opacity', '1')
  const rest = await position(toast)
  await page.clock.pauseAt(await page.evaluate(() => Date.now()) + 1000)
  await toast.locator('.x').focus()
  await page.keyboard.press('Escape')
  await expect(toast).toHaveAttribute('data-exit')
  expect(await position(toast)).toEqual(rest)
  await page.clock.runFor(100)
  await expect(toast).toHaveCount(0)
})

const cssAnimations = page => page.locator('.lp-view').evaluate(view => view
  .getAnimations({subtree: true})
  .filter(animation => animation instanceof CSSAnimation && !animation.effect.target.closest('.ai-btn'))
  .map(animation => animation.animationName))
const searchLabel = page => page.locator('.lp-search-label')

test('reduced motion: the launchpad is at its final positions and nothing repeats', async ({page}) => {
  await page.clock.install()
  await open(page, 'reduced', '/')
  await expect(page.locator('.lp-tile').first()).toBeVisible()
  expect(await cssAnimations(page)).toEqual([])
  for (const part of ['.lp-tile', '.lp-subtitle', '.lp-search']) {
    await expect(page.locator(part).first()).toHaveCSS('opacity', '1')
    await expect(page.locator(part).first()).toHaveCSS('transform', 'none')
  }
  const text = await searchLabel(page).textContent()
  await page.clock.runFor(3000)
  await expect(searchLabel(page)).toHaveText(text)
  await expect(searchLabel(page)).not.toHaveClass(/is-typing/)
})

test('full motion: the launchpad keeps its reveal and repeating effects', async ({page}) => {
  await open(page, 'full', '/')
  await expect(page.locator('.lp-tile').first()).toBeVisible()
  expect(await cssAnimations(page)).toEqual(expect.arrayContaining(['lp-float-1', 'lp-reveal-up', 'lp-aurora']))
  if (!test.info().project.use.rtl) await expect(searchLabel(page)).toHaveClass(/is-typing/)
})

for (const motion of ['full', 'reduced']) {
  test(`${motion} motion: a focused stack spreads and dismisses its front toast`, async ({page}) => {
    test.skip(test.info().project.use.hasTouch, 'keyboard behaviour is checked on desktop')
    await open(page, motion, '/system/profile')
    await saveProfile(page) // success, at the back
    await raiseInfo(page) // in front
    const info = page.locator('.toast.info')
    const ok = page.locator('.toast.ok')
    await expect(ok).toHaveAttribute('data-behind')
    await expect(info).toHaveCSS('opacity', '1')
    await page.evaluate(() => (window.__runs = []))

    await info.locator('.x').focus()
    await expect(ok).not.toHaveAttribute('data-behind')
    // Spread out: the toast behind ends above the front one.
    await expect.poll(async () => {
      const [back, front] = [await ok.boundingBox(), await info.boundingBox()]
      return back.y + back.height <= front.y
    }).toBe(true)
    await page.keyboard.press('Escape')
    await expect(info).toHaveCount(0)
    await expect(ok).toHaveCount(1)
    if (motion === 'reduced') expect(await properties(page)).toEqual(['opacity'])
    else expect(await properties(page)).toEqual(expect.arrayContaining(['opacity', 'transform']))
  })
}

test('a toast and the typed search label follow a change of the device setting', async ({page}) => {
  test.skip(Boolean(test.info().project.use.rtl), 'the label is only typed in English')
  await page.clock.install()
  await page.emulateMedia({reducedMotion: 'no-preference'})
  await go(page, '/system/profile')
  const toast = await saveProfile(page)
  await expect(toast).toHaveCSS('transition-duration', '0.4s')
  await page.emulateMedia({reducedMotion: 'reduce'})
  await expect(toast).toHaveCSS('transition-duration', '0.1s')

  await page.emulateMedia({reducedMotion: 'no-preference'})
  await go(page, '/')
  const label = searchLabel(page)
  await expect(label).toHaveClass(/is-typing/)
  await page.emulateMedia({reducedMotion: 'reduce'})
  await expect(label).not.toHaveClass(/is-typing/)
  await page.emulateMedia({reducedMotion: 'no-preference'})
  await expect(label).toHaveClass(/is-typing/)
})

test('the launchpad stops typing when the device turns reduced motion on', async ({page}) => {
  test.skip(Boolean(test.info().project.use.rtl), 'the label is only typed in English')
  await page.clock.install()
  await page.emulateMedia({reducedMotion: 'no-preference'})
  await go(page, '/')
  const label = searchLabel(page)
  await expect(label).toHaveClass(/is-typing/)
  const text = await label.getAttribute('data-search-static')
  await page.clock.runFor(2000)
  await expect(label).not.toHaveText(text)

  await page.emulateMedia({reducedMotion: 'reduce'})
  await expect(label).not.toHaveClass(/is-typing/)
  await expect(label).toHaveText(text)
  await page.clock.runFor(3000)
  await expect(label).toHaveText(text)
})

// A toast with no `avoid` behind a POS toast that has one: on a phone the group
// lifts off the sticky Pay bar while the POS toast is in front.
async function liftedOverPlain(page) {
  await preparePos(page)
  await go(page, '/pos-system-management/point-of-sale')
  await page.locator('.pos-view article[data-list-row-key="main-hall"] footer button').click()
  await openTableOrder(page, 'A3')
  await raiseInfo(page) // plain, at the back
  await page.locator('.pos-view [data-action="item"]:not([disabled])').first().click()
  const save = page.locator('[data-pos-dialog] [data-action="dialog-save"]')
  if (await save.isVisible()) {
    for (const group of await page.locator('[data-pos-dialog] fieldset').all()) await group.locator('input:not([disabled])').first().check({force: true})
    await save.click()
  }
  await page.locator('.pos-view [data-pos-line] [data-action="remove"]').last().click() // avoids, in front
  const front = page.locator('.toast').last()
  await expect(page.locator('.toast')).toHaveCount(2)
  await expect(front).toHaveCSS('opacity', '1')
  // The precondition: the group is lifted off the bar.
  await expect.poll(() => page.locator('.toastwrap').evaluate(group => group.style.translate)).not.toBe('')
  return front
}

test('reduced motion: a toast lifted off a control fades where it is', async ({page}) => {
  test.skip(!test.info().project.use.hasTouch, 'the group only lifts on a phone')
  test.skip(Boolean(test.info().project.use.rtl), 'the lift is vertical, the same in both directions')
  await open(page, 'reduced', '/')
  const front = await liftedOverPlain(page)
  const tops = await front.evaluate(element => new Promise(resolve => {
    const top = () => Math.round(element.getBoundingClientRect().top)
    const seen = [top()]
    element.querySelector('.x').click()
    const sample = () => {
      if (!element.isConnected) return resolve(seen)
      seen.push(top())
      requestAnimationFrame(sample)
    }
    sample()
  }))
  expect([...new Set(tops)]).toEqual([tops[0]])
  // The toast that stays drops back to the anchor: nothing left to lift off.
  const group = page.locator('.toastwrap')
  await expect(page.locator('.toast')).toHaveCount(1)
  await expect.poll(() => group.evaluate(element => element.style.translate)).toBe('')
  const anchor = await group.evaluate(element => element.getBoundingClientRect().bottom)
  const kept = await page.locator('.toast').boundingBox()
  expect(Math.round(kept.y + kept.height)).toBe(Math.round(anchor))
})

/** Flips the device setting and waits until the page has been told. */
async function setDevice(page, reducedMotion) {
  await page.evaluate(() => {
    window.__told = false
    matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', () => (window.__told = true), {once: true})
  })
  await page.emulateMedia({reducedMotion})
  await expect.poll(() => page.evaluate(() => window.__told)).toBe(true)
}

test('a change of motion starts no typing the screen did not have', async ({page}) => {
  test.skip(Boolean(test.info().project.use.rtl), 'the label is only typed in English')
  await page.emulateMedia({reducedMotion: 'no-preference'})
  await go(page, '/system/profile')
  const topbar = page.locator('.gtop .shell-search-label')
  await expect(topbar).not.toHaveClass(/is-typing/)
  await setDevice(page, 'reduce')
  await setDevice(page, 'no-preference')
  await expect(topbar).not.toHaveClass(/is-typing/)
})

test('a change of motion does not restart typing that search stopped', async ({page}) => {
  test.skip(Boolean(test.info().project.use.rtl), 'the label is only typed in English')
  await page.emulateMedia({reducedMotion: 'no-preference'})
  await go(page, '/')
  const label = searchLabel(page)
  await expect(label).toHaveClass(/is-typing/)
  await page.keyboard.press('Control+k')
  await expect(page.locator('.spanel.open')).toBeVisible()
  await expect(label).not.toHaveClass(/is-typing/)
  await setDevice(page, 'reduce')
  await setDevice(page, 'no-preference')
  await expect(label).not.toHaveClass(/is-typing/)
})

test('a device change that keeps the motion leaves the typing where it is', async ({page}) => {
  test.skip(Boolean(test.info().project.use.rtl), 'the label is only typed in English')
  await page.clock.install()
  await open(page, 'full', '/')
  const label = searchLabel(page)
  await expect(label).toHaveClass(/is-typing/)
  const resting = await label.getAttribute('data-search-static')
  await page.clock.runFor(1000)
  await expect(label).not.toHaveText(resting)
  // The person chose Full, so the device asking again changes nothing.
  await setDevice(page, 'no-preference')
  await expect(label).not.toHaveText(resting)
})
