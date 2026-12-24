import {test, expect} from '@playwright/test'
import {preparePos, pointCard, openTableOrder, POS_PATH} from './support/pos.mjs'
import {steadyFrameTimes} from './support/motion.mjs'

/** Slows animations, so a wave stays on screen until something removes it. */
async function slowAnimations(page) {
  const session = await page.context().newCDPSession(page)
  await session.send('Animation.enable')
  await session.send('Animation.setPlaybackRate', {playbackRate: 0.01})
}

async function openPayment(page, preference, rtl = false) {
  await preparePos(page)
  await page.addInitScript(value => localStorage.setItem('skey-motion', value), preference)
  await steadyFrameTimes(page)
  await page.goto(POS_PATH)
  if (rtl) await page.locator('#rtl').evaluate(el => { el.checked = true; el.dispatchEvent(new Event('change', {bubbles: true})) })
  await pointCard(page, 'main-hall').click()
  await openTableOrder(page, 'A3')
  await page.locator('[data-fk="pay"]:visible').click()
  // Record transient visual layers even if the animation finishes before an assertion.
  await page.evaluate(() => {
    window.completedWaves = 0
    new MutationObserver(records => {
      for (const record of records) for (const node of record.addedNodes) {
        if (node instanceof Element && node.matches('.completion-wave')) {
          window.completedWaves++
          if (window.dropFramesOnWave) window.dropFrames = true
          const panel = node.parentElement
          const mark = panel.querySelector('#pos-done-title').previousElementSibling
          const lens = node.querySelector('.completion-wave-lens')
          const rim = node.querySelector('.completion-wave-rim')
          const targets = [panel, mark, node.firstElementChild, lens, rim]
          window.waveDurations = panel.getAnimations({subtree: true})
            .filter(animation => targets.includes(animation.effect.target))
            .map(animation => animation.effect.getTiming().duration).sort((a, b) => a - b)
          window.waveShape = {
            layers: node.children.length,
            origin: (() => {
              const wave = node.firstElementChild.getBoundingClientRect()
              const viewport = node.getBoundingClientRect()
              return [wave.left + wave.width / 2 - viewport.left, wave.top + wave.height / 2 - viewport.top]
            })(),
            markCentre: (() => {
              const bounds = mark.getBoundingClientRect()
              const viewport = node.getBoundingClientRect()
              return [bounds.left + bounds.width / 2 - viewport.left, bounds.top + bounds.height / 2 - viewport.top]
            })(),
            waveRotation: node.firstElementChild.getAnimations().find(a => a.effect.target === node.firstElementChild)?.effect.getKeyframes().at(-1).transform,
            panelOrigin: (() => { const [x, y] = getComputedStyle(panel).transformOrigin.split(' '); return [parseFloat(x), parseFloat(y)] })(),
            rimBox: node.lastElementChild.getBoundingClientRect().toJSON(),
            mask: getComputedStyle(node.firstElementChild).maskImage,
            gradient: getComputedStyle(node.firstElementChild).backgroundImage,
            lens: getComputedStyle(lens).backgroundImage,
          }
          // Sample the panel width to prove the card itself squeezes and settles.
          window.panelWidths = []
          const start = performance.now()
          const sample = () => {
            window.panelWidths.push(panel.getBoundingClientRect().width)
            if (performance.now() - start < 1100) requestAnimationFrame(sample)
          }
          sample()
          window.waveFrames = {
            panel: panel.getAnimations().find(a => a.effect.target === panel)?.effect.getKeyframes().map(k => k.offset),
            mark: panel.getAnimations({subtree: true}).find(a => a.effect.target === mark)?.effect.getKeyframes().map(k => k.offset),
          }
        }
      }
    }).observe(document.body, {childList: true, subtree: true})
  })
  return () => page.evaluate(() => window.completedWaves)
}

for (const mode of ['expressive', 'full', 'reduced', 'fallback']) {
  test(`confirmed payment in ${mode} motion`, async ({page}, info) => {
    test.skip(mode === 'fallback' && info.project.name !== 'desktop', 'simulated frame gaps are independent of appearance')
    const expressive = mode === 'expressive' || mode === 'fallback'
    const waves = await openPayment(page, expressive ? 'expressive' : mode, info.project.use.rtl)
    const decline = page.locator('#pos-card-decline')
    await decline.evaluate(el => { el.checked = true; el.dispatchEvent(new Event('change', {bubbles: true})) })
    await page.locator('#pos-method-card').click()
    await page.locator('#pos-pay-take').click()
    await expect(page.locator('#pos-done-title')).toHaveCount(0)
    expect(await waves()).toBe(0)
    await decline.evaluate(el => { el.checked = false; el.dispatchEvent(new Event('change', {bubbles: true})) })
    // A genuine retry on touch is outside the POS's 400 ms double-tap guard.
    if (info.project.use.hasTouch) await page.waitForTimeout(400)
    // Simulate frame gaps once the wave is running, not hardware performance. The
    // real motion watcher must remove Expressive and interrupt the active effect.
    if (mode === 'fallback') {
      await slowAnimations(page)
      await page.evaluate(() => { window.dropFramesOnWave = true })
    }
    if (info.project.use.hasTouch) await page.locator('#pos-pay-take').tap()
    else await page.locator('#pos-pay-take').press('Enter')
    await expect(page.locator('#pos-done-title')).toBeVisible()
    await expect(page.locator('#pos-done-title + p')).toContainText('638.40')
    await expect(page.locator('#pos-new-order')).toBeEnabled()
    await expect.poll(waves).toBe(expressive ? 1 : 0)
    if (expressive) {
      await expect(page.locator('#pos-done-title + p')).toBeVisible()
      await expect(page.locator('#pos-new-order')).toBeEnabled()
      expect(await page.evaluate(() => window.waveDurations)).toEqual([720, 980, 980, 980, 980])
      const shape = await page.evaluate(() => window.waveShape)
      expect(shape.layers).toBe(3)
      // The wave and the panel's squeeze start at the success mark (it sits 1px low at t=0).
      for (const [actual, expected] of [[shape.origin, shape.markCentre], [shape.panelOrigin, shape.markCentre]]) {
        expect(Math.abs(actual[0] - expected[0])).toBeLessThanOrEqual(2)
        expect(Math.abs(actual[1] - expected[1])).toBeLessThanOrEqual(2)
      }
      expect(shape.rimBox.width).toBeGreaterThan(0)
      expect(shape.rimBox.height).toBeGreaterThan(0)
      expect(shape.mask).toContain('radial-gradient')
      expect(shape.gradient).toContain('conic-gradient')
      expect(shape.gradient).not.toContain('255 110 175')
      expect(shape.lens).toContain('radial-gradient')
      expect(shape.lens).not.toContain('255 170 220')
      expect(shape.waveRotation).toContain(info.project.use.rtl ? 'rotate(-22deg)' : 'rotate(22deg)')
      expect(await page.evaluate(() => window.waveFrames)).toMatchObject({
        panel: [0, .34, .66, .86, 1], mark: [0, .38, .54, .74, .89, 1],
      })
    }
    if (mode === 'expressive') {
      await page.waitForTimeout(1100)
      const widths = await page.evaluate(() => window.panelWidths)
      expect(Math.min(...widths)).toBeLessThan(widths[0] - 1)
      expect(Math.max(...widths)).toBeGreaterThan(widths[0] + 1)
      expect(widths.at(-1)).toBeCloseTo(widths[0], 0)
    }
    if (mode === 'fallback') await expect(page.locator('html')).not.toHaveAttribute('data-motion-level', 'expressive')
    await expect(page.locator('.completion-wave')).toHaveCount(0)
    await expect(page.locator('.completion-wave-panel')).toHaveCount(0)
    const hints = await page.locator('section[aria-labelledby="pos-done-title"]').evaluate(panel => [panel.style.willChange, panel.querySelector('#pos-done-title').previousElementSibling.style.willChange])
    expect(hints).toEqual(['', ''])
    await page.locator('#rtl').evaluate(el => { el.checked = !el.checked; el.dispatchEvent(new Event('change', {bubbles: true})) })
    await expect(page.locator('#pos-done-title + p')).toContainText('638.40')
    expect(await waves()).toBe(expressive ? 1 : 0)
  })
}

test('forced colours replace the wave light with an outline', async ({page}, info) => {
  test.skip(info.project.name !== 'desktop', 'one forced-colours check')
  await openPayment(page, 'expressive')
  await slowAnimations(page)
  await page.locator('#pos-pay-take').press('Enter')
  await expect(page.locator('.completion-wave')).toHaveCount(1)
  await page.emulateMedia({forcedColors: 'active'})
  const forced = await page.locator('.completion-wave-light').evaluate(element => ({
    image: getComputedStyle(element).backgroundImage,
    rim: getComputedStyle(element.parentElement.querySelector('.completion-wave-rim')).outline,
  }))
  expect(forced.image).toBe('none')
  expect(forced.rim).toContain('2px')
})

test('leaving the success panel cancels its active wave and restores the panel', async ({page}, info) => {
  test.skip(info.project.name !== 'desktop', 'focuses the active animation cleanup path')
  await openPayment(page, 'expressive')
  await page.locator('#pos-pay-take').press('Enter')
  await expect(page.locator('.completion-wave')).toHaveCount(1)
  await page.locator('#pos-new-order').click()
  await expect(page.locator('.completion-wave')).toHaveCount(0)
  await expect(page.locator('.completion-wave-panel')).toHaveCount(0)
  await expect(page.locator('#pos-done-title')).toHaveCount(0)
})

test('canceling a payment and taking only part of the amount do not start a wave', async ({page}, info) => {
  test.skip(info.project.name !== 'desktop', 'payment amount keyboard path')
  const waves = await openPayment(page, 'expressive')
  await page.locator('[data-action="back-order"]').click()
  await expect(page.locator('[data-fk="pay"]:visible')).toBeVisible()
  expect(await waves()).toBe(0)
  await page.locator('[data-fk="pay"]:visible').click()
  await page.locator('#pos-pay-amount').fill('100')
  await page.locator('#pos-pay-take').click()
  await expect(page.locator('#pos-pay-amount')).toHaveValue('538.40')
  expect(await waves()).toBe(0)
  await page.locator('#pos-pay-take').press('Enter')
  await expect(page.locator('#pos-done-title')).toBeVisible()
  await expect.poll(waves).toBe(1)
})
