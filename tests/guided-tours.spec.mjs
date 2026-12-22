import {test, expect} from '@playwright/test'
import {boot, openSurface, settle} from './support/browser.mjs'

const baseURL = () => process.env.PARITY_URL ?? 'http://127.0.0.1:4173'
const localized = (en, ar) => (test.info().project.use.rtl ? ar : en)

async function startFromHelp(page) {
  const help = page.locator('button[data-i18n-aria-label="Help"]')
  await expect(help).toBeVisible()
  await help.click()
  await page.getByRole('menuitem', {name: localized('Take a tour', 'جولة تعريفية')}).click()
  await expect(page.locator('.driver-popover')).toBeVisible()
  return help
}

async function next(page) {
  await page.locator('.driver-popover-next-btn').click()
}

async function setControl(page, selector, value) {
  await page.locator(selector).evaluate((control, nextValue) => {
    control.value = nextValue
    control.dispatchEvent(new Event('change', {bubbles: true}))
  }, value)
}

test.describe('guided tours teach reachable actions', () => {
  test('Launchpad Help remains available on phone and returns focus after the tour', async ({page}, info) => {
    test.skip(info.project.name !== 'desktop' && info.project.name !== 'mobile-touch' && info.project.name !== 'mobile-rtl' && info.project.name !== 'desktop-reduced-motion', 'Covered across desktop, touch, RTL, and reduced motion.')
    await boot(page, baseURL())
    await settle(page)
    const help = await startFromHelp(page)
    await expect(page.locator('.driver-popover-title')).toHaveText(localized('Find anything', 'اعثر على أي شيء'))
    await page.keyboard.press('Escape')
    await expect(page.locator('.driver-popover')).toHaveCount(0)
    await expect(help).toBeFocused()
  })

  test('invoice list teaches single-click open and omits pager when all rows fit one page', async ({page}) => {
    await boot(page, baseURL())
    await openSurface(page, 'list')
    await settle(page)
    const help = await startFromHelp(page)
    await expect(page.locator('.driver-popover')).toContainText(localized('Search this list', 'ابحث في هذه القائمة'))
    await next(page)
    await expect(page.locator('.driver-popover')).toContainText(localized('Click a row’s number to open it.', 'انقر رقم الصف لفتحه.'))
    await expect(page.locator('.driver-popover-next-btn')).toBeVisible()
    await next(page)
    await expect(page.locator('.driver-popover')).toHaveCount(0)
    await expect(help).toBeFocused()
  })

  test('posted, draft and editing records teach enabled actions', async ({page}) => {
    await boot(page, baseURL())
    await openSurface(page, 'record')
    await settle(page)
    const startRecordTour = async (expectedAct, expectedBody) => {
      const help = await startFromHelp(page)
      await next(page)
      await next(page)
      const target = page.locator('.driver-active-element')
      await expect(target).toHaveAttribute('data-act', expectedAct)
      await expect(target).toBeVisible()
      await expect(target).toBeEnabled()
      await expect(page.locator('.driver-popover-description')).toHaveText(expectedBody)
      await page.locator('.driver-popover-close-btn').click()
      await expect(page.locator('.driver-popover')).toHaveCount(0)
      await expect(help).toBeFocused()
    }

    await setControl(page, '#st', 'posted')
    await setControl(page, '#mode', 'record')
    await startRecordTour(
      'Change status',
      localized(
        'Change this posted invoice’s status or undo the posting before editing.',
        'غيّر حالة هذه الفاتورة المُرحّلة أو ألغِ ترحيلها قبل تعديلها.'
      )
    )

    await setControl(page, '#st', 'draft')
    await setControl(page, '#mode', 'record')
    await startRecordTour(
      'Modify',
      localized(
        'Modify to edit, then Save or Undo your changes.',
        'عدّل للتحرير، ثم احفظ أو تراجع عن التغييرات.'
      )
    )

    await setControl(page, '#mode', 'edit')
    await page.locator('#dirty').evaluate(control => {
      control.checked = true
      control.dispatchEvent(new Event('change', {bubbles: true}))
    })
    await startRecordTour(
      'Save',
      localized('Save or Undo your changes.', 'احفظ تغييراتك أو تراجع عنها.')
    )
  })

  test('Organization tour targets the active section for Administrator and Manager', async ({page}) => {
    for (const role of ['administrator', 'manager']) {
      await boot(page, baseURL())
      await setControl(page, '#active-role', role)
      await page.goto(`${baseURL()}/system/organization?section=users`)
      await settle(page)
      await startFromHelp(page)
      await next(page)
      await next(page)
      await expect(page.locator('.driver-active-element')).toHaveAttribute('id', 'organization-section-users')
      await page.keyboard.press('Escape')
      await expect(page.locator('.driver-popover')).toHaveCount(0)

      await page.goto(`${baseURL()}/system/organization?section=overview`)
      await settle(page)
      await startFromHelp(page)
      await next(page)
      await next(page)
      await expect(page.locator('.driver-active-element')).toHaveAttribute('id', 'organization-section-overview')
      await page.keyboard.press('Escape')
      await expect(page.locator('.driver-popover')).toHaveCount(0)
    }
  })

  test('User is routed away from Organization and gets Profile tour instead', async ({page}) => {
    await boot(page, baseURL())
    await setControl(page, '#active-role', 'user')
    await page.goto(`${baseURL()}/system/organization`)
    await settle(page)
    await expect(page).toHaveURL(/\/system\/profile/)
    await startFromHelp(page)
    await expect(page.locator('.driver-popover-title')).toHaveText(localized('Jump between sections', 'تنقل بين الأقسام'))
  })

  for (const role of ['administrator', 'manager', 'user']) {
    test(`Geographical Structure tour walks from the list to the parent as ${role}`, async ({page}) => {
      const errors = []
      page.on('pageerror', error => errors.push(error.message))
      await boot(page, baseURL())
      await setControl(page, '#active-role', role)
      await openSurface(page, 'geo-list')
      await settle(page)
      const title = page.locator('.driver-popover-title')
      const active = page.locator('.driver-active-element')

      const help = await startFromHelp(page)
      await expect(title).toHaveText(localized('Find a location', 'ابحث عن موقع'))
      await next(page)
      await expect(title).toHaveText(localized('Open a location', 'افتح موقعًا'))
      await expect(active).toHaveAttribute('data-list-open-record', /.+/)
      await next(page)
      await expect(title).toHaveText(localized('Check the parent', 'تحقق من الموقع الرئيسي'))
      await expect(active).toHaveAttribute('id', 'geo-field-parent')
      await expect(page.locator('#geo-field-parent')).toBeDisabled()

      await page.locator('.driver-popover-prev-btn').click()
      await expect(title).toHaveText(localized('Open a location', 'افتح موقعًا'))
      await expect(page.locator('.geo-list-view')).toBeVisible()

      // The person's own click advances exactly one step.
      await active.click()
      await expect(title).toHaveText(localized('Check the parent', 'تحقق من الموقع الرئيسي'))
      await next(page)
      await expect(page.locator('.driver-popover')).toHaveCount(0)
      await expect(help).toBeFocused()

      // Replay from the open record teaches only what is left.
      await startFromHelp(page)
      await expect(title).toHaveText(localized('Check the parent', 'تحقق من الموقع الرئيسي'))
      await next(page)

      // While editing, the copy no longer points at Modify or New.
      await page.locator('[data-geo-record-action="modify"]').filter({visible: true}).first().click()
      await startFromHelp(page)
      await expect(page.locator('.driver-popover-description')).toHaveText(
        localized('Pick the location this one sits under.', 'اختر الموقع الذي يندرج تحته هذا الموقع.')
      )
      expect(errors).toEqual([])
    })
  }

  test('Geographical Structure tour searches the seeded code and works by keyboard', async ({page}, info) => {
    test.skip(info.project.name !== 'desktop', 'Keyboard path on one desktop project.')
    await boot(page, baseURL())
    await openSurface(page, 'geo-list')
    await settle(page)
    await startFromHelp(page)
    await page.locator('.geo-list-view .data-list-toolbar input[type="search"]').fill('AIN')
    await next(page)
    await expect(page.locator('.driver-active-element')).toHaveAttribute('data-list-open-record', 'AIN')
    await page.keyboard.press('ArrowRight')
    await expect(page.locator('#geo-field-code')).toHaveValue('AIN')
    await expect(page.locator('.driver-popover-title')).toHaveText('Check the parent')
  })

  test('Geographical Structure tour recovers when the search matches nothing', async ({page}, info) => {
    test.skip(info.project.name !== 'desktop', 'One project proves the fallback.')
    await boot(page, baseURL())
    await openSurface(page, 'geo-list')
    await settle(page)
    await startFromHelp(page)
    const search = page.locator('.geo-list-view .data-list-toolbar input[type="search"]')
    const title = page.locator('.driver-popover-title')
    await search.fill('no-such-location')
    await next(page)
    await expect(page.locator('.driver-popover')).toContainText('Go Back and change the search.')
    await next(page)
    await expect(title).toHaveText('Open a location')
    await page.locator('.driver-popover-prev-btn').click()
    await search.fill('AIN')
    await next(page)
    await next(page)
    await expect(title).toHaveText('Check the parent')
  })

  test('Geographical Structure tour still shows the parent when replayed after closing', async ({page}, info) => {
    test.skip(info.project.name !== 'desktop', 'One project proves the replay.')
    await boot(page, baseURL())
    await openSurface(page, 'geo-list')
    await settle(page)
    await startFromHelp(page)
    await next(page)
    await page.keyboard.press('Escape')
    await expect(page.locator('.driver-popover')).toHaveCount(0)
    await startFromHelp(page)
    await next(page)
    await next(page)
    await expect(page.locator('.driver-popover-title')).toHaveText('Check the parent')
  })

  test('Geographical Structure tour follows the location row when the screen is resized', async ({page}, info) => {
    test.skip(info.project.name !== 'desktop', 'One project resizes to the phone width.')
    await boot(page, baseURL())
    await openSurface(page, 'geo-list')
    await settle(page)
    await startFromHelp(page)
    await next(page)
    const active = page.locator('.driver-active-element')
    await expect(active).toHaveAttribute('data-list-open-record', 'AIN')

    await page.setViewportSize({width: 390, height: 844})
    await expect(active).toHaveAttribute('data-list-open-record', 'AIN')
    await expect(active).toBeVisible()
    await active.click()
    await expect(page.locator('.driver-popover-title')).toHaveText('Check the parent')
  })

  test('Geographical Structure tour keeps the person typing in the location search', async ({page}, info) => {
    test.skip(info.project.name !== 'desktop' && info.project.name !== 'desktop-reduced-motion', 'Typing with and without motion.')
    await boot(page, baseURL())
    await openSurface(page, 'geo-list')
    await settle(page)
    await startFromHelp(page)
    const search = page.locator('.geo-list-view .data-list-toolbar input[type="search"]')
    await search.click()
    await page.keyboard.type('ain', {delay: 60})
    await expect(search).toHaveValue('ain')
    await expect(search).toBeFocused()
    await expect(search).toHaveClass(/driver-active-element/)
  })
})
