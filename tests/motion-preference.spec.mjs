import {test, expect} from '@playwright/test'

const choice = (page, value) => page.locator(`[data-appearance-motion="${value}"]`)
const resolved = page => page.locator('html')
const saved = page => page.evaluate(() => localStorage.getItem('skey-motion'))
const helper = page => choice(page, 'auto').locator('small:visible')

async function openAppearance(page, reducedMotion) {
  await page.emulateMedia({reducedMotion})
  await page.goto('/system/profile?section=appearance')
  if (await page.locator('#kit-hide').isVisible()) await page.locator('#kit-hide').click()
  expect(await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches)).toBe(reducedMotion === 'reduce')
}

test('an explicit motion choice wins on a device that asks for reduced motion, and survives a reload', async ({page}) => {
  await openAppearance(page, 'reduce')
  await expect(choice(page, 'auto')).toHaveAttribute('aria-checked', 'true')
  await expect(resolved(page)).toHaveAttribute('data-motion', 'reduced')
  await expect(helper(page)).toHaveText('Follows this device. Now: reduced motion.')

  for (const [value, motion] of [['full', 'full'], ['reduced', 'reduced'], ['auto', 'reduced'], ['expressive', 'full'], ['full', 'full']]) {
    await choice(page, value).click()
    await expect(choice(page, value)).toHaveAttribute('aria-checked', 'true')
    await expect(resolved(page)).toHaveAttribute('data-motion', motion)
    expect(await saved(page)).toBe(value)
    if (value === 'expressive') await expect(resolved(page)).toHaveAttribute('data-motion-level', 'expressive')
    else await expect(resolved(page)).not.toHaveAttribute('data-motion-level', 'expressive')
    await page.reload()
    await expect(choice(page, value)).toHaveAttribute('aria-checked', 'true')
    await expect(resolved(page)).toHaveAttribute('data-motion', motion)
    if (value === 'expressive') {
      await page.emulateMedia({reducedMotion: 'no-preference'})
      await expect(resolved(page)).toHaveAttribute('data-motion-level', 'expressive')
      await expect(resolved(page)).toHaveAttribute('data-motion', 'full')
      await page.emulateMedia({reducedMotion: 'reduce'})
      await expect(resolved(page)).toHaveAttribute('data-motion-level', 'expressive')
      await expect(resolved(page)).toHaveAttribute('data-motion', 'full')
    }
  }
})

test('Automatic follows a change of the device setting and the helper line says so', async ({page}) => {
  await openAppearance(page, 'no-preference')
  await expect(resolved(page)).toHaveAttribute('data-motion', 'full')
  await expect(helper(page)).toHaveText('Follows this device. Now: full motion.')
  await page.emulateMedia({reducedMotion: 'reduce'})
  await expect(resolved(page)).toHaveAttribute('data-motion', 'reduced')
  await expect(helper(page)).toHaveText('Follows this device. Now: reduced motion.')
})

test('the keyboard reaches the motion choices and changes each one', async ({page}) => {
  await openAppearance(page, 'reduce')
  await page.locator('[data-appearance-input-style][aria-checked="true"]').focus()
  await page.keyboard.press('Tab') // the Motion card's own header
  await page.keyboard.press('Tab')
  await expect(choice(page, 'auto')).toBeFocused()
  for (const [key, value] of [['ArrowRight', 'reduced'], ['ArrowRight', 'full'], ['ArrowRight', 'expressive'], ['ArrowRight', 'auto'], ['ArrowLeft', 'expressive']]) {
    await page.keyboard.press(key)
    await expect(choice(page, value)).toBeFocused()
    await expect(choice(page, value)).toHaveAttribute('aria-checked', 'true')
    expect(await saved(page)).toBe(value)
  }
  await expect(resolved(page)).toHaveAttribute('data-motion', 'full')
})

for (const [mode, device, duration] of [['reduced', 'no-preference', '0s'], ['full', 'reduce', '0.15s']]) {
  test(`${mode} motion sets the appearance switch thumb transition on a ${device} device`, async ({page}) => {
    await openAppearance(page, device)
    await choice(page, mode).click()
    const toggle = page.locator('#appearance-high-contrast')
    const checked = await toggle.isChecked()
    await toggle.press('Space')
    await expect(toggle).toBeChecked({checked: !checked})
    expect(await toggle.evaluate(input => getComputedStyle(input.nextElementSibling, '::before').transitionDuration)).toBe(duration)
  })
}

test('the motion setting reads in Arabic', async ({page}) => {
  await openAppearance(page, 'reduce')
  await page.locator('#rtl').evaluate(control => {
    control.checked = true
    control.dispatchEvent(new Event('change'))
  })
  await expect(page.getByRole('radiogroup', {name: 'الحركة', exact: true})).toBeVisible()
  await expect(page.locator('.appearance-group-motion .rec-card-hd')).toContainText('الحركة')
  await expect(choice(page, 'auto').locator('.t')).toHaveText('تلقائي')
  await expect(choice(page, 'reduced')).toHaveText('حركة أقل')
  await expect(choice(page, 'full')).toHaveText('حركة كاملة')
  await expect(choice(page, 'expressive')).toContainText('حركة تعبيرية')
  await expect(helper(page)).toHaveText('يتبع هذا الجهاز. الحالي: حركة أقل.')
})

test('the four motion cards sit in two columns on desktop and one on a phone', async ({page}, info) => {
  await openAppearance(page, 'reduce')
  const columns = await page.locator('.appearance-motion-grid').evaluate(grid => getComputedStyle(grid).gridTemplateColumns.split(' ').length)
  expect(columns).toBe(info.project.name.startsWith('mobile') ? 1 : 2)
})
