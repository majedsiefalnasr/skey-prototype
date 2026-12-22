import {test, expect} from '@playwright/test'
import {boot, openSurface, settle} from './support/browser.mjs'
const BASE = process.env.PARITY_URL ?? 'http://127.0.0.1:4173'
const localized = (english, arabic) => test.info().project.use.rtl ? arabic : english
const tip = page => page.getByRole('note').filter({has: dismissButton(page)})
const dialog = page => page.getByRole('dialog', {name: localized('Turn off ProTips everywhere?', 'هل تريد إيقاف النصائح في كل مكان؟')})
const dismissButton = page => page.getByRole('button', {name: /^(Dismiss tip|إغلاق النصيحة)$/})
const tipsSwitch = page => page.getByRole('switch', {name: localized('Contextual tips', 'نصائح حسب السياق')})
const skipConfirmation = page => page.getByRole('switch', {name: localized("Don't ask again", 'لا تسألني مرة أخرى')})

const expressiveCopy = 'Try Expressive motion in Profile to add more movement to screens.'

async function openInvoiceList(page) {
  await page.goto(`${BASE}/sales-systems-management/sales-invoices`)
  await settle(page)
}

async function openProfileAppearance(page) {
  await page.getByRole('button', {name: localized('Account', 'الحساب'), exact: true}).first().click()
  await page.getByRole('menuitem', {name: localized('Appearance', 'المظهر')}).click()
  await settle(page)
}

async function goToProfileAppearance(page) {
  await page.goto(`${BASE}/system/profile?section=appearance`)
  await settle(page)
  await openProfileAppearance(page)
}

async function switchNotesView(page, next, nextArabic) {
  await page.getByTestId('view-menu-summary').click()
  await page.getByRole('menuitemradio', {name: localized(next, nextArabic)}).click()
}

async function openSidebarItem(page, appLabel, itemLabel) {
  await page.getByRole('button', {name: appLabel, exact: true}).first().click()
  await page.mouse.move(700, 300)
  const item = page.getByRole('button', {name: itemLabel, exact: true}).last()
  await expect(item).toBeVisible()
  await item.click()
  await settle(page)
}

test.describe('contextual ProTips (#220)', () => {
  test('a dismissed tip rotates to a new tip on the next visit and keeps ProTips on', async ({page}) => {
    await boot(page, BASE)
    await openSurface(page, 'list')
    await settle(page)
    await expect(tip(page)).toHaveCount(1)
    const first = await tip(page).innerText()
    await dismissButton(page).click()
    await expect(tip(page)).toHaveCount(0)
    await expect(dialog(page)).toBeVisible()
    await dialog(page).getByRole('button', {name: localized('Keep ProTips', 'الإبقاء على النصائح')}).click()
    await expect(dialog(page)).toHaveCount(0)
    await page.reload()
    await settle(page)
    await openSurface(page, 'list')
    await settle(page)
    await expect(tip(page)).toHaveCount(1)
    await expect(tip(page)).not.toHaveText(first)
  })

  test('turning ProTips off everywhere persists, and Profile shows them again', async ({page}) => {
    await boot(page, BASE)
    await openSurface(page, 'list')
    await settle(page)
    await expect(tip(page)).toHaveCount(1)
    await dismissButton(page).click()
    await expect(dialog(page)).toBeVisible()
    await expect(dialog(page).getByRole('heading', {name: localized('Turn off ProTips everywhere?', 'هل تريد إيقاف النصائح في كل مكان؟')})).toBeVisible()
    await skipConfirmation(page).check({force: true})
    await dialog(page).getByRole('button', {name: localized('Turn off ProTips', 'إيقاف النصائح')}).click()
    await expect(dialog(page)).toHaveCount(0)
    await page.reload()
    await settle(page)
    await openInvoiceList(page)
    await expect(tip(page)).toHaveCount(0)
    await openProfileAppearance(page)
    await expect(page.getByText(localized('ProTips', 'النصائح'), {exact: true})).toBeVisible()
    const settingsSwitch = tipsSwitch(page)
    await expect(settingsSwitch).not.toBeChecked()
    await settingsSwitch.check({force: true})
    await openInvoiceList(page)
    await expect(tip(page)).toHaveCount(1)
    await goToProfileAppearance(page)
    await expect(settingsSwitch).toBeChecked()
    await settingsSwitch.uncheck({force: true})
    await openInvoiceList(page)
    await expect(tip(page)).toHaveCount(0)
    await goToProfileAppearance(page)
    await expect(settingsSwitch).not.toBeChecked()
    await page.getByRole('button', {name: localized('Show tips again', 'إظهار النصائح مرة أخرى')}).click()
    await expect(settingsSwitch).toBeChecked()
    await expect(page.getByText(localized('ProTips are on again.', 'تم تشغيل النصائح مرة أخرى.'))).toBeVisible()
    await openInvoiceList(page)
    await expect(tip(page)).toHaveCount(1)
    await dismissButton(page).click()
    await expect(tip(page)).toHaveCount(0)
    await expect(dialog(page)).toHaveCount(0)
  })

  test('"Don\'t ask again" keeps ProTips on and returns keyboard focus on later dismissals', async ({page}) => {
    test.skip(test.info().project.use.hasTouch, 'Keyboard surface')
    await boot(page, BASE)
    await openSurface(page, 'list')
    await settle(page)
    await dismissButton(page).click()
    await expect(dialog(page)).toBeVisible()
    await skipConfirmation(page).check({force: true})
    await dialog(page).getByRole('button', {name: localized('Keep ProTips', 'الإبقاء على النصائح')}).click()
    await expect(dialog(page)).toHaveCount(0)
    await page.reload()
    await settle(page)
    await openSurface(page, 'list')
    await settle(page)
    await expect(tip(page)).toHaveCount(1)
    await dismissButton(page).focus()
    await page.keyboard.press('Enter')
    await expect(tip(page)).toHaveCount(0)
    await expect(dialog(page)).toHaveCount(0)
    await expect(page.getByRole('searchbox').first()).toBeFocused()
  })

  test('Profile syncs the ProTips switch after the opt-out dialog during SPA navigation', async ({page}) => {
    test.skip(test.info().project.use.hasTouch || test.info().project.use.rtl, 'Desktop shell navigation')
    await boot(page, BASE)
    await openSurface(page, 'list')
    await settle(page)
    await openProfileAppearance(page)
    const settingsSwitch = tipsSwitch(page)
    await expect(settingsSwitch).toBeChecked()
    await openSidebarItem(page, 'Sales Systems Management', 'Sales Invoice')
    await expect(tip(page)).toHaveCount(1)
    await dismissButton(page).click()
    await dialog(page).getByRole('button', {name: localized('Turn off ProTips', 'إيقاف النصائح')}).click()
    await expect(dialog(page)).toHaveCount(0)
    await openProfileAppearance(page)
    await expect(settingsSwitch).not.toBeChecked()
  })

  test('an empty list tips the visible create control without inventing a shortcut', async ({page}) => {
    test.skip(test.info().project.use.hasTouch || test.info().project.use.rtl, 'English keyboard surface')
    await page.addInitScript(() => localStorage.setItem('skey-protips-seen', JSON.stringify(['expressive'])))
    await boot(page, BASE)
    await openSurface(page, 'list')
    await settle(page)
    await page.getByRole('searchbox').first().fill('zzz-no-match')
    await expect(tip(page)).toContainText('Use Add to create a new one.')
    await expect(tip(page).locator('kbd')).toHaveCount(0)
  })

  test('filtering to empty and back keeps the visit tip and any dismissal intact', async ({page}) => {
    test.skip(test.info().project.use.hasTouch || test.info().project.use.rtl, 'Desktop English list filter')
    await page.addInitScript(() => localStorage.setItem('skey-protips-seen', JSON.stringify(['expressive'])))
    await boot(page, BASE)
    await openSurface(page, 'list')
    await settle(page)
    const search = page.getByRole('searchbox').first()
    const first = await tip(page).innerText()
    await search.fill('zzz-no-match')
    await expect(tip(page)).toContainText('Use Add to create a new one.')
    await search.fill('')
    await expect(tip(page)).toHaveText(first)
    await dismissButton(page).click()
    await dialog(page).getByRole('button', {name: 'Keep ProTips'}).click()
    await expect(tip(page)).toHaveCount(0)
    await search.fill('zzz-no-match')
    await expect(tip(page)).toHaveCount(0)
    await search.fill('')
    await expect(tip(page)).toHaveCount(0)
  })

  for (const [label, surface] of [['Customers', 'customers-list'], ['Geographical Structure', 'geo-list']]) {
    test(`${label} list shows a ProTip`, async ({page}) => {
      await boot(page, BASE)
      await openSurface(page, surface)
      await settle(page)
      await expect(tip(page)).toBeVisible()
    })
  }

  test('People list shows a ProTip', async ({page}) => {
    await boot(page, BASE)
    await page.goto(`${BASE}/help-screens/people-data`)
    await settle(page)
    await expect(tip(page)).toBeVisible()
  })

  test('Notes keep one visit tip while switching between List and Kanban', async ({page}) => {
    await boot(page, BASE)
    await page.goto(`${BASE}/help-screens/notes`)
    await settle(page)
    await expect(tip(page)).toHaveCount(0)
    await switchNotesView(page, 'List view', 'عرض القائمة')
    await expect(tip(page)).toBeVisible()
    const first = await tip(page).innerText()
    await switchNotesView(page, 'Kanban', 'كانبان')
    await expect(tip(page)).toHaveCount(0)
    await switchNotesView(page, 'List view', 'عرض القائمة')
    await expect(tip(page)).toHaveText(first)
    await dismissButton(page).click()
    await expect(dialog(page)).toBeVisible()
    await dialog(page).getByRole('button', {name: localized('Keep ProTips', 'الإبقاء على النصائح')}).click()
    await expect(dialog(page)).toHaveCount(0)
    await switchNotesView(page, 'Kanban', 'كانبان')
    await switchNotesView(page, 'List view', 'عرض القائمة')
    await expect(tip(page)).toHaveCount(0)
  })

  test('an empty Sales Invoice Kanban names the visible create control', async ({page}) => {
    await page.addInitScript(() => localStorage.setItem('skey-protips-seen', JSON.stringify(['expressive'])))
    await boot(page, BASE)
    await openSurface(page, 'list')
    await page.getByTestId('list-view-summary').click()
    await page.getByRole('menuitemradio', {name: localized('Kanban view', 'عرض كانبان')}).click()
    await settle(page)
    await page.getByRole('searchbox').first().fill('zzz-no-match')
    const isTouch = test.info().project.use.hasTouch
    const expectedCopy = isTouch
      ? localized('Tap Add to create a new one.', 'اضغط إضافة لإنشاء عنصر جديد.')
      : localized('Use Add to create a new one.', 'استخدم إضافة لإنشاء عنصر جديد.')
    await expect(tip(page)).toContainText(expectedCopy)
    await expect(tip(page).locator('kbd')).toHaveCount(0)
  })

  test('touch names the record control on data-list tables without showing key chords', async ({page}) => {
    test.skip(!test.info().project.use.hasTouch, 'Touch surface')
    await boot(page, BASE)
    await openSurface(page, 'list')
    await settle(page)
    await expect(tip(page)).toContainText(localized('Tap the record link to open it.', 'اضغط على رابط السجل لفتحه.'))
    await expect(tip(page).locator('kbd')).toHaveCount(0)
    await expect(dismissButton(page)).toBeVisible()
    await expect(dismissButton(page)).toHaveCSS('opacity', '1')
    await dismissButton(page).click()
    await expect(dialog(page)).toBeVisible()
  })

  test('touch names a visible notification control instead of implying the entire row opens', async ({page}) => {
    test.skip(!test.info().project.use.hasTouch, 'Touch surface')
    await boot(page, BASE)
    await page.goto(`${BASE}/help-screens/notifications`)
    await settle(page)
    await expect(tip(page)).toContainText(localized('Tap the record link to open it.', 'اضغط على رابط السجل لفتحه.'))
    await expect(tip(page).locator('kbd')).toHaveCount(0)
  })

  test('a touch empty state names its create control and has an always-visible close button', async ({page}) => {
    test.skip(!test.info().project.use.hasTouch, 'Touch surface')
    await boot(page, BASE)
    await openSurface(page, 'list')
    await settle(page)
    await page.getByRole('searchbox').first().fill('zzz-no-match')
    await expect(tip(page)).toContainText(localized('Tap Add to create a new one.', 'اضغط إضافة لإنشاء عنصر جديد.'))
    await expect(tip(page).locator('kbd')).toHaveCount(0)
    await expect(dismissButton(page)).toHaveCSS('opacity', '1')
  })

  test('switching to Arabic RTL re-renders the tip and keeps the key chord Latin and left to right', async ({page}) => {
    test.skip(test.info().project.use.hasTouch || test.info().project.use.rtl, 'Desktop English project')
    await page.addInitScript(() => localStorage.setItem('skey-protips-seen', JSON.stringify(['expressive'])))
    await boot(page, BASE)
    await openSurface(page, 'list')
    await settle(page)
    await expect(tip(page)).toContainText('Press')
    await page.locator('#rtl').evaluate(el => {
      el.checked = true
      el.dispatchEvent(new Event('change', {bubbles: true}))
    })
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
    await expect(tip(page)).toHaveCount(1)
    const chord = tip(page).locator('kbd').first()
    await expect(chord).toHaveAttribute('dir', 'ltr')
    const chordText = await chord.innerText()
    await expect(tip(page)).toContainText(chordText)
    await expect(tip(page)).toContainText('اضغط')
  })

  test('keyboard users can reveal the close control and close the opt-out dialog with Escape', async ({page}) => {
    test.skip(test.info().project.use.hasTouch, 'Keyboard surface')
    await boot(page, BASE)
    await openSurface(page, 'list')
    await settle(page)
    await page.keyboard.press('Tab')
    await dismissButton(page).focus()
    await page.keyboard.press('Shift+Tab')
    await page.keyboard.press('Tab')
    await expect(dismissButton(page)).toBeFocused()
    await expect(dismissButton(page)).toHaveCSS('opacity', '1')
    await page.keyboard.press('Enter')
    await expect(dialog(page)).toBeVisible()
    await expect.poll(() => page.evaluate(() => Boolean(document.activeElement?.closest('[role="dialog"]')))).toBe(true)
    await page.keyboard.press('Escape')
    await expect(dialog(page)).toHaveCount(0)
    await expect(page.getByRole('searchbox').first()).toBeFocused()
  })

  test('forced-colors keeps the dismiss control visible', async ({page}) => {
    await boot(page, BASE)
    await openSurface(page, 'list')
    await settle(page)
    await page.emulateMedia({forcedColors: 'active'})
    await expect(dismissButton(page)).toBeVisible()
    await expect(dismissButton(page)).toHaveCSS('opacity', '1')
  })

  test('the one-time Expressive tip is not shown again after reload even without dismissal', async ({page}) => {
    test.skip(test.info().project.use.rtl, 'English copy assertion')
    await boot(page, BASE)
    await openSurface(page, 'list')
    await settle(page)
    const touch = test.info().project.use.hasTouch
    if (touch) {
      await expect(tip(page)).toContainText('Tap the record link to open it.')
      await expect(tip(page)).not.toContainText('Double-tap a row to open it.')
      await page.reload()
      await settle(page)
      await openSurface(page, 'list')
      await settle(page)
      await expect(tip(page)).toContainText(expressiveCopy)
    } else {
      await expect(tip(page)).toContainText(expressiveCopy)
    }
    for (let visit = 0; visit < 3; visit++) {
      await page.reload()
      await settle(page)
      await openSurface(page, 'list')
      await settle(page)
      await expect(tip(page)).toHaveCount(1)
      await expect(tip(page)).not.toContainText(expressiveCopy)
    }
  })

  test('ProTips follow every motion preference and skip the Expressive hint when Expressive is selected', async ({page}) => {
    test.skip(test.info().project.use.hasTouch || test.info().project.use.rtl, 'Desktop English motion coverage')
    await boot(page, BASE)
    for (const [modeName, expectsExpressive] of [
      ['Automatic', true],
      ['Reduced motion', true],
      ['Full motion', true],
      ['Expressive motion', false],
    ]) {
      await page.goto(`${BASE}/system/profile?section=appearance`)
      await settle(page)
      await page.getByRole('radiogroup', {name: 'Motion'}).getByRole('radio', {name: modeName, exact: modeName !== 'Automatic'}).click()
      await page.getByRole('button', {name: 'Show tips again'}).click()
      await page.goto(`${BASE}/sales-systems-management/sales-invoices`)
      await settle(page)
      await expect(tip(page)).toHaveCount(1)
      if (expectsExpressive) await expect(tip(page)).toContainText(expressiveCopy)
      else await expect(tip(page)).not.toContainText(expressiveCopy)
    }
  })
})
