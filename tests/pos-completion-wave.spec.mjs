import {test, expect} from '@playwright/test'
import {preparePos, pointCard, openTableOrder, POS_PATH} from './support/pos.mjs'

async function openPayment(page, preference, rtl = false) {
  await preparePos(page)
  await page.addInitScript(value => localStorage.setItem('skey-motion', value), preference)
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
          const panel = node.parentElement
          const mark = panel.querySelector('#pos-done-title').previousElementSibling
          const targets = [panel, mark, node.firstElementChild]
          window.waveDurations = panel.getAnimations({subtree: true})
            .filter(animation => targets.includes(animation.effect.target))
            .map(animation => animation.effect.getTiming().duration).sort((a, b) => a - b)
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
    if (mode === 'fallback') {
      // Simulate frame gaps, not hardware performance. The real motion watcher
      // must remove Expressive and interrupt the active effect.
      await page.evaluate(() => {
        const request = window.requestAnimationFrame.bind(window)
        let frame = 0
        window.requestAnimationFrame = callback => request(time => callback(time + 60 * ++frame))
      })
    }
    if (info.project.use.hasTouch) await page.locator('#pos-pay-take').tap()
    else await page.locator('#pos-pay-take').press('Enter')
    await expect(page.locator('#pos-done-title')).toBeVisible()
    await expect(page.locator('#pos-done-title + p')).toContainText('638.40')
    await expect.poll(waves).toBe(expressive ? 1 : 0)
    if (expressive) expect(await page.evaluate(() => window.waveDurations)).toEqual([720, 980, 980])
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
