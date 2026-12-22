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
})
