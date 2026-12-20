// The Expressive completion wave for a finished AI answer (#238): one wave on the
// answer bubble, after the last character, without moving the thread.
import {test, expect} from '@playwright/test'
import {PATH_BY_VIEW} from '../concepts/app/core/routes.js'

test.use({reducedMotion: 'no-preference'})
test.beforeEach(({}, info) => {
  test.skip(!['desktop', 'mobile-touch'].includes(info.project.name), 'Checked at one desktop and one phone width')
})

async function openAssistant(page, preference) {
  await page.addInitScript(value => localStorage.setItem('skey-motion', value), preference)
  await page.goto(PATH_BY_VIEW['customers-list'])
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
          expected: Number(bubble?.dataset.answerLength ?? -1),
        })
      }
      window.maxActive = Math.max(window.maxActive, document.querySelectorAll('#ai-thread .completion-wave').length)
    }).observe(document.querySelector('#ai-thread'), {childList: true, subtree: true})
  })
}

const ask = (page, name) => page.getByRole('button', {name, exact: true}).click()
const answers = page => page.locator('#ai-thread .ai-msg.bot:not(.ai-thinking)')

test('Expressive: a completed answer plays one wave on its bubble without moving the thread', async ({page}) => {
  await openAssistant(page, 'expressive')
  await ask(page, 'Why can\'t I modify this invoice?')
  const bubble = answers(page).first()
  await expect(bubble).toContainText('Undo the posting')
  await expect.poll(() => page.evaluate(() => window.waves.length)).toBe(1)
  const wave = await page.evaluate(() => window.waves[0])
  expect(wave.inBubble).toBe(true)
  expect(wave.hidden).toBe('true')
  const answerText = await bubble.evaluate(el => el.dataset.answerComplete)
  expect(answerText).toBe('true')
  const before = await page.locator('#ai-thread').evaluate(el => ({top: el.parentElement.scrollTop, height: el.scrollHeight}))
  const box = await bubble.boundingBox()
  await page.waitForTimeout(1200)
  expect(await page.locator('#ai-thread').evaluate(el => ({top: el.parentElement.scrollTop, height: el.scrollHeight}))).toEqual(before)
  expect(await bubble.boundingBox()).toEqual(box)
  expect(await page.evaluate(() => window.waves.length)).toBe(1)
  await expect(page.locator('#ai-thread .completion-wave')).toHaveCount(0)
})

for (const preference of ['full', 'reduced', 'auto']) {
  test(`${preference}: a completed answer plays no wave`, async ({page}) => {
    await openAssistant(page, preference)
    await ask(page, 'Summarize this invoice')
    await expect(answers(page).first()).toContainText('Undo the posting first')
    await page.waitForTimeout(600)
    expect(await page.evaluate(() => window.waves.length)).toBe(0)
  })
}

test('Expressive: closing the assistant while an answer is still typing plays no wave', async ({page}) => {
  await openAssistant(page, 'expressive')
  await ask(page, 'Summarize this invoice')
  await expect(answers(page).first()).toBeVisible()
  await page.keyboard.press('Escape')
  await expect.poll(() => page.locator('#aiscrim').evaluate(element => element.classList.contains('open'))).toBe(false)
  await expect(answers(page).first()).not.toHaveAttribute('data-answer-complete', 'true')
  await page.waitForTimeout(600)
  expect(await page.evaluate(() => window.waves.length)).toBe(0)
})

test('Expressive: rapid questions give one wave per completed answer and never overlap', async ({page}) => {
  await openAssistant(page, 'expressive')
  await ask(page, 'Summarize this invoice')
  await ask(page, 'What changed since it was posted?')
  await expect(answers(page)).toHaveCount(2)
  await expect(answers(page).nth(1)).toHaveAttribute('data-answer-complete', 'true')
  await expect.poll(() => page.evaluate(() => window.waves.length)).toBe(2)
  expect(await page.evaluate(() => window.maxActive)).toBe(1)
  await expect(page.locator('#ai-thread .completion-wave')).toHaveCount(0)
})
