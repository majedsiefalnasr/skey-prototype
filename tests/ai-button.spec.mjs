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

test('the button is named Need Help and opens the assistant', async ({page}) => {
  const btn = page.getByRole('button', {name: 'Need Help'})
  await expect(btn).toBeVisible()
  await btn.click()
  const drawer = page.getByRole('dialog', {name: 'Need Help'})
  await expect(drawer).toBeVisible()
  await expect(drawer.getByRole('heading', {name: 'Need Help'})).toBeVisible()
})

test('the button is a circle of the same height on a phone and a pill on desktop', async ({page}, info) => {
  const box = await page.locator('.gtop .ai-btn').boundingBox()
  expect(box.height).toBe(32)
  if (info.project.name === 'mobile-touch') expect(box.width).toBe(32)
  else expect(box.width).toBeGreaterThan(100)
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
