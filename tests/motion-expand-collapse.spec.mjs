import {test, expect} from '@playwright/test'
import {boot, openSurface, openListChart} from './support/browser.mjs'

const animationState = locator => locator.evaluate(element =>
  element.getAnimations().map(animation => ({
    duration: animation.effect.getTiming().duration,
    frames: animation.effect.getKeyframes().map(frame => ({
      opacity: frame.opacity,
      transform: frame.transform,
    })),
  }))
)

async function start(page, baseURL, motion, surface = 'record') {
  await page.addInitScript(value => localStorage.setItem('skey-motion', value), motion)
  await boot(page, baseURL)
  await openSurface(page, surface)
  const session = await page.context().newCDPSession(page)
  await session.send('Animation.enable')
  await session.send('Animation.setPlaybackRate', {playbackRate: 0.01})
}

for (const motion of ['full', 'reduced']) {
  test(`${motion} motion expands and collapses record sections`, async ({page, baseURL}) => {
    await start(page, baseURL, motion)
    const header = page.locator('#canvas-root .rec-card-hd').first()
    const body = header.locator('+ *')

    if (await header.getAttribute('aria-expanded') === 'true') await header.click()
    await expect(header).toHaveAttribute('aria-expanded', 'false')
    await expect(body).toBeHidden()

    await header.click()
    await page.evaluate(() => new Promise(requestAnimationFrame))
    await expect(header).toHaveAttribute('aria-expanded', 'true')
    await expect(body).toBeVisible()
    const opening = await animationState(body)
    if (motion === 'full') {
      expect(opening).toEqual([{
        duration: 150,
        frames: [
          {opacity: '0', transform: 'translateY(-4px)'},
          {opacity: '1', transform: 'none'},
        ],
      }])
    } else {
      expect(opening).toEqual([])
    }

    if (motion === 'full') {
      await header.click()
      await expect(body).toBeHidden()
      expect(await animationState(body)).toEqual([])
    }
  })
}

test('keyboard expand and collapse is immediate', async ({page, baseURL}) => {
  await start(page, baseURL, 'full')
  const header = page.locator('#canvas-root .rec-card-hd').first()
  const body = header.locator('+ *')
  if (await header.getAttribute('aria-expanded') === 'true') await header.click()
  await header.focus()
  await page.keyboard.press('Enter')
  await expect(header).toHaveAttribute('aria-expanded', 'true')
  await expect(body).toBeVisible()
  expect(await animationState(body)).toEqual([])
})

const FADE = [{
  duration: 150,
  frames: [
    {opacity: '0', transform: 'translateY(-4px)'},
    {opacity: '1', transform: 'none'},
  ],
}]

test('Geography tree children fade in on open and leave at once on collapse', async ({page, baseURL}) => {
  test.skip(test.info().project.use.hasTouch, 'The tree sits in the hierarchy dialog below 1200px, which is not covered here')
  await start(page, baseURL, 'full', 'geo-record')
  const branch = page.locator('[data-geo-toggle-branch][aria-expanded="false"]').first()
  const code = await branch.getAttribute('data-geo-node')
  const node = page.locator(`[data-geo-node="${code}"]`)
  await node.click()
  await page.evaluate(() => new Promise(requestAnimationFrame))
  await expect(node).toHaveAttribute('aria-expanded', 'true')
  expect(await animationState(node.locator('+ .geo-tree-children'))).toEqual(FADE)
  await node.click()
  await expect(node).toHaveAttribute('aria-expanded', 'false')
  await expect(node.locator('+ .geo-tree-children')).toHaveCount(0)
})

test('rapid Geography toggles leave expanded state and child visibility aligned', async ({page, baseURL}) => {
  test.skip(test.info().project.use.hasTouch, 'The tree sits in the hierarchy dialog below 1200px, which is not covered here')
  await start(page, baseURL, 'full', 'geo-record')
  const branch = page.locator('[data-geo-toggle-branch][aria-expanded="false"]').first()
  const code = await branch.getAttribute('data-geo-node')
  const node = page.locator(`[data-geo-node="${code}"]`)
  for (let index = 0; index < 5; index += 1) await node.click({delay: 0})
  await page.waitForTimeout(300)
  const state = await node.evaluate(element => [
    element.getAttribute('aria-expanded'),
    Boolean(element.nextElementSibling),
  ])
  expect(state[0] === 'true').toBe(state[1])
})

test('list chart card fades in on open', async ({page, baseURL}) => {
  await start(page, baseURL, 'full', 'list')
  await openListChart(page)
  const header = page.locator('[data-list-chart-toggle]')
  const body = page.locator('.data-list-chart-body')
  if ((await header.getAttribute('aria-expanded')) === 'true') await header.click()
  await expect(page.locator('[data-list-chart-toggle]')).toHaveAttribute('aria-expanded', 'false')
  await page.locator('[data-list-chart-toggle]').click()
  await page.evaluate(() => new Promise(requestAnimationFrame))
  await expect(body).toBeVisible()
  expect(await animationState(body)).toEqual(FADE)
})

test('data list group rows keep the chevron only', async ({page, baseURL}) => {
  await start(page, baseURL, 'full', 'list')
  const toggle = page.locator('[data-list-row-expand]').first()
  if (!(await toggle.count())) test.skip(true, 'no overflow columns at this width')
  await toggle.click()
  await page.evaluate(() => new Promise(requestAnimationFrame))
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0)
})
