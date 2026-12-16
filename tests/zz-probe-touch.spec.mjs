// TEMPORARY probe (remove with the trial branch): which touch press sets :active on Linux?
import {test} from '@playwright/test'

const variants = {
  tap: (cdp, x, y) => cdp.send('Input.synthesizeTapGesture', {x, y, duration: 2500, gestureSourceType: 'touch'}),
  'tap-count': (cdp, x, y) => cdp.send('Input.synthesizeTapGesture', {x, y, duration: 2500, tapCount: 1, gestureSourceType: 'touch'}),
  'emulate-mouse': async (cdp, x, y) => {
    await cdp.send('Input.emulateTouchFromMouseEvent', {type: 'mouseMoved', x, y, button: 'none'})
    await cdp.send('Input.emulateTouchFromMouseEvent', {type: 'mousePressed', x, y, button: 'left', clickCount: 1})
  },
  'raw-radius': (cdp, x, y) => cdp.send('Input.dispatchTouchEvent', {type: 'touchStart', touchPoints: [{x, y, id: 1, radiusX: 5, radiusY: 5, force: 1}]}),
  'raw-radius-move': async (cdp, x, y) => {
    const p = [{x, y, id: 1, radiusX: 5, radiusY: 5, force: 1}]
    await cdp.send('Input.dispatchTouchEvent', {type: 'touchStart', touchPoints: p})
    await cdp.send('Input.dispatchTouchEvent', {type: 'touchMove', touchPoints: [{...p[0], x: x + 1}]})
  },
}

for (const [name, press] of Object.entries(variants)) {
  test(`probe ${name}`, async ({page}) => {
    await page.goto('/system/profile')
    await page.locator('#profile-job-title').fill('Press check')
    const save = page.locator('#profile-profile-save')
    await save.scrollIntoViewIfNeeded()
    const box = await save.boundingBox()
    const x = box.x + box.width / 2
    const y = box.y + box.height / 2
    const cdp = await page.context().newCDPSession(page)
    let error = null
    const sent = press(cdp, x, y).catch(e => { error = e.message })
    const t0 = Date.now()
    let ms = null
    for (let i = 0; i < 60 && ms === null; i++) {
      if (await save.evaluate(el => el.matches(':active'))) ms = Date.now() - t0
      else await page.waitForTimeout(50)
    }
    await sent
    console.log(`PROBE ${name} activeAfterMs=${ms} error=${error}`)
  })
}
