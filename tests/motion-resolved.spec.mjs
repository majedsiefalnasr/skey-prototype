import {test, expect} from '@playwright/test'
import {chartURL, readChart} from '../scripts/cache-chart.mjs'
import {openListChart} from './support/browser.mjs'

// What moves follows the resolved preference (`<html data-motion>`), not the device query.

test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop', 'behaviour is the same in every appearance'))

/** Saves `motion` through the appearance settings on a device that reports `reducedMotion`. */
async function choose(page, reducedMotion, motion) {
  await page.emulateMedia({reducedMotion})
  await page.goto('/system/profile?section=appearance')
  if (await page.locator('#kit-hide').isVisible()) await page.locator('#kit-hide').click()
  await page.locator(`[data-appearance-motion="${motion}"]`).click()
  await expect(page.locator('html')).toHaveAttribute('data-motion', motion)
}

async function showSkeleton(page) {
  await page.locator('#simulate-loading').evaluate(control => {
    control.checked = true
    control.dispatchEvent(new Event('change'))
  })
  return page.locator('.skeleton-shape[class*="skeleton-shimmer"]').first()
}

async function askAssistant(page) {
  await page.locator('button.ai-btn:visible').first().click()
  await page.clock.pauseAt(Date.now() + 60_000) // keep the thinking dots on screen
  await page.locator('#ai-input').fill('Summarize sales')
  await page.locator('#ai-input').press('Enter')
  return page.locator('.ai-thinking .ai-dots > i').first()
}

for (const [device, motion, moves] of [['reduce', 'full', true], ['no-preference', 'reduced', false]]) {
  const still = expect => (moves ? expect.not : expect)

  test(`${motion} motion decides the launchpad tiles and skeleton on a ${device} device`, async ({page}) => {
    await choose(page, device, motion)
    await still(expect(await showSkeleton(page))).toHaveCSS('animation-name', 'none')
    await page.goto('/')
    await still(expect(page.locator('.lp-tile').first())).toHaveCSS('animation-name', 'none')
  })

  test(`${motion} motion decides whether invoice chart bars animate on a ${device} device`, async ({page}) => {
    const body = await readChart()
    await page.route(chartURL, route => route.fulfill({
      body,
      contentType: 'application/javascript',
      headers: {'access-control-allow-origin': '*'},
    }))
    await choose(page, device, motion)
    await page.goto('/sales-systems-management/sales-invoices')
    const barShapes = page.evaluate(() => new Promise(resolve => {
      const shapes = new Set()
      let started = false
      let frames = 0
      function sample() {
        const bars = [...document.querySelectorAll('.apexcharts-bar-series path.apexcharts-bar-area')]
        if (bars.length) {
          started = true
          shapes.add(bars.map(bar => bar.getAttribute('d')).join('|'))
          frames += 1
        }
        if (started && frames >= 30) resolve(shapes.size)
        else requestAnimationFrame(sample)
      }
      requestAnimationFrame(sample)
    }))
    await openListChart(page)
    await expect(page.locator('.apexcharts-bar-area').first()).toBeVisible()
    expect((await barShapes) > 1).toBe(moves)
  })

  test(`${motion} motion controls the guided tour on a ${device} device`, async ({page}) => {
    await choose(page, device, motion)
    await page.goto('/sales-systems-management/sales-invoices?tour=list')
    const overlay = page.locator('.driver-overlay')
    await expect(page.locator('.driver-popover')).toBeVisible()
    await expect(overlay).toHaveCSS('animation-name', moves ? 'animate-fade-in' : 'none')
  })

  test(`${motion} motion decides the assistant's thinking dots on a ${device} device`, async ({page}) => {
    await page.clock.install()
    await choose(page, device, motion)
    await still(expect(await askAssistant(page))).toHaveCSS('animation-name', 'none')
  })
}

test('the tour keeps its popover when motion becomes reduced during a step transition', async ({page}) => {
  await page.clock.install()
  await page.emulateMedia({reducedMotion: 'no-preference'})
  await page.goto('/sales-systems-management/sales-invoices?tour=list')
  const popover = page.locator('.driver-popover')
  await expect(popover).toContainText('Search this list')
  // Finish step 1's highlight, then hold the clock so step 2 stays mid-transition.
  await page.clock.pauseAt(await page.evaluate(() => Date.now()) + 1000)
  await page.locator('.driver-popover-next-btn').evaluate(button => button.click())
  await expect(popover).toHaveCSS('display', 'none')
  await page.emulateMedia({reducedMotion: 'reduce'})
  await expect(page.locator('html')).toHaveAttribute('data-motion', 'reduced')
  await page.clock.resume()
  await expect(popover).toBeVisible()
  await expect(popover).toContainText('Open a record')
  await page.locator('.driver-popover-next-btn').click()
  await expect(page.locator('.driver-popover')).toContainText('Page through results')
})

test('the busy spinner keeps turning in reduced motion', async ({page}) => {
  await page.clock.install()
  await page.route('https://cdn.jsdelivr.net/npm/apexcharts**', route => route.abort())
  await choose(page, 'no-preference', 'reduced')
  await page.goto('/sales-systems-management/sales-invoices')
  await page.locator('[data-list-open-record="145"]').first().click()
  await page.locator('[data-act="Modify"]:visible').first().click()
  await page.locator('#items-body .items-code').first().fill('Demo item')
  await page.clock.pauseAt(Date.now() + 60_000) // keep the button busy
  await page.locator('[data-act="Save"]:visible').first().click()
  await expect(page.locator('[aria-busy="true"] svg.spin')).toHaveCSS('animation-name', 'spin')
})

test('the assistant face follows a change of motion while the page is open', async ({page}) => {
  await choose(page, 'reduce', 'full')
  const face = page.locator('button.ai-btn:visible').first()
  const approach = async () => {
    const box = await face.boundingBox()
    await page.mouse.move(0, box.y + 400)
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  }
  await approach()
  await expect(face).toHaveAttribute('data-near')

  await page.locator('[data-appearance-motion="reduced"]').click()
  await approach()
  await expect(face).not.toHaveAttribute('data-near')
})

test('pressing the assistant button does not scale it in reduced motion', async ({page}) => {
  await choose(page, 'no-preference', 'reduced')
  const button = page.locator('button.ai-btn:visible').first()
  await button.hover()
  await page.mouse.down()
  try {
    await expect(button).toHaveCSS('transform', 'none')
  } finally {
    await page.mouse.up()
  }
})
