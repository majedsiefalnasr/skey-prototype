import {test, expect} from '@playwright/test'

async function openKitchen(page) {
  await page.route('https://cdn.jsdelivr.net/**', route => route.abort())
  await page.goto('/pos-system-management/kitchen')
  await expect(page.locator('.kitchen-view article').first()).toBeVisible()
}

const line = (page, index) => page.locator('.kitchen-view article[data-order="1041"] li').nth(index)
const status = (page, index) => line(page, index).locator('.badge')
const step = (page, index) => line(page, index).locator('[data-action="advance-line"]')
const card = (page, number) => page.locator(`.kitchen-view article[data-order="${number}"]`)
const pressWithKeyboard = async (page, control) => {
  await control.focus()
  await page.keyboard.press('Enter')
}
const scrolled = page => page.evaluate(() => Math.max(window.scrollY, ...Array.from(document.querySelectorAll('*'), element => element.scrollTop)))
const missingIcons = page =>
  page.locator('.kitchen-view use').evaluateAll(uses => [...new Set(uses.map(use => use.getAttribute('href')).filter(href => !document.querySelector(href)))])

test('a line moves one step per press and the change is announced', async ({page}) => {
  await openKitchen(page)
  await expect(status(page, 0)).toHaveText('Pending')
  await step(page, 0).click()
  await expect(status(page, 0)).toHaveText('Preparing')
  await expect(page.locator('[data-kitchen-live]')).toHaveText('Kofta is now Preparing')
  await step(page, 0).click()
  await expect(status(page, 0)).toHaveText('Ready')
})

test('a line still moves one step per press after leaving and returning', async ({page}, info) => {
  test.skip(info.project.name !== 'desktop', 'moves between screens through the desktop sidebar')
  await openKitchen(page)
  await page.getByRole('button', {name: 'Reservations', exact: true}).click()
  await expect(page.locator('.reservations-view')).toBeVisible()
  await page.getByRole('button', {name: 'Kitchen Display', exact: true}).click()
  await step(page, 1).click()
  await expect(status(page, 1)).toHaveText('Preparing')
})

test('every icon is drawn, and the page names itself in English', async ({page}) => {
  await openKitchen(page)
  expect(await missingIcons(page)).toEqual([])
  await expect(page.locator('.kitchen-view [aria-current="page"]')).toHaveText('Kitchen Display')
  expect(await page.locator('.kitchen-view').innerText()).not.toMatch(/[\u0600-\u06FF]/)
  await expect(page.locator('.kitchen-view [data-action="auto-advance"]')).toHaveCount(0)
  await page.locator('.kitchen-view [data-action="sound"]').click()
  expect(await missingIcons(page)).toEqual([])
  await page.locator('.kitchen-view [data-filter="ready"]').click()
  await expect(page.locator('.kitchen-view article')).toHaveCount(0)
  expect(await missingIcons(page)).toEqual([])
})

test('choosing a filter from the keyboard keeps focus on it', async ({page}) => {
  await openKitchen(page)
  const ready = page.locator('.kitchen-view [data-filter="ready"]')
  await pressWithKeyboard(page, ready)
  await expect(ready).toHaveAttribute('aria-pressed', 'true')
  await expect(ready).toBeFocused()
})

test('the sound switch keeps keyboard focus', async ({page}) => {
  await openKitchen(page)
  const sound = page.locator('.kitchen-view [data-action="sound"]')
  await pressWithKeyboard(page, sound)
  await expect(sound).toHaveAttribute('aria-pressed', 'false')
  await expect(sound).toBeFocused()
})

test('a line button keeps focus until the line is ready, then its card takes it', async ({page}) => {
  await openKitchen(page)
  await pressWithKeyboard(page, step(page, 0))
  await expect(status(page, 0)).toHaveText('Preparing')
  await expect(step(page, 0)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(status(page, 0)).toHaveText('Ready')
  await expect(card(page, 1041)).toBeFocused()
})

test('marking a whole order ready or resetting it leaves focus on its card, never on the opposite button', async ({page}) => {
  await page.setViewportSize({width: 1280, height: 500})
  await openKitchen(page)
  await pressWithKeyboard(page, card(page, 1041).locator('[data-action="ready-order"]'))
  await expect(card(page, 1041)).toBeFocused()
  await expect(card(page, 1041)).toBeInViewport()
  await pressWithKeyboard(page, card(page, 1041).locator('[data-action="reset-order"]'))
  await expect(card(page, 1041)).toBeFocused()
})

test('focus moves to the chosen filter when the card leaves it', async ({page}) => {
  await openKitchen(page)
  const pending = page.locator('.kitchen-view [data-filter="pending"]')
  await pending.click()
  await pressWithKeyboard(page, card(page, 1041).locator('[data-action="ready-order"]'))
  await expect(card(page, 1041)).toHaveCount(0)
  await expect(pending).toBeFocused()
})

test('a pointer press neither scrolls after the card nor draws a focus ring', async ({page}) => {
  await page.setViewportSize({width: 1280, height: 500})
  await openKitchen(page)
  const ready = card(page, 1041).locator('[data-action="ready-order"]')
  await ready.scrollIntoViewIfNeeded()
  const before = await scrolled(page)
  await ready.click()
  await expect(card(page, 1041).locator('[data-action="reset-order"]')).toBeVisible()
  expect(await scrolled(page)).toBe(before)
  expect(await page.evaluate(() => document.activeElement.matches(':focus-visible'))).toBe(false)
})

test('the chosen filter stays readable', async ({page}) => {
  await openKitchen(page)
  const contrast = () =>
    page.locator('.kitchen-view [data-filter][aria-pressed="true"]').evaluate(button => {
      const context = document.createElement('canvas').getContext('2d', {willReadFrequently: true})
      const paint = color => {
        context.fillStyle = color
        context.fillRect(0, 0, 1, 1)
        const [red, green, blue] = [...context.getImageData(0, 0, 1, 1).data]
          .map(channel => channel / 255)
          .map(channel => (channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4))
        return 0.2126 * red + 0.7152 * green + 0.0722 * blue
      }
      paint(getComputedStyle(button.closest('.bg-surface')).backgroundColor)
      const behind = paint(getComputedStyle(button).backgroundColor)
      const text = paint(getComputedStyle(button).color)
      return (Math.max(text, behind) + 0.05) / (Math.min(text, behind) + 0.05)
    })
  await page.mouse.move(0, 0)
  expect(await contrast()).toBeGreaterThanOrEqual(4.5)
  await page.locator('.kitchen-view [data-filter="pending"]').click()
  await page.mouse.move(0, 0)
  await expect.poll(contrast).toBeGreaterThanOrEqual(4.5)
})
