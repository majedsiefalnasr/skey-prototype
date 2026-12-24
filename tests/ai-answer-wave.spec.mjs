// The Expressive completion wave for a finished AI answer (#238): one wave on the
// answer bubble, after the last character, without moving the thread.
import {test, expect} from '@playwright/test'
import {PATH_BY_VIEW} from '../concepts/app/core/routes.js'
import {steadyFrameTimes} from './support/motion.mjs'

// A busy machine must not switch Expressive off mid-test.
test.beforeEach(({page}) => steadyFrameTimes(page))

test.use({reducedMotion: 'no-preference'})

async function openAssistant(page, preference, rtl = false) {
  await page.addInitScript(value => localStorage.setItem('skey-motion', value), preference)
  await page.addInitScript(() => { Math.random = () => 0 })
  await page.goto(PATH_BY_VIEW['customers-list'])
  if (rtl) await page.locator('#rtl').evaluate(element => { element.checked = true; element.dispatchEvent(new Event('change', {bubbles: true})) })
  await page.locator('.gtop .ai-btn').click()
  await expect(page.locator('#aiscrim')).toHaveClass(/open/)
  // Record every wave layer, whether or not it is still in the page later.
  await page.evaluate(() => {
    window.waves = []
    window.maxActive = 0
    new MutationObserver(records => {
      for (const record of records) for (const node of record.addedNodes) {
        if (!(node instanceof Element) || !node.matches('.completion-wave')) continue
        const bubble = node.closest('.ai-msg.bot')
        window.waves.push({
          inBubble: Boolean(bubble),
          hidden: node.getAttribute('aria-hidden'),
          // The wave must start only once the whole answer is on screen.
          fullText: bubble?.textContent.length ?? 0,
        })
      }
      window.maxActive = Math.max(window.maxActive, document.querySelectorAll('#ai-thread .completion-wave').length)
    }).observe(document.querySelector('#ai-thread'), {childList: true, subtree: true})
  })
}

const ask = (page, name) => page.getByRole('button', {name, exact: true}).click()
const answers = page => page.locator('#ai-thread .ai-msg.bot:not(.ai-thinking)')
// The answer types out on timers, which a busy machine stretches well past 5s.
const waveCount = (page, count) => expect.poll(() => page.evaluate(() => window.waves.length), {timeout: 15_000}).toBe(count)

test('Expressive: a completed answer plays one wave on its bubble without moving the thread', async ({page}, info) => {
  await openAssistant(page, 'expressive', Boolean(info.project.use.rtl))
  await ask(page, 'Why can\'t I modify this invoice?')
  const bubble = answers(page).first()
  await expect(bubble).toBeVisible()
  await waveCount(page, 1)
  const wave = await page.evaluate(() => window.waves[0])
  expect(wave.inBubble).toBe(true)
  expect(wave.hidden).toBe('true')
  const finalText = await bubble.textContent()
  expect(wave.fullText).toBe(finalText.length)
  const before = await page.locator('#ai-thread').evaluate(el => ({top: el.parentElement.scrollTop, height: el.scrollHeight}))
  const box = await bubble.boundingBox()
  await page.waitForTimeout(800)
  expect(await page.locator('#ai-thread').evaluate(el => ({top: el.parentElement.scrollTop, height: el.scrollHeight}))).toEqual(before)
  expect(await bubble.boundingBox()).toEqual(box)
  expect(await page.evaluate(() => window.waves.length)).toBe(1)
  await expect(page.locator('#ai-thread .completion-wave')).toHaveCount(0)
})

for (const preference of ['full', 'reduced', 'auto']) {
  test(`${preference}: a completed answer plays no wave`, async ({page}, info) => {
    await openAssistant(page, preference, Boolean(info.project.use.rtl))
    await ask(page, 'Summarize this invoice')
    await expect(answers(page).first()).toContainText('Undo the posting first')
    await page.waitForTimeout(600)
    expect(await page.evaluate(() => window.waves.length)).toBe(0)
  })
}

test('Expressive: closing the assistant while an answer is still typing plays no wave', async ({page}, info) => {
  await openAssistant(page, 'expressive', Boolean(info.project.use.rtl))
  await ask(page, 'Summarize this invoice')
  await expect(answers(page).first()).toBeVisible()
  await page.keyboard.press('Escape')
  await expect.poll(() => page.locator('#aiscrim').evaluate(element => element.classList.contains('open'))).toBe(false)
  await expect(answers(page).first()).not.toContainText('Undo the posting first')
  await page.waitForTimeout(600)
  expect(await page.evaluate(() => window.waves.length)).toBe(0)
})

test('Expressive: closing after completion cancels the active wave', async ({page}, info) => {
  await openAssistant(page, 'expressive', Boolean(info.project.use.rtl))
  await ask(page, 'Summarize this invoice')
  await waveCount(page, 1)
  await page.keyboard.press('Escape')
  await expect(page.locator('#ai-thread .completion-wave')).toHaveCount(0)
  await expect(page.locator('.gtop .ai-btn')).toBeFocused()
})

test('Expressive: automatic fallback suppresses a later wave', async ({page}, info) => {
  test.skip(info.project.name !== 'desktop', 'Frame-gap fallback is not dependent on viewport')
  await openAssistant(page, 'expressive', Boolean(info.project.use.rtl))
  await ask(page, 'Summarize this invoice')
  await page.evaluate(() => {
    const request = window.requestAnimationFrame.bind(window)
    let frame = 0
    window.requestAnimationFrame = callback => request(time => callback(time + 60 * ++frame))
  })
  await expect(page.locator('html')).not.toHaveAttribute('data-motion-level', 'expressive')
  await page.waitForTimeout(1600)
  expect(await page.evaluate(() => window.waves.length)).toBe(0)
})

test('Expressive: keyboard submission keeps focus through completion', async ({page}, info) => {
  await openAssistant(page, 'expressive', Boolean(info.project.use.rtl))
  const input = page.locator('#ai-input')
  await input.fill('Summarize this invoice')
  await input.press('Enter')
  await expect(input).toBeFocused()
  await waveCount(page, 1)
  await expect(page.locator('#ai-input')).toBeFocused()
})

test('Expressive: rapid questions give one wave per completed answer and never overlap', async ({page}, info) => {
  await openAssistant(page, 'expressive', Boolean(info.project.use.rtl))
  await ask(page, 'Summarize this invoice')
  await ask(page, 'What changed since it was posted?')
  await expect(answers(page)).toHaveCount(2)
  await expect(answers(page).nth(0)).toContainText('Undo the posting first')
  await expect(answers(page).nth(1)).toContainText('posted invoices can\'t be edited directly')
  await waveCount(page, 2)
  expect(await page.evaluate(() => window.maxActive)).toBe(1)
  await expect(page.locator('#ai-thread .completion-wave')).toHaveCount(0)
})

test.describe('OS reduced motion', () => {
  test.use({reducedMotion: 'reduce'})
  test('automatic reduced motion does not play the wave', async ({page}, info) => {
    await openAssistant(page, 'auto', Boolean(info.project.use.rtl))
    await ask(page, 'Summarize this invoice')
    await expect(answers(page).first()).toContainText('Undo the posting first')
    expect(await page.evaluate(() => window.waves.length)).toBe(0)
  })
})
