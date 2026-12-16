// TEMPORARY probe (remove with the trial branch): which touch press sets :active on Linux?
import {expect, test} from '@playwright/test'

test('touch press variants', async ({page}) => {
  await page.goto('/system/profile')
  await page.locator('#profile-job-title').fill('Press check')
  const save = page.locator('#profile-profile-save')
  await save.scrollIntoViewIfNeeded()
  const box = await save.boundingBox()
  const x = box.x + box.width / 2
  const y = box.y + box.height / 2
  const active = () => save.evaluate(el => el.matches(':active'))
  const cdp = await page.context().newCDPSession(page)
  const out = {box: {x, y}}

  const tapFor = async (name, params) => {
    const p = cdp.send('Input.synthesizeTapGesture', params).then(() => 'done', e => `error: ${e.message}`)
    let seen = false
    for (let i = 0; i < 20 && !seen; i++) {
      seen = await active()
      if (!seen) await page.waitForTimeout(100)
    }
    out[name] = {active: seen, settled: await Promise.race([p, new Promise(r => setTimeout(() => r('pending'), 50))])}
    await p
  }
  await tapFor('tap2000-touch', {x, y, duration: 2000, gestureSourceType: 'touch'})
  await tapFor('tap2000-default', {x, y, duration: 2000})
  await tapFor('tap2000-mouse', {x, y, duration: 2000, gestureSourceType: 'mouse'})

  for (const [name, points] of [['raw-touch', [{x, y}]], ['raw-touch-radius', [{x, y, radiusX: 5, radiusY: 5, force: 1, id: 1}]]]) {
    await cdp.send('Input.dispatchTouchEvent', {type: 'touchStart', touchPoints: points})
    let seen = false
    for (let i = 0; i < 10 && !seen; i++) {
      seen = await active()
      if (!seen) await page.waitForTimeout(100)
    }
    out[name] = {active: seen}
    await cdp.send('Input.dispatchTouchEvent', {type: 'touchEnd', touchPoints: []})
  }
  console.log('PROBE ' + JSON.stringify(out))
  expect(true).toBe(true)
})
