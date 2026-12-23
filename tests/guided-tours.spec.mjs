import {test, expect} from '@playwright/test'
import {boot, openSideNavigation, openSurface, settle} from './support/browser.mjs'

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

  test('Activities tour follows the real Mark done action for every role', async ({page}) => {
    await boot(page, baseURL())
    for (const [index, role] of ['administrator', 'manager', 'user'].entries()) {
      if (index) {
        await page.goto(`${baseURL()}/concepts/app-shell.html`)
        await settle(page)
      }
      await setControl(page, '#active-role', role)
      await page.locator('.lp-tile[data-i18n-original="Help Screens"]').click()
      await openSideNavigation(page)
      await page.locator('.nc1-item[data-label="Activities"]').click()
      await settle(page)

      await startFromHelp(page)
      await expect(page.locator('.driver-popover-title')).toHaveText(localized('Find the activity', 'اعثر على النشاط'))
      await expect(page.locator('.driver-active-element')).toHaveAttribute('data-card-id', 'act-1')
      if (role !== 'user') {
        await page.keyboard.press('Escape')
      }
    }

    await next(page)
    const card = page.locator('.driver-active-element')
    await expect(card).toHaveAttribute('data-card-id', 'act-1')
    // Step 2 of 3 is not the last step, so its button says Next.
    await expect(page.locator('.driver-popover-next-btn')).toHaveText(localized('Next', 'التالي'))
    const menuButton = page.locator('.activities-view [data-card-id="act-1"] [data-card-menu-btn="act-1"]')
    await expect(menuButton).toBeVisible()
    await menuButton.click()
    await expect(menuButton).toHaveAttribute('aria-expanded', 'true')
    await page.getByRole('menuitem', {name: localized('Mark done', 'تحديد كمكتمل')}).click()
    // The real action moves the tour on; no Next press is needed.
    const followUp = page.locator('.driver-active-element')
    await expect(followUp).toHaveAttribute('data-action', 'follow-up')
    await expect(followUp).toBeVisible()
    await expect(page.locator('.driver-popover-title')).toHaveText(localized('Schedule the follow-up', 'جدولة المتابعة'))
    await expect(page.locator('.driver-popover-description')).toHaveText(localized(
      'The new activity keeps the title and assignees and links back to this one.',
      'يحتفظ النشاط الجديد بالعنوان والمسؤولين ويرتبط بهذا النشاط.'
    ))
    await followUp.click()
    await expect(page.locator('#collab-panel.open #activity-summary')).toHaveValue('Follow up: Call Al Noor about quotation 884')
  })

  test('Activities tour replay points at another open activity once the featured one is done', async ({page}) => {
    await boot(page, baseURL())
    await page.locator('.lp-tile[data-i18n-original="Help Screens"]').click()
    await openSideNavigation(page)
    await page.locator('.nc1-item[data-label="Activities"]').click()
    await settle(page)
    await page.locator('.activities-view [data-card-menu-btn="act-1"]').click()
    await page.getByRole('menuitem', {name: localized('Mark done', 'تحديد كمكتمل')}).click()
    await page.locator('#collab-panel [data-panel-close]').first().click()
    await expect(page.locator('#collab-panel.open')).toHaveCount(0)

    await startFromHelp(page)
    await expect(page.locator('.driver-popover-description')).toHaveText(localized('Find an open activity on the board.', 'اعثر على نشاط مفتوح في اللوحة.'))
    const card = page.locator('.driver-active-element')
    await expect(card).not.toHaveAttribute('data-card-id', 'act-1')
    await expect(card.locator('[data-card-action="done"]')).toHaveCount(1)
  })

  test('Activities tour can be completed with the keyboard', async ({page}) => {
    await boot(page, baseURL())
    await page.locator('.lp-tile[data-i18n-original="Help Screens"]').click()
    await openSideNavigation(page)
    await page.locator('.nc1-item[data-label="Activities"]').click()
    await settle(page)
    await startFromHelp(page)

    const tabTo = async locator => {
      for (let presses = 0; presses < 12; presses += 1) {
        if (await locator.evaluate(element => element === document.activeElement)) return
        await page.keyboard.press('Tab')
      }
      await expect(locator).toBeFocused()
    }
    const nextButton = page.locator('.driver-popover-next-btn')
    await tabTo(nextButton)
    await page.keyboard.press('Enter')
    await expect(page.locator('.driver-popover-title')).toHaveText(localized('Mark it done', 'حدّده كمكتمل'))
    await tabTo(page.locator('[data-card-menu-btn="act-1"]'))
    await page.keyboard.press('ArrowDown')
    // Menu items move with the arrow keys; opening focuses the first one.
    const markDone = page.locator('[data-card-id="act-1"] [data-card-action="done"]')
    await page.keyboard.press('ArrowDown')
    await expect(markDone).toBeFocused()
    await page.keyboard.press('Enter')
    const followUp = page.locator('#collab-panel.open [data-action="follow-up"]')
    await expect(page.locator('.driver-popover-title')).toHaveText(localized('Schedule the follow-up', 'جدولة المتابعة'))
    await tabTo(followUp)
    await page.keyboard.press('Enter')
    await expect(page.locator('#collab-panel.open #activity-summary')).toHaveValue('Follow up: Call Al Noor about quotation 884')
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

  const tourTitle = page => page.locator('.driver-popover-title')
  const highlighted = page => page.locator('.driver-active-element')
  const closeButton = page => page.getByRole('button', {name: localized('Close', 'إغلاق'), exact: true})
  const eventTitleField = page => page.getByRole('textbox', {name: localized('Title', 'العنوان')})
  const stepTitle = {
    week: () => localized('See your week', 'اعرض أسبوعك'),
    inspect: () => localized('Open an event', 'افتح حدثًا'),
    empty: () => localized('No events in this period', 'لا توجد أحداث في هذه الفترة'),
    schedule: () => localized('Schedule an event', 'جدوِل حدثًا'),
  }

  async function openEvents(page, role = 'administrator') {
    await boot(page, baseURL())
    await page.goto(`${baseURL()}/help-screens/events`)
    await settle(page)
    await setControl(page, '#active-role', role)
    // Choosing User sends the app to Profile; Back returns to Events.
    if (role === 'user') {
      await expect(page).toHaveURL(/\/system\/profile/)
      await page.goBack()
    }
    await expect(page).toHaveURL(/\/help-screens\/events/)
    await settle(page)
  }

  for (const role of ['administrator', 'manager', 'user']) {
    test(`Events tour switches week, inspects an event, and hands over to the new event form for ${role}`, async ({page}) => {
      await openEvents(page, role)
      await startFromHelp(page)

      await expect(tourTitle(page)).toHaveText(stepTitle.week())
      await highlighted(page).click()
      await expect(tourTitle(page)).toHaveText(stepTitle.inspect())
      await expect(page.getByRole('heading', {name: localized('11 Oct', '11 أكتوبر')})).toBeVisible()

      await highlighted(page).click()
      await expect(closeButton(page)).toBeVisible()
      await expect(page.locator('.driver-popover')).toHaveCount(0)
      await closeButton(page).click()
      await expect(tourTitle(page)).toHaveText(stepTitle.schedule())
      await highlighted(page).click()
      await expect(page.locator('.driver-popover')).toHaveCount(0)
      await expect(eventTitleField(page)).toBeFocused()
    })
  }

  test('Events tour works by keyboard through opening and closing an event', async ({page}) => {
    await openEvents(page)
    await startFromHelp(page)
    await highlighted(page).press('Enter')
    await expect(tourTitle(page)).toHaveText(stepTitle.inspect())
    await highlighted(page).press('Enter')
    await expect(page.locator('.driver-popover')).toHaveCount(0)
    await expect(page.getByRole('dialog')).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(tourTitle(page)).toHaveText(stepTitle.schedule())
    await highlighted(page).press('Enter')
    await expect(eventTitleField(page)).toBeFocused()
    await expect(page.locator('.driver-popover')).toHaveCount(0)
  })

  test('Events tour advances after a click during the spotlight entrance', async ({page}) => {
    await openEvents(page)
    await startFromHelp(page)
    await page.waitForTimeout(50)
    await highlighted(page).click()
    await expect(tourTitle(page)).toHaveText(stepTitle.inspect())
  })

  test('Events tour ends after opening the form during the spotlight entrance', async ({page}) => {
    await openEvents(page)
    await startFromHelp(page)
    await highlighted(page).click()
    await next(page)
    await page.waitForTimeout(50)
    await highlighted(page).click()
    await expect(page.locator('.driver-popover')).toHaveCount(0)
    await expect(eventTitleField(page)).toBeVisible()
    await expect(eventTitleField(page)).toBeFocused()
  })

  test('Events tour continues with Next when no event is opened', async ({page}) => {
    await openEvents(page)
    await startFromHelp(page)
    await highlighted(page).click()
    await expect(tourTitle(page)).toHaveText(stepTitle.inspect())
    await next(page)
    await expect(tourTitle(page)).toHaveText(stepTitle.schedule())
  })

  test('Events tour offers date navigation in an empty week of a month that has events', async ({page}) => {
    await openEvents(page)
    await page.getByRole('button', {name: localized('Next month', 'الشهر القادم')}).click()
    await startFromHelp(page)
    await highlighted(page).click()
    await expect(tourTitle(page)).toHaveText(stepTitle.empty())
    await expect(highlighted(page)).toHaveAccessibleName(localized('Next week', 'الأسبوع القادم'))
    await expect(page.locator('.driver-popover-description')).toContainText(localized('Reopen the tour to return here.', 'أعد فتح الجولة للعودة إلى هنا.'))

    // Browsing re-renders the toolbar: the spotlight follows the new arrow.
    await highlighted(page).click()
    await expect(tourTitle(page)).toHaveText(stepTitle.empty())
    await expect(highlighted(page)).toHaveAccessibleName(localized('Next week', 'الأسبوع القادم'))
    await highlighted(page).click()
    await expect(tourTitle(page)).toHaveText(stepTitle.inspect())

    await next(page)
    await expect(tourTitle(page)).toHaveText(stepTitle.schedule())
  })

  test('Events empty-period fallback keeps the next-week arrow keyboard reachable', async ({page}) => {
    await openEvents(page)
    await page.getByRole('button', {name: localized('Next month', 'الشهر القادم')}).click()
    await startFromHelp(page)
    await highlighted(page).click()
    await expect(tourTitle(page)).toHaveText(stepTitle.empty())
    await expect(highlighted(page)).toBeFocused()

    await highlighted(page).press('Enter')
    await expect(tourTitle(page)).toHaveText(stepTitle.empty())
    await expect(highlighted(page)).toBeFocused()
  })

  test('Events tour continues from an empty period with Next', async ({page}) => {
    await openEvents(page)
    const previous = page.getByRole('button', {name: localized('Previous month', 'الشهر السابق')})
    for (let i = 0; i < 3; i++) await previous.click()
    await startFromHelp(page)
    await highlighted(page).click()
    await expect(tourTitle(page)).toHaveText(stepTitle.empty())
    await next(page)
    await expect(tourTitle(page)).toHaveText(stepTitle.schedule())
  })

  test('Events tour starts from ?tour=events, never by itself, and replays from Help', async ({page}) => {
    await openEvents(page)
    await expect(page.locator('.driver-popover')).toHaveCount(0)

    await page.goto(`${baseURL()}/help-screens/events?tour=events`)
    await settle(page)
    await expect(tourTitle(page)).toHaveText(stepTitle.week())
    await page.keyboard.press('Escape')
    await expect(page.locator('.driver-popover')).toHaveCount(0)

    await startFromHelp(page)
    await expect(tourTitle(page)).toHaveText(stepTitle.week())
  })


  // A notification opens its message; on phone that hides the list, so go back to the Inbox.
  async function openInbox(page) {
    await openSurface(page, 'email')
    await settle(page)
    const back = page.getByRole('button', {name: localized('Back', 'رجوع'), exact: true})
    if (await back.isVisible()) await back.click()
    await expect(page.getByRole('searchbox', {name: localized('Search this mailbox', 'البحث في صندوق البريد')})).toBeVisible()
  }

  test('Internal Mail tour teaches search, open and compose for every role', async ({page}) => {
    await boot(page, baseURL())
    const rows = page.getByRole('listbox').getByRole('option')
    for (const role of ['administrator', 'manager', 'user']) {
      // Changing role can leave the page (User lands on Profile), so reopen the mailbox.
      await setControl(page, '#active-role', role)
      await openInbox(page)
      const count = await rows.count()
      // Running it twice proves replay.
      for (let run = 0; run < 2; run++) {
        const help = await startFromHelp(page)
        const title = page.locator('.driver-popover-title')
        await expect(title).toHaveText(localized('Find a message', 'اعثر على رسالة'))
        await next(page)
        await expect(title).toHaveText(localized('Open a message', 'افتح رسالة'))
        await next(page)
        await expect(title).toHaveText(localized('Start a message', 'ابدأ رسالة'))
        await next(page)
        await expect(page.locator('.driver-popover')).toHaveCount(0)
        await expect(help).toBeFocused()
      }
      expect(await rows.count()).toBe(count)
    }
  })

  test('Internal Mail compose and drafts work for every role without sending', async ({page}) => {
    await boot(page, baseURL())
    for (const role of ['administrator', 'manager', 'user']) {
      await setControl(page, '#active-role', role)
      await openInbox(page)
      await page.getByRole('button', {name: localized('Compose', 'إنشاء رسالة'), exact: true}).click()
      await page.getByRole('button', {name: localized('Send', 'إرسال'), exact: true}).click()
      await expect(page.getByText(localized('Add at least one recipient.', 'أضف مستلمًا واحدًا على الأقل.'))).toBeVisible()
      await page.locator('#email-compose-to').fill('reader@example.com')
      await page.locator('#email-compose-subject').fill(`Draft as ${role}`)
      await page.locator('#email-compose-body').fill('Saved from the tour check.')
      await page.getByRole('button', {name: localized('Save draft', 'حفظ المسودة'), exact: true}).click()
      await expect.poll(async () =>
        page.evaluate(() =>
          JSON.parse(sessionStorage.getItem('skey-proto-collab'))
            .entities.mail.filter(m => m.folder === 'drafts')
            .map(m => m.subject)
        )
      ).toContain(`Draft as ${role}`)
    }
  })

  test('Internal Mail tour skips the open step when no message is listed', async ({page}) => {
    await boot(page, baseURL())
    await openInbox(page)
    await page.getByRole('searchbox', {name: localized('Search this mailbox', 'البحث في صندوق البريد')}).fill('no-such-message')
    await expect(page.getByRole('listbox').getByRole('option')).toHaveCount(0)
    await startFromHelp(page)
    await next(page)
    await expect(page.locator('.driver-popover-title')).toHaveText(localized('Start a message', 'ابدأ رسالة'))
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
    await expect(page.locator('.driver-popover-next-btn')).toHaveText(localized('Next', 'التالي'))
    await page.keyboard.press('ArrowRight')
    await expect(page.locator('#geo-field-code')).toHaveValue('AIN')
    await expect(page.locator('.driver-popover-title')).toHaveText('Check the parent')
  })

  test('Geographical Structure tour recovers when the search matches nothing', async ({page}, info) => {
    test.skip(!['desktop', 'mobile-rtl'].includes(info.project.name), 'Desktop and mobile RTL prove the empty-result fallback.')
    await boot(page, baseURL())
    await openSurface(page, 'geo-list')
    await settle(page)
    await startFromHelp(page)
    const search = page.locator('.geo-list-view .data-list-toolbar input[type="search"]')
    const title = page.locator('.driver-popover-title')
    await search.fill('no-such-location')
    await next(page)
    await expect(title).toHaveText(localized('Open a location', 'افتح موقعًا'))
    await expect(page.locator('.driver-popover')).toContainText(localized('Go Back and change the search.', 'ارجع وغيّر البحث.'))
    // Nothing to open: Next waits, so the way forward is Back and a new search.
    await expect(page.locator('.driver-popover-next-btn')).toBeDisabled()
    await page.locator('.driver-popover-prev-btn').click()
    await search.fill('AIN')
    await next(page)
    await next(page)
    await expect(title).toHaveText(localized('Check the parent', 'تحقق من الموقع الرئيسي'))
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

  test('Geographical Structure tour keeps the person typing when the empty result refills', async ({page}, info) => {
    test.skip(info.project.name !== 'desktop' && info.project.name !== 'desktop-reduced-motion', 'Typing with and without motion.')
    await boot(page, baseURL())
    await openSurface(page, 'geo-list')
    await settle(page)
    await startFromHelp(page)
    const search = page.locator('.geo-list-view .data-list-toolbar input[type="search"]')
    await search.fill('no-such-location')
    await next(page)
    await expect(search).toHaveClass(/driver-active-element/)
    await search.click()
    await search.press('ControlOrMeta+a')
    await page.keyboard.type('ain', {delay: 250})
    await expect(search).toHaveValue('ain')
    await expect(search).toBeFocused()
  })

  // Every project asks for reduced motion, so desktop turns it back on here.
  async function prepareSearchFieldProject(page, info) {
    test.skip(!['desktop', 'mobile-rtl', 'desktop-reduced-motion'].includes(info.project.name), 'Full motion, right to left and reduced motion.')
    if (info.project.name === 'desktop') await page.emulateMedia({reducedMotion: 'no-preference'})
  }

  // #266: the shared engine, on two list tours whose first step is a search field.
  for (const [surface, field, second] of [
    ['geo-list', '.geo-list-view .data-list-toolbar input[type="search"]', () => localized('Open a location', 'افتح موقعًا')],
    ['list', '.data-list-toolbar input', () => localized('Open a record', 'افتح سجلاً')],
  ]) {
    test(`${surface} tour lets the keyboard reach, edit and leave the search field`, async ({page}, info) => {
      await prepareSearchFieldProject(page, info)
      await boot(page, baseURL())
      await openSurface(page, surface)
      await settle(page)
      await startFromHelp(page)
      const search = page.locator(field).filter({visible: true}).first()
      const title = page.locator('.driver-popover-title')
      const nextButton = page.locator('.driver-popover-next-btn')
      const first = await title.textContent()
      await expect(search).toHaveClass(/driver-active-element/)

      // The field comes after the card buttons, and wraps back to them.
      await nextButton.focus()
      await page.keyboard.press('Tab')
      await expect(search).toBeFocused()
      await page.keyboard.press('Tab')
      await expect(page.locator('.driver-popover-close-btn')).toBeFocused()
      await page.keyboard.press('Shift+Tab')
      await expect(search).toBeFocused()

      // One arrow back and a letter: the letter lands inside the word.
      const [word, towardsStart, towardsEnd] = localized(['ab', 'ArrowLeft', 'ArrowRight'], ['اب', 'ArrowRight', 'ArrowLeft'])
      const caret = () => search.evaluate(input => input.selectionStart)
      await page.keyboard.type(word)
      await page.keyboard.press(towardsStart)
      expect(await caret()).toBe(1)
      await page.keyboard.press(towardsEnd)
      expect(await caret()).toBe(2)
      await page.keyboard.press(towardsStart)
      await page.keyboard.type('1')
      await expect(search).toHaveValue(`${word[0]}1${word[1]}`)
      await expect(search).toBeFocused()
      await expect(title).toHaveText(first)

      // Back to the card, which still moves exactly one step.
      await search.press('ControlOrMeta+a')
      await page.keyboard.press('Delete')
      await expect(search).toHaveValue('')
      // With motion, the card is away for a moment after the list redraws.
      await expect(nextButton).toBeVisible()
      await page.keyboard.press('Shift+Tab')
      await expect(nextButton).toBeFocused()
      await page.keyboard.press('Enter')
      await expect(title).toHaveText(second())
    })
  }

  test('Notes tour stays on its search step while the arrow keys move the caret', async ({page}, info) => {
    await prepareSearchFieldProject(page, info)
    await openNotes(page)
    await startFromHelp(page)
    await next(page)
    await next(page)
    const title = page.locator('.driver-popover-title')
    const search = page.locator('.notes-view [data-collab-search]')
    await expect(title).toHaveText(localized('Find it again', 'اعثر عليها مجددًا'))
    await expect(search).toHaveClass(/driver-active-element/)
    // The last step: ArrowRight would end the tour and ArrowLeft go back.
    await page.locator('.driver-popover-next-btn').focus()
    await page.keyboard.press('Tab')
    await expect(search).toBeFocused()
    await page.keyboard.type('12')
    await page.keyboard.press('ArrowLeft')
    await page.keyboard.press('ArrowRight')
    await expect(search).toBeFocused()
    await expect(search).toHaveValue('12')
    await expect(title).toHaveText(localized('Find it again', 'اعثر عليها مجددًا'))
    await page.keyboard.press('Shift+Tab')
    await page.keyboard.press('Shift+Tab')
    await expect(page.locator('.driver-popover-prev-btn')).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(title).toHaveText(localized('Add it to a group', 'أضفها إلى مجموعة'))
  })

  test('Tab in a tour passes over controls the browser would not tab to', async ({page}, info) => {
    test.skip(info.project.name !== 'desktop', 'The order does not depend on the layout.')
    await boot(page, baseURL())
    await openSurface(page, 'geo-list')
    await settle(page)
    await startFromHelp(page)
    const search = page.locator('.geo-list-view .data-list-toolbar input[type="search"]')
    const close = page.locator('.driver-popover-close-btn')
    await page.locator('.driver-popover-next-btn').focus()
    // No tour has such a control today, so the card is given one of each.
    await page.locator('.driver-popover').evaluate(card => {
      for (const attribute of [['style', 'visibility:hidden'], ['inert', ''], ['tabindex', '-1']]) {
        const button = document.createElement('button')
        button.textContent = 'x'
        button.setAttribute(...attribute)
        card.append(button)
      }
    })
    await page.keyboard.press('Tab')
    await expect(search).toBeFocused()
    await page.keyboard.press('Shift+Tab')
    await expect(page.locator('.driver-popover-next-btn')).toBeFocused()
    await page.keyboard.press('Tab')
    await page.keyboard.press('Tab')
    await expect(close).toBeFocused()
  })

  test('Profile tour stays on its language step while the arrow keys use the list', async ({page}, info) => {
    test.skip(!['desktop', 'mobile-rtl'].includes(info.project.name), 'Desktop and right to left.')
    // A User is sent to Profile, where this tour runs.
    await openNotes(page, 'user')
    await expect(page).toHaveURL(/\/system\/profile/)
    await startFromHelp(page)
    const select = page.locator('#profile-language')
    const title = page.locator('.driver-popover-title')
    await next(page)
    await next(page)
    await expect(select).toHaveClass(/driver-active-element/)
    await page.locator('.driver-popover-next-btn').focus()
    await page.keyboard.press('Tab')
    await expect(select).toBeFocused()
    // ArrowLeft would go back a step, ArrowRight would end the tour. The
    // arrows may change the language, so the step is read from its target.
    for (const key of ['ArrowLeft', 'ArrowRight']) {
      await page.keyboard.press(key)
      await expect(select).toHaveClass(/driver-active-element/)
      await expect(select).toBeFocused()
    }
  })

  async function openNotes(page, role = 'administrator') {
    await boot(page, baseURL())
    await setControl(page, '#active-role', role)
    await page.goto(`${baseURL()}/help-screens/notes`)
    await settle(page)
  }

  test('Notes tour walks capture, group quick-add and search for Administrator and Manager', async ({page}) => {
    for (const role of ['administrator', 'manager']) {
      await openNotes(page, role)
      const help = await startFromHelp(page)
      const title = page.locator('.driver-popover-title')
      const target = page.locator('.driver-active-element')
      await expect(title).toHaveText(localized('Start a new note', 'ابدأ ملاحظة جديدة'))
      await expect(target).toHaveAttribute('data-collab-new', '')
      await next(page)
      await expect(title).toHaveText(localized('Add it to a group', 'أضفها إلى مجموعة'))
      await expect(target).toHaveAttribute('data-quick-add', 'draft')
      await next(page)
      await expect(title).toHaveText(localized('Find it again', 'اعثر عليها مجددًا'))
      await expect(target).toHaveAttribute('data-collab-search', '')
      await page.locator('.driver-popover-prev-btn').click()
      await expect(target).toHaveAttribute('data-quick-add', 'draft')
      await next(page)
      await next(page)
      await expect(page.locator('.driver-popover')).toHaveCount(0)
      await expect(help).toBeFocused()

      // The task the tour teaches works with the keyboard.
      const quickAdd = page.locator('.notes-view [data-quick-add="draft"]')
      await quickAdd.fill(`Call the ${role} courier`)
      await quickAdd.press('Enter')
      await page.locator('.notes-view [data-collab-search]').fill(`${role} courier`)
      await expect(page.locator('.notes-view [data-card-id]')).toHaveCount(1)
    }
  })

  test('Notes tour skips group quick-add in list view; Draft stays fixed', async ({page}) => {
    await openNotes(page)
    const viewMenu = page.locator('.notes-view [data-view-menu] summary')
    await viewMenu.click()
    await page.locator('.notes-view [data-view-select="list"]').click()
    await expect(page.locator('.notes-view [data-quick-add]')).toHaveCount(0)
    await expect(page.locator('.notes-view [data-view-select="list"]')).toHaveAttribute('aria-checked', 'true')
    await startFromHelp(page)
    await next(page)
    await expect(page.locator('.driver-popover')).toContainText(localized('Find it again', 'اعثر عليها مجددًا'))
    await expect(page.locator('.driver-active-element')).toHaveAttribute('data-collab-search', '')
    await page.keyboard.press('Escape')

    // Draft cannot be hidden or renamed, so its quick-add is always there on the board.
    await page.locator('.notes-view [data-manage-columns]').click()
    await expect(page.locator('[data-stage-id="draft"] [data-stage-hidden]')).toBeDisabled()
    await expect(page.locator('[data-stage-id="draft"] [data-stage-label]')).toHaveAttribute('readonly', '')
  })

  test('User cannot reach Notes and gets the Profile tour instead', async ({page}) => {
    await openNotes(page, 'user')
    await expect(page).toHaveURL(/\/system\/profile/)
    await startFromHelp(page)
    await expect(page.locator('.driver-popover-title')).toHaveText(localized('Jump between sections', 'تنقل بين الأقسام'))
  })

  // `saved` overrides every seeded notification, e.g. {unread: false}.
  async function openNotifications(page, {role = 'administrator', saved} = {}) {
    await boot(page, baseURL())
    await setControl(page, '#active-role', role)
    await page.evaluate(state => {
      if (!state) return localStorage.removeItem('skey:notification-state')
      const all = Object.fromEntries(Array.from({length: 40}, (_, index) => ['direct-' + index, state]))
      localStorage.setItem('skey:notification-state', JSON.stringify(all))
    }, saved ?? null)
    await page.goto(`${baseURL()}/help-screens/notifications`)
    await settle(page)
    // A reload sends User to Profile, so arrive the in-app way instead.
    if (role === 'user') {
      await page.evaluate(() => {
        history.pushState({}, '', '/help-screens/notifications')
        dispatchEvent(new PopStateEvent('popstate'))
      })
      await expect(page.locator('#notifications-page-unread-only')).toBeVisible()
    }
  }

  const notificationCopy = () => ({
    unread: localized('Show unread notifications', 'اعرض الإشعارات غير المقروءة'),
    open: localized('Open a notification', 'افتح إشعارًا'),
    pin: localized('Pin what matters', 'ثبّت المهم'),
    marksRead: localized('Open a notification. Opening an unread one marks it as read.', 'افتح إشعارًا. فتح الإشعار غير المقروء يحدّده كمقروء.'),
    details: localized('Select a notification to see its details.', 'اختر إشعارًا لعرض تفاصيله.'),
    none: localized('No unread notifications. Turn off Only show unread to pick one.', 'لا إشعارات غير مقروءة. أوقف «عرض غير المقروءة فقط» لاختيار إشعار.'),
    pinIt: localized('Pin this notification to keep it at the top of your list.', 'ثبّت هذا الإشعار ليبقى في أعلى القائمة.'),
    pinned: localized('Already pinned. Press this only when you want to unpin it.', 'مثبّت بالفعل. اضغط هنا فقط إذا أردت إلغاء تثبيته.'),
  })

  test('Notifications tour follows unread, open and pin for every role', async ({page}) => {
    const copy = notificationCopy()
    for (const role of ['administrator', 'manager', 'user']) {
      await openNotifications(page, {role})
      await startFromHelp(page)
      const title = page.locator('.driver-popover-title')
      const description = page.locator('.driver-popover-description')
      const target = page.locator('.driver-active-element')

      await expect(title).toHaveText(copy.unread)
      await expect(target).toHaveAttribute('for', 'notifications-page-unread-only')
      await target.click()

      await expect(title).toHaveText(copy.open)
      await expect(page.locator('#notifications-page-unread-only')).toBeChecked()
      await expect(description).toHaveText(copy.marksRead)
      // The pin step's dialog is not open yet; this is still not the last step.
      await expect(page.locator('.driver-popover-next-btn')).toHaveText(localized('Next', 'التالي'))
      await expect(target).toHaveAttribute('data-list-open-record', /direct-/)
      const id = await target.getAttribute('data-list-open-record')
      await target.click()

      await expect(page.locator('#notification-modal')).toBeVisible()
      await expect(title).toHaveText(copy.pin)
      await expect(description).toHaveText(copy.pinIt)
      await expect(target).toHaveAttribute('data-notification-action', 'pin')
      await expect(target).toHaveAttribute('data-notification-id', id)
      await expect(target).toBeInViewport({ratio: 1})
      await expect(page.locator('.driver-popover')).toBeInViewport({ratio: 1})
      await target.click()
      await expect(target).toHaveAttribute('aria-pressed', 'true')
      await expect(description).toHaveText(copy.pinned)

      await next(page)
      await expect(page.locator('.driver-popover')).toHaveCount(0)
      // The dialog stays open and keeps the focus.
      await expect.poll(() => page.evaluate(() => Boolean(document.activeElement?.closest('#notification-modal')))).toBe(true)
      await page.locator('#notification-modal-close').click()
      await expect(page.locator('#notification-modal')).toBeHidden()
    }
  })

  test('Notifications tour runs from the keyboard with Next opening the notification', async ({page}) => {
    const copy = notificationCopy()
    await openNotifications(page)
    await startFromHelp(page)
    const title = page.locator('.driver-popover-title')
    const target = page.locator('.driver-active-element')
    // The step's target is reachable with Tab, not only by focusing it directly.
    const toggle = page.locator('#notifications-page-unread-only')
    for (let presses = 0; presses < 40 && !(await toggle.evaluate(el => el === document.activeElement)); presses += 1) {
      await page.keyboard.press('Tab')
    }
    await expect(toggle).toBeFocused()
    await toggle.press('Space')
    await expect(title).toHaveText(copy.open)
    await page.locator('.driver-popover-next-btn').press('Enter')
    await expect(title).toHaveText(copy.pin)
    await target.press('Enter')
    await expect(target).toHaveAttribute('aria-pressed', 'true')

    // Back closes the dialog it opened and returns to the list.
    await page.locator('.driver-popover-prev-btn').press('Enter')
    await expect(page.locator('#notification-modal')).toBeHidden()
    await expect(title).toHaveText(copy.open)
    await expect(target).toHaveAttribute('data-list-open-record', /direct-/)

    await page.keyboard.press('Escape')
    await expect(page.locator('.driver-popover')).toHaveCount(0)
  })

  test('Notifications tour uses the first notification when none is unread', async ({page}, info) => {
    const copy = notificationCopy()
    await openNotifications(page, {saved: {unread: false, pinned: false}})
    await startFromHelp(page)
    const title = page.locator('.driver-popover-title')
    const description = page.locator('.driver-popover-description')
    const target = page.locator('.driver-active-element')
    await next(page)
    await expect(title).toHaveText(copy.open)
    await expect(description).toHaveText(copy.details)
    const first = page.locator('.notifications-list-view button[data-list-open-record]').filter({visible: true}).first()
    await expect(target).toHaveAttribute('data-list-open-record', await first.getAttribute('data-list-open-record'))

    // Filtering to unread empties the list: the step explains the way back.
    await page.locator('.driver-popover-prev-btn').click()
    await expect(title).toHaveText(copy.unread)
    await target.click()
    await expect(description).toHaveText(copy.none)
    // Nothing to open: Next waits until the list has a row again.
    await expect(page.locator('.driver-popover-next-btn')).toBeDisabled()
    // Disabled must also look disabled: driver.js greys it only by this class.
    await expect(page.locator('.driver-popover-next-btn')).toHaveClass(/driver-popover-btn-disabled/)
    await expect(page.locator('.driver-popover-next-btn')).toHaveCSS('opacity', '0.5')
    await expect(page.locator('.driver-popover-next-btn')).toHaveCSS('cursor', 'not-allowed')
    if (info.project.name === 'desktop-high-contrast-light') {
      await page.locator('.driver-popover').screenshot({path: '/tmp/k224-disabled-next-high-contrast-light.png'})
    }
    await expect(target).toHaveAttribute('for', 'notifications-page-unread-only')
    await target.click()
    await expect(description).toHaveText(copy.details)
    await expect(page.locator('.driver-popover-next-btn')).toBeEnabled()
    await next(page)
    await expect(title).toHaveText(copy.pin)
  })

  test('Notifications tour explains an existing pin without removing it', async ({page}) => {
    const copy = notificationCopy()
    await openNotifications(page, {saved: {unread: true, pinned: true}})
    await startFromHelp(page)
    await next(page)
    await next(page)
    const pin = page.locator('#notification-modal-actions [data-notification-action="pin"]')
    await expect(page.locator('.driver-popover-description')).toHaveText(copy.pinned)
    await expect(pin).toHaveClass(/driver-active-element/)
    await expect(pin).not.toBeFocused()
    await page.keyboard.press('Enter')
    await expect(page.locator('.driver-popover')).toHaveCount(0)
    await expect(pin).toHaveAttribute('aria-pressed', 'true')
  })

  test('Notifications tour replays with the unread filter already on', async ({page}) => {
    const copy = notificationCopy()
    await openNotifications(page)
    await page.locator('label[for="notifications-page-unread-only"]').click()
    await startFromHelp(page)
    await expect(page.locator('.driver-popover-description')).toHaveText(
      localized('Only show unread is on, so read notifications are hidden.', '«عرض غير المقروءة فقط» مفعّل، لذلك تُخفى الإشعارات المقروءة.')
    )
    await next(page)
    await expect(page.locator('.driver-popover-title')).toHaveText(copy.open)
  })

  test('Notifications tour counter reads in page order in each direction', async ({page}, info) => {
    await openNotifications(page)
    await startFromHelp(page)
    const counter = page.locator('.driver-popover-progress-text')
    await expect(counter).toHaveText(localized('1 of 3', '1 من 3'))
    expect(await counter.evaluate(el => getComputedStyle(el).direction)).toBe(info.project.use.rtl ? 'rtl' : 'ltr')
  })
})
