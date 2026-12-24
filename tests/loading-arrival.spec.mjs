import {test, expect} from '@playwright/test'
import {blockJsDelivr} from './support/browser.mjs'
import {steadyFrameTimes} from './support/motion.mjs'

async function syncProjectRtl(page, info) {
  const wantsRtl = Boolean(info.project.use.rtl)
  const rtlToggle = page.getByLabel('Right-to-left (RTL)')
  if (wantsRtl !== (await rtlToggle.isChecked())) {
    await rtlToggle.evaluate((element, checked) => {
      element.checked = checked
      element.dispatchEvent(new Event('change', {bubbles: true}))
    }, wantsRtl)
  }
  if (wantsRtl) {
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
  } else {
    await expect(page.locator('html')).not.toHaveAttribute('dir', 'rtl')
  }
}

async function setSimulateLoading(page, enabled) {
  await page.getByLabel('Simulate loading').evaluate((control, checked) => {
    control.checked = checked
    control.dispatchEvent(new Event('change'))
  }, enabled)
}

async function chooseMotion(page, info, motion, reducedMotion = 'no-preference') {
  await page.emulateMedia({reducedMotion})
  if (motion === 'expressive') await steadyFrameTimes(page)
  await page.goto('/system/profile?section=appearance')
  await syncProjectRtl(page, info)
  const hideKit = page.getByRole('button', {name: 'Hide'})
  if (await hideKit.isVisible()) await hideKit.click()

  const names = {
    reduced: /^(?:Reduced motion|حركة أقل)/,
    full: /^(?:Full motion|حركة كاملة)/,
    expressive: /^(?:Expressive motion|حركة تعبيرية)/,
  }
  await page.getByRole('radio', {name: names[motion]}).check({force: true})
  const expected = motion === 'expressive' ? 'full' : motion
  await expect(page.locator('html')).toHaveAttribute('data-motion', expected)
  if (motion === 'expressive') {
    await expect(page.locator('html')).toHaveAttribute('data-motion-level', 'expressive')
  } else {
    await expect(page.locator('html')).not.toHaveAttribute('data-motion-level', 'expressive')
  }
}

async function openEditableInvoice(page, info) {
  await blockJsDelivr(page, 'npm/apexcharts**')
  await page.goto('/sales-systems-management/sales-invoices')
  await syncProjectRtl(page, info)
  await expect(page.getByTestId('skeleton-overlay')).toHaveCount(0)
  await page.getByRole('button', {name: /145/}).first().click()
  const modifyBtn = page.getByRole('button', {name: /^(?:Modify|تعديل)$/}).filter({visible: true}).first()
  await expect(modifyBtn).toBeVisible()
  await modifyBtn.click()
  const itemInput = page.getByPlaceholder(/^(?:Item|الصنف)$/).first()
  await itemInput.fill('Demo item')
}

test('busy Save button locks width, keeps spinner in Reduced, supports keyboard, and restores on success and failure', async ({page}, info) => {
  test.skip(!['desktop', 'mobile-touch', 'mobile-rtl'].includes(info.project.name), 'covered on desktop, phone touch, and phone RTL')
  await page.clock.install()
  await chooseMotion(page, info, 'reduced', 'no-preference')
  await openEditableInvoice(page, info)

  const saveBtn = page.getByRole('button', {name: /^(?:Save|Saving…|حفظ|جار الحفظ…)$/}).filter({visible: true}).first()
  const beforeWidth = Math.ceil((await saveBtn.boundingBox()).width)

  // Keyboard activation starts busy work; width stays locked and spinner keeps turning in Reduced.
  await page.clock.pauseAt(Date.now() + 60_000)
  await saveBtn.focus()
  await page.keyboard.press('Enter')
  await expect(saveBtn).toHaveAttribute('aria-busy', 'true')
  await expect(saveBtn).toHaveCSS('min-width', `${beforeWidth}px`)
  await expect(saveBtn.getByTestId('busy-spinner')).toHaveCSS('animation-name', 'spin')
  const busyWidth = Math.ceil((await saveBtn.boundingBox()).width)
  expect(busyWidth).toBeGreaterThanOrEqual(beforeWidth)

  // Complete successfully: record returns to read mode and no button stays busy.
  await page.clock.runFor(1500)
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0)
  const modifyBtn = page.getByRole('button', {name: /^(?:Modify|تعديل|You are already editing this invoice|أنت تعدّل هذه الفاتورة بالفعل)$/}).filter({visible: true}).first()
  await expect(modifyBtn).toBeVisible()

  // Simulate real failure: button restores cleanly, stays in edit mode, and shows error feedback.
  await modifyBtn.click()
  await page.getByPlaceholder(/^(?:Item|الصنف)$/).first().fill('Demo item 2')
  const failsim = page.getByLabel('Make the next action fail')
  await expect(failsim).toHaveCount(1)
  await failsim.evaluate(el => { el.checked = true })
  const retrySave = page.getByRole('button', {name: /^(?:Save|Saving…|حفظ|جار الحفظ…)$/}).filter({visible: true}).first()
  const beforeMinWidth = await retrySave.evaluate(el => getComputedStyle(el).minWidth)
  await retrySave.click()
  await expect(retrySave).toHaveAttribute('aria-busy', 'true')
  await page.clock.runFor(1500)
  await expect(retrySave).not.toHaveAttribute('aria-busy', 'true')
  await expect(retrySave).toBeVisible()
  await expect(retrySave).toHaveCSS('min-width', beforeMinWidth)
})

test('cancelling an in-flight Delete dialog restores cleanly without error or false completion', async ({page}, info) => {
  test.skip(info.project.name !== 'desktop', 'dialog cancellation contract check')
  await page.clock.install()
  await blockJsDelivr(page, 'npm/apexcharts**')
  await chooseMotion(page, info, 'full', 'reduce')
  await page.goto('/sales-systems-management/sales-invoices')
  await expect(page.getByTestId('skeleton-overlay')).toHaveCount(0)
  await page.getByRole('button', {name: /145/}).first().click()

  await page.clock.pauseAt(Date.now() + 60_000)
  await page.getByRole('button', {name: /^More actions$/}).filter({visible: true}).first().click()
  const deleteTrigger = page.getByRole('menuitem', {name: /^Delete$/}).or(page.getByRole('button', {name: /^Delete$/})).filter({visible: true}).first()
  await deleteTrigger.click()
  const dialog = page.getByRole('dialog').filter({visible: true}).first()
  await expect(dialog).toBeVisible()

  const confirmBtn = dialog.getByRole('button', {name: /^(?:Delete for good|Deleting…)$/}).first()
  await confirmBtn.click()
  await expect(confirmBtn).toHaveAttribute('aria-busy', 'true')

  // Close the dialog while deleting is still in flight.
  await dialog.getByRole('button', {name: /^(?:Close|Cancel|Keep it|×)$/i}).first().click()
  await expect(dialog).toBeHidden()
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0)

  // Advance past the original timer and ensure no toast or error message fires.
  await page.clock.runFor(2000)
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0)
  await expect(page.getByText(/Could not delete the invoice|Invoice 145 deleted/i)).toHaveCount(0)
})

test('skeleton overlay fades opacity out on exit across Full, Expressive, and Reduced (including OS reduce override)', async ({page}, info) => {
  test.skip(
    !['desktop', 'desktop-dark', 'desktop-high-contrast-light', 'desktop-high-contrast-dark', 'desktop-reduced-motion'].includes(info.project.name),
    'covered across desktop appearance variants'
  )
  const cases = info.project.name === 'desktop'
    ? [['reduced', 'no-preference', 100], ['full', 'reduce', 150], ['expressive', 'reduce', 150]]
    : info.project.name === 'desktop-reduced-motion'
      ? [['reduced', 'reduce', 100]]
      : [['expressive', 'no-preference', 150]]

  for (const [mode, osReduce, expectedDuration] of cases) {
    await chooseMotion(page, info, mode, osReduce)
    await setSimulateLoading(page, true)
    const overlay = page.getByTestId('skeleton-overlay').first()
    await expect(overlay).toBeVisible()
    const shape = page.getByTestId('skeleton-shape').first()
    if (mode === 'reduced') {
      await expect(shape).toHaveCSS('animation-name', 'none')
    }

    await setSimulateLoading(page, false)
    const timing = await overlay.evaluate(el => {
      const anim = el.getAnimations()[0]
      if (!anim) return null
      return {
        duration: anim.effect?.getComputedTiming().duration,
        keyframes: anim.effect?.getKeyframes().map(frame => frame.opacity),
      }
    })
    expect(timing).not.toBeNull()
    expect(timing.duration).toBe(expectedDuration)
    expect(timing.keyframes).toEqual(['1', '0'])

    await expect(page.getByTestId('skeleton-overlay')).toHaveCount(0)
    await expect(page.locator('[aria-busy="true"]')).toHaveCount(0)
  }
})

test('invoice statistics show final financial numbers immediately in Full and Expressive', async ({page}, info) => {
  test.skip(info.project.name !== 'desktop', 'single-mode contract check')
  await blockJsDelivr(page, 'npm/apexcharts**')
  for (const mode of ['full', 'expressive']) {
    await chooseMotion(page, info, mode, 'reduce')
    await page.clock.install()
    await page.goto('/sales-systems-management/sales-invoices')
    await page.clock.pauseAt(Date.now() + 100)
    const statValues = page.getByTestId('stat-value')
    const count = await statValues.count()
    expect(count).toBeGreaterThan(0)
    const texts = await statValues.allTextContents()
    expect(texts.some(t => /\d/.test(t))).toBe(true)
    for (const text of texts) {
      expect(text.trim()).not.toMatch(/^(?:EGP\s*)?0(?:\.00)?$/)
    }
    await page.clock.resume()
  }
})
