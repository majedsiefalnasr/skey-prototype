// The Need Help button in the top bar: its name, the face that follows the pointer
// only when it is near the button, the coloured shadow that shows only on hover,
// focus and while the assistant works, and the phone circle.
import {test, expect} from '@playwright/test'
import {PATH_BY_VIEW} from '../concepts/app/core/routes.js'

test.use({reducedMotion: 'no-preference'})
test.beforeEach(async ({page}, info) => {
  test.skip(!['desktop', 'mobile-touch'].includes(info.project.name), 'Checked at one desktop and one phone width')
  await page.goto(PATH_BY_VIEW['customers-list'])
  await expect(page.locator('.gtop .ai-btn')).toBeVisible()
})

const shadowOpacity = btn => btn.evaluate(el => Number(getComputedStyle(el, '::after').opacity))

test('the approved press and glow timings use their ADS durations in Full and Reduced motion', async ({page}) => {
  const button = page.locator('.gtop .ai-btn')
  const durations = () => button.evaluate(el => ({
    press: getComputedStyle(el).transitionDuration,
    glow: getComputedStyle(el, '::after').transitionDuration,
  }))

  await page.emulateMedia({reducedMotion: 'no-preference'})
  await expect(page.locator('html')).toHaveAttribute('data-motion', 'full')
  await expect.poll(durations).toEqual({press: '0.1s', glow: '0.15s'})

  await page.emulateMedia({reducedMotion: 'reduce'})
  await expect(page.locator('html')).toHaveAttribute('data-motion', 'reduced')
  await expect.poll(durations).toEqual({press: '0s', glow: '0.15s'})
})

test('the button is named Need Help and opens the assistant', async ({page}) => {
  const btn = page.getByRole('button', {name: 'Need Help'})
  await expect(btn).toBeVisible()
  await btn.click()
  const drawer = page.getByRole('dialog', {name: 'Need Help'})
  await expect(drawer).toBeVisible()
  await expect(drawer.getByRole('heading', {name: 'Need Help'})).toBeVisible()
})

test('the button is icon only and touch sized on a phone, a pill on desktop', async ({page}, info) => {
  const box = await page.locator('.gtop .ai-btn').boundingBox()
  if (info.project.name === 'mobile-touch') {
    expect(box.height).toBeGreaterThanOrEqual(44)
    expect(box.width).toBeLessThan(60)
    await expect(page.locator('.gtop .ai-btn .lbl')).toBeHidden()
  } else {
    expect(box.height).toBe(32)
    expect(box.width).toBeGreaterThan(100)
  }
})

test('the face follows the pointer only near the button', async ({page}, info) => {
  test.skip(info.project.name !== 'desktop', 'Needs a mouse')
  const btn = page.locator('.gtop .ai-btn')
  const box = await btn.boundingBox()
  const y = box.y + box.height / 2
  await page.mouse.move(box.x - 400, y + 300)
  await expect(btn).not.toHaveAttribute('data-near', '')
  await page.mouse.move(box.x - 60, y)
  await expect(btn).toHaveAttribute('data-near', '')
  await page.mouse.move(box.x - 200, y)
  await expect(btn).not.toHaveAttribute('data-near', '')
})

test('the coloured shadow is off at rest and shows on hover and keyboard focus', async ({page}, info) => {
  test.skip(info.project.name !== 'desktop', 'Needs a mouse')
  const btn = page.locator('.gtop .ai-btn')
  expect(await shadowOpacity(btn)).toBe(0)
  await btn.hover()
  await expect.poll(() => shadowOpacity(btn)).toBeGreaterThan(0.3)
  await page.mouse.move(10, 400)
  await expect.poll(() => shadowOpacity(btn)).toBe(0)
  await page.keyboard.press('Tab')
  await btn.focus()
  await page.keyboard.press('Shift+Tab')
  await page.keyboard.press('Tab')
  await expect(btn).toBeFocused()
  await expect.poll(() => shadowOpacity(btn)).toBeGreaterThan(0.3)
})

test('the face thinks while the assistant answers, then settles', async ({page}) => {
  const btn = page.locator('.gtop .ai-btn')
  await btn.click()
  await page.locator('#ai-input').fill('hello')
  await page.keyboard.press('Enter')
  await expect(btn).toHaveAttribute('data-mood', 'thinking')
  await expect(btn).not.toHaveAttribute('data-mood', 'thinking', {timeout: 5000})
})

test('Expressive Need Help keeps the reference rim active and plays one click wave', async ({page}, info) => {
  test.skip(info.project.name !== 'desktop', 'Needs a mouse and animation inspection')
  await page.evaluate(() => localStorage.setItem('skey-motion', 'expressive'))
  await page.reload()
  const btn = page.locator('.gtop .ai-btn')
  await expect(page.locator('html')).toHaveAttribute('data-motion', 'full')
  await expect(page.locator('html')).toHaveAttribute('data-motion-level', 'expressive')
  const effects = () => btn.evaluate(el => ({
    animations: [getComputedStyle(el, '::after').animationName, ...[...el.querySelectorAll('*')].flatMap(node => node.getAnimations().map(animation => animation.animationName))].filter(Boolean),
    filters: [getComputedStyle(el, '::after').filter, ...[...el.querySelectorAll('*')].map(node => getComputedStyle(node).filter)].filter(filter => filter !== 'none'),
  }))
  await expect.poll(async () => (await effects()).animations).toContain('ai-orbit')
  expect((await effects()).filters).toEqual([])
  await btn.click()
  await expect(btn).toHaveAttribute('data-ai-wave', 'active')
  await expect.poll(async () => (await effects()).animations.some(name => name.startsWith('ai-wave-'))).toBe(true)
  await page.waitForTimeout(650)
  await expect(btn).not.toHaveAttribute('data-ai-wave', 'active')
})

test('Reduced Need Help uses the coloured shadow fade without glow or wave', async ({page}, info) => {
  test.skip(info.project.name !== 'desktop', 'Animation contract is checked on desktop')
  await page.emulateMedia({reducedMotion: 'reduce'})
  const btn = page.locator('.gtop .ai-btn')
  await expect(page.locator('html')).toHaveAttribute('data-motion', 'reduced')
  const contract = () => btn.evaluate(el => ({
    glow: getComputedStyle(el, '::after').opacity,
    shadowTransition: getComputedStyle(el, '::after').transitionDuration,
    animations: [getComputedStyle(el, '::after').animationName, el.getAnimations().map(animation => animation.animationName), ...[...el.querySelectorAll('*')].flatMap(node => node.getAnimations().map(animation => animation.animationName))].flat(1).filter(Boolean),
  }))
  await expect.poll(async () => (await contract()).glow).toBe('0')
  await expect.poll(async () => (await contract()).shadowTransition).toBe('0.15s')
  await btn.focus()
  await expect.poll(async () => (await contract()).glow).toBe('0.4')
  await btn.click()
  await expect(btn).not.toHaveAttribute('data-ai-wave', 'active')
  await expect.poll(async () => (await contract()).animations).not.toContain('ai-orbit')
  await expect.poll(async () => (await contract()).animations.some(name => name.startsWith('ai-wave-'))).toBe(false)
})

test('the drawer shows a larger animated face beside the title', async ({page}) => {
  await page.locator('.gtop .ai-btn').click()
  const mark = page.locator('#aiscrim .ai-mark')
  await expect(mark).toHaveAttribute('data-mood', 'listening')
  await page.locator('#aiscrim .ai-drawer').evaluate(element => element.getAnimations().forEach(animation => animation.finish()))
  const face = await mark.locator('.face').boundingBox()
  const title = await page.locator('#aiscrim h3').boundingBox()
  expect(face.width).toBeGreaterThan(40)
  expect(face.x + face.width).toBeLessThanOrEqual(title.x)
  await page.locator('#ai-input').fill('hello')
  await page.keyboard.press('Enter')
  await expect(mark).toHaveAttribute('data-mood', 'thinking')
  await expect(mark).toHaveAttribute('data-mood', 'listening', {timeout: 5000})
})

test('every mood of the face looks different, and the extras show only in their moods', async ({page}) => {
  await page.emulateMedia({reducedMotion: 'reduce'}) // the face snaps to each mood, so there is nothing to wait for
  const result = await page.evaluate(async () => {
    const {createAiFace} = await import('/concepts/app/components/assistant/ai-face.js')
    const {SHOWN} = await import('/concepts/app/components/assistant/ai-face-pose.js')
    const host = document.createElement('span')
    host.className = 'ai-mark'
    host.innerHTML = '<svg class="face" viewBox="0 0 44 28"></svg>'
    document.body.append(host)
    const face = createAiFace(host, {rest: 'idle'})
    const read = () => ({
      shape: [...host.querySelectorAll('.ball, .bp')].map(p => p.getAttribute('d')).join('|'),
      rays: Number(getComputedStyle(host.querySelector('.rays')).opacity),
      tear: Number(getComputedStyle(host.querySelector('.tear')).opacity),
      sweat: Number(getComputedStyle(host.querySelector('.sw1')).opacity),
      dots: Number(getComputedStyle(host.querySelector('.sym .dots')).opacity),
      zzz: Number(getComputedStyle(host.querySelector('.sym .z1')).opacity),
      bang: Number(getComputedStyle(host.querySelector('.sym .bang')).opacity),
    })
    const rest = read()
    const moods = {}
    for (const name of SHOWN) {
      face.setMood(name)
      moods[name] = {mood: host.dataset.mood, ...read()}
    }
    face.setMood(null)
    const back = read()
    face.dispose()
    host.remove()
    return {rest, moods, back}
  })
  const names = Object.keys(result.moods)
  expect(names).toHaveLength(20)
  // joyful, bright idea and sweating share brows and eyes; what tells them apart is the rays and the drops
  expect(new Set(names.map(n => JSON.stringify({...result.moods[n], mood: 0}))).size).toBe(20)
  for (const n of names) expect(result.moods[n].mood).toBe(n)
  expect(result.moods.bright.rays).toBe(1)
  expect(result.moods.sad.tear).toBe(1)
  expect(result.moods.sweating.sweat).toBe(1)
  expect(result.moods.joyful).toMatchObject({rays: 0, tear: 0, sweat: 0, dots: 0, zzz: 0, bang: 0})
  // the side symbols belong to processing, sleeping and warning only
  expect(result.moods.processing.dots).toBeGreaterThan(0)
  expect(result.moods.sleeping.zzz).toBeGreaterThan(0)
  expect(result.moods.warning.bang).toBeGreaterThan(0)
  for (const n of names) {
    const {dots, zzz, bang} = result.moods[n]
    if (n !== 'processing') expect(dots).toBe(0)
    if (n !== 'sleeping') expect(zzz).toBe(0)
    if (n !== 'warning') expect(bang).toBe(0)
  }
  expect(result.back).toEqual(result.rest)
})
