import {test, expect} from '@playwright/test'
import {blockJsDelivr, boot, openSurface, settle} from './support/browser.mjs'

async function openNewPerson(page, preference) {
  await blockJsDelivr(page)
  await page.addInitScript(value => localStorage.setItem('skey-motion', value), preference)
  await page.goto('/help-screens/people-data')
  if (await page.locator('#kit-hide').isVisible()) await page.locator('#kit-hide').click()
  await page.locator('.people-view [data-collab-new]').click()
  // Record transient wave layers even if the animation ends before an assertion.
  await page.evaluate(() => {
    window.saveWaves = 0
    window.saveWaveDurations = []
    new MutationObserver(records => {
      for (const record of records) for (const node of record.addedNodes) {
        if (node instanceof Element && node.matches('[data-testid="completion-wave"]')) {
          window.saveWaves++
          const body = node.parentElement
          window.saveWaveDurations = body.getAnimations({subtree: true}).map(a => a.effect.getTiming().duration)
          window.saveWaveInHeader = Boolean(body.closest('[data-panel-header]')) || !body.matches('[data-panel-body]')
        }
      }
    }).observe(document.body, {childList: true, subtree: true})
  })
}

const waves = page => page.evaluate(() => window.saveWaves)
const save = page => page.locator('.people-record-view [data-panel-save]').click()

test('People: a confirmed save plays one 980ms wave inside the record body in Expressive', async ({page}) => {
  await openNewPerson(page, 'expressive')
  await page.locator('#person-name-en').fill('Wave Contact')
  await save(page)
  await expect.poll(() => waves(page)).toBe(1)
  expect(await page.evaluate(() => window.saveWaveDurations)).toContain(980)
  expect(await page.evaluate(() => window.saveWaveInHeader)).toBe(false)
  await expect(page.locator('.people-record-view .completion-wave')).toHaveCount(0, {timeout: 3000})
  await expect(page.locator('.people-record-view')).toContainText('Wave Contact')
})

test('People: a failed save never plays the wave', async ({page}) => {
  await openNewPerson(page, 'expressive')
  await page.locator('#person-name-en').fill('Mail Typo')
  await page.locator('#person-email').fill('not-an-email')
  await save(page)
  await expect(page.locator('#person-email')).toHaveAttribute('aria-invalid', 'true')
  expect(await waves(page)).toBe(0)
})

for (const preference of ['full', 'reduced']) {
  test(`People: ${preference} motion saves without the wave`, async ({page}) => {
    await openNewPerson(page, preference)
    await page.locator('#person-name-en').fill('Quiet Contact')
    await save(page)
    await expect(page.locator('.people-record-view')).toContainText('Quiet Contact')
    expect(await waves(page)).toBe(0)
  })
}

async function openCustomer(page, preference) {
  await blockJsDelivr(page)
  await page.addInitScript(value => localStorage.setItem('skey-motion', value), preference)
  await page.goto('/customers/list')
  if (await page.locator('#simulate-loading').isChecked()) await page.locator('#simulate-loading').uncheck()
  if (await page.locator('#kit-min').isVisible()) await page.locator('#kit-min').click()
  await page.locator('[data-list-row-key="200002"] [data-list-open-record]').first().click()
  await expect(page.locator('#customer-record-chrome')).toBeVisible()
  await page.locator('.customer-record-view .phead [data-customer-action="modify"]').click()
  await page.evaluate(() => {
    window.saveWaves = 0
    window.saveWaveTarget = null
    new MutationObserver(records => {
      for (const record of records) for (const node of record.addedNodes) {
        if (node instanceof Element && node.matches('[data-testid="completion-wave"]')) {
          window.saveWaves++
          window.saveWaveTarget = node.parentElement.id
          window.saveWaveDurations = node.parentElement.getAnimations({subtree: true}).map(a => a.effect.getTiming().duration)
          window.saveWaveFocus = [...(window.saveWaveFocus || []), document.activeElement?.id || document.activeElement?.tagName]
          window.saveWaveMax = Math.max(window.saveWaveMax || 0, document.querySelectorAll('.completion-wave').length)
        }
      }
    }).observe(document.body, {childList: true, subtree: true})
  })
}

const customerSave = page => page.locator('.customer-record-view .phead [data-customer-action="save"]')
const customerName = page => page.locator('#customer-field-customerName')

test('Customers: a confirmed change plays one wave on the record body and keeps values and Saved', async ({page}) => {
  await openCustomer(page, 'expressive')
  await customerName(page).fill('Wave Customer')
  await customerSave(page).click()
  await expect.poll(() => waves(page)).toBe(1)
  expect(await page.evaluate(() => window.saveWaveTarget)).toBe('customer-record-canvas')
  expect(await page.evaluate(() => window.saveWaveDurations)).toContain(980)
  await expect(page.locator('.customer-record-view [data-record-status]')).toContainText('Saved')
  await expect(customerName(page)).toHaveValue('Wave Customer')
  await expect(page.locator('.customer-record-view .completion-wave')).toHaveCount(0, {timeout: 3000})
})

test('Customers: a failed or unchanged save never plays the wave', async ({page}) => {
  await openCustomer(page, 'expressive')
  await customerName(page).fill('')
  await customerSave(page).click()
  await expect(customerName(page)).toHaveAttribute('aria-invalid', 'true')
  expect(await waves(page)).toBe(0)
  await customerName(page).fill('Wave Customer')
  await customerSave(page).click()
  await expect.poll(() => waves(page)).toBe(1)
  await expect(page.locator('.customer-record-view .completion-wave')).toHaveCount(0, {timeout: 3000})
  await page.locator('.customer-record-view .phead [data-customer-action="modify"]').click()
  await customerSave(page).click()
  await page.waitForTimeout(300)
  expect(await waves(page)).toBe(1)
})

test('Customers: full motion saves without the wave', async ({page}) => {
  await openCustomer(page, 'full')
  await customerName(page).fill('Quiet Customer')
  await customerSave(page).click()
  await expect(customerName(page)).toHaveValue('Quiet Customer')
  expect(await waves(page)).toBe(0)
})

test('Customers: focus is not moved by the wave and stays outside its layers', async ({page}) => {
  await openCustomer(page, 'expressive')
  await customerName(page).fill('Focus Customer')
  await customerSave(page).click()
  await expect.poll(() => waves(page)).toBe(1)
  const during = await page.evaluate(() => ({active: document.activeElement?.id || document.activeElement?.tagName, inWave: Boolean(document.activeElement?.closest('.completion-wave'))}))
  await expect(page.locator('.customer-record-view .completion-wave')).toHaveCount(0, {timeout: 3000})
  const after = await page.evaluate(() => document.activeElement?.id || document.activeElement?.tagName)
  expect(during.inWave).toBe(false)
  expect(after).toBe(during.active)
})

test('Customers: repeated Enter on Save confirms once and never starts a second wave', async ({page}) => {
  await openCustomer(page, 'expressive')
  await customerName(page).fill('Repeated Key Customer')
  await customerSave(page).focus()
  await page.keyboard.press('Enter')
  await page.keyboard.press('Enter')
  await expect.poll(() => waves(page)).toBe(1)
  await expect(customerName(page)).toHaveValue('Repeated Key Customer')
  await expect(page.locator('.customer-record-view [data-record-status]')).toContainText('Saved')
})

test('People: repeated Enter on Save confirms once and never starts a second wave', async ({page}) => {
  await openNewPerson(page, 'expressive')
  await page.locator('#person-name-en').fill('Repeated Key Contact')
  await page.locator('.people-record-view [data-panel-save]').focus()
  await page.keyboard.press('Enter')
  await page.keyboard.press('Enter')
  await expect.poll(() => waves(page)).toBe(1)
  await expect(page.locator('.people-record-view')).toContainText('Repeated Key Contact')
})

test('Customers: a second confirmed save replaces the active wave, never stacks', async ({page}) => {
  await openCustomer(page, 'expressive')
  await customerName(page).fill('First Save')
  await customerSave(page).click()
  await expect.poll(() => waves(page)).toBe(1)
  await page.locator('.customer-record-view .phead [data-customer-action="modify"]').click()
  await customerName(page).fill('Second Save')
  await customerSave(page).click()
  await expect.poll(() => waves(page)).toBe(2)
  expect(await page.evaluate(() => window.saveWaveMax)).toBe(1)
  await expect(page.locator('.customer-record-view .completion-wave')).toHaveCount(0, {timeout: 3000})
  await expect(page.locator('.customer-record-view .completion-wave-panel')).toHaveCount(0)
  await expect(customerName(page)).toHaveValue('Second Save')
})

test('Customers: a refresh during the wave leaves no layer and plays no wave', async ({page}) => {
  await openCustomer(page, 'expressive')
  await customerName(page).fill('Refresh Customer')
  await customerSave(page).click()
  await expect.poll(() => waves(page)).toBe(1)
  await page.reload()
  await expect(page.getByTestId('completion-wave')).toHaveCount(0)
  await expect(page.locator('.completion-wave-panel')).toHaveCount(0)
  await page.waitForTimeout(300)
  await expect(page.getByTestId('completion-wave')).toHaveCount(0)
})

test('People: focus stays outside the wave and the wave layer is removed', async ({page}) => {
  await openNewPerson(page, 'expressive')
  await page.locator('#person-name-en').fill('Focus Contact')
  await save(page)
  await expect.poll(() => waves(page)).toBe(1)
  expect(await page.evaluate(() => Boolean(document.activeElement?.closest('.completion-wave')))).toBe(false)
  await expect(page.locator('.people-record-view .completion-wave')).toHaveCount(0, {timeout: 3000})
  await expect(page.locator('.people-record-view .completion-wave-panel')).toHaveCount(0)
})

test('People: saving keeps focus on the record action after the wave', async ({page}) => {
  await openNewPerson(page, 'expressive')
  await page.locator('#person-name-en').fill('Focus-preserved Contact')
  await page.locator('.people-record-view [data-panel-save]').focus()
  await page.locator('.people-record-view [data-panel-save]').press('Enter')
  await expect.poll(() => waves(page)).toBe(1)
  await expect(page.locator('.people-record-view [data-panel-edit]')).toBeFocused()
})

const GEO_URL = process.env.PARITY_URL ?? 'http://127.0.0.1:4173'

async function openNewLocation(page, preference) {
  await page.addInitScript(value => localStorage.setItem('skey-motion', value), preference)
  await boot(page, GEO_URL)
  await openSurface(page, 'geo-list')
  await settle(page)
  await page.locator('#geo-list-add').click()
  await page.evaluate(() => {
    window.saveWaves = 0
    new MutationObserver(records => {
      for (const record of records) for (const node of record.addedNodes) {
        if (node instanceof Element && node.matches('[data-testid="completion-wave"]')) window.saveWaves++
      }
    }).observe(document.body, {childList: true, subtree: true})
  })
}

const saveLocation = page => page.locator('#geo-record-chrome [data-geo-record-action="save"]').click()

test('Geography: a confirmed new location plays one wave in Expressive', async ({page}) => {
  await openNewLocation(page, 'expressive')
  await page.locator('#geo-field-code').fill('WAVE-1')
  await page.locator('#geo-field-name').fill('Wave Location')
  await saveLocation(page)
  await expect.poll(() => waves(page)).toBe(1)
  await expect(page.locator('#geo-field-name')).toHaveValue('Wave Location')
  await expect(page.getByTestId('completion-wave')).toHaveCount(0, {timeout: 3000})
})

test('Geography: a confirmed edit plays one wave in the record body', async ({page}) => {
  await page.addInitScript(value => localStorage.setItem('skey-motion', value), 'expressive')
  await boot(page, GEO_URL)
  await openSurface(page, 'geo-list')
  await settle(page)
  await page.locator('[data-list-open-record="CAI"]').click()
  await page.locator('.geo-record-view [data-geo-record-action="modify"]').last().click()
  await page.locator('#geo-field-name').fill('Wave Location Edit')
  await page.evaluate(() => {
    window.saveWaves = 0
    window.saveWaveTarget = null
    new MutationObserver(records => {
      for (const record of records) for (const node of record.addedNodes) {
        if (node instanceof Element && node.matches('[data-testid="completion-wave"]')) {
          window.saveWaves++
          window.saveWaveTarget = node.parentElement.tagName
        }
      }
    }).observe(document.body, {childList: true, subtree: true})
  })
  await saveLocation(page)
  await expect.poll(() => waves(page)).toBe(1)
  expect(await page.evaluate(() => window.saveWaveTarget)).toBe('SECTION')
  await expect(page.locator('#geo-field-name')).toHaveValue('Wave Location Edit')
  await expect(page.getByTestId('completion-wave')).toHaveCount(0, {timeout: 3000})
})
test('Geography: an invalid new location never plays the wave', async ({page}) => {
  await openNewLocation(page, 'expressive')
  await saveLocation(page)
  await expect(page.locator('#geo-field-code')).toHaveAttribute('aria-invalid', 'true')
  expect(await waves(page)).toBe(0)
})

test('Geography: reverting an edit to the saved value never plays the wave', async ({page}) => {
  await page.addInitScript(value => localStorage.setItem('skey-motion', value), 'expressive')
  await boot(page, GEO_URL)
  await openSurface(page, 'geo-list')
  await settle(page)
  await page.locator('[data-list-open-record="CAI"]').click()
  await page.locator('.geo-record-view [data-geo-record-action="modify"]').last().click()
  const name = page.locator('#geo-field-name')
  const original = await name.inputValue()
  await name.fill(`${original} changed`)
  await name.fill(original)
  await page.evaluate(() => {
    window.saveWaves = 0
    new MutationObserver(records => {
      for (const record of records) for (const node of record.addedNodes) {
        if (node instanceof Element && node.matches('[data-testid="completion-wave"]')) window.saveWaves++
      }
    }).observe(document.body, {childList: true, subtree: true})
  })
  await saveLocation(page)
  await expect(page.locator('#geo-field-name')).toHaveValue(original)
  expect(await waves(page)).toBe(0)
})
test('Geography: full motion saves a location without the wave', async ({page}) => {
  await openNewLocation(page, 'full')
  await page.locator('#geo-field-code').fill('WAVE-2')
  await page.locator('#geo-field-name').fill('Quiet Location')
  await saveLocation(page)
  await expect(page.locator('#geo-field-name')).toHaveValue('Quiet Location')
  expect(await waves(page)).toBe(0)
})

const invoiceSaveButton = page => page.locator('[data-act="Save"]:visible').first()
const invoiceItemField = page => page.locator('#items-body tr[data-item-row] [data-i18n-aria-label="Item"]').first()

async function openInvoiceEdit(page, preference) {
  await blockJsDelivr(page)
  await page.addInitScript(value => localStorage.setItem('skey-motion', value), preference)
  await page.goto('/sales-systems-management/sales-invoices')
  if (await page.locator('#kit-hide').isVisible()) await page.locator('#kit-hide').click()
  await expect(page.locator('.skeleton-overlay:visible')).toHaveCount(0)
  await page.locator('[data-list-open-record="145"]:visible').first().click()
  await expect(page.locator('#canvas-root')).toBeVisible()
  await page.locator('[data-act="Modify"]:visible').first().click()
  await page.evaluate(() => {
    window.saveWaves = 0
    new MutationObserver(records => {
      for (const record of records) for (const node of record.addedNodes) {
        if (node instanceof Element && node.matches('[data-testid="completion-wave"]')) window.saveWaves++
      }
    }).observe(document.body, {childList: true, subtree: true})
  })
}

test('Invoices: a confirmed change plays one wave in Expressive', async ({page}) => {
  await openInvoiceEdit(page, 'expressive')
  await invoiceItemField(page).fill('Wave item')
  await invoiceSaveButton(page).click()
  await expect.poll(() => waves(page)).toBe(1)
  await expect(page.getByTestId('completion-wave')).toHaveCount(0, {timeout: 3000})
})

test('Invoices: a save that fails validation never plays the wave', async ({page}) => {
  await openInvoiceEdit(page, 'expressive')
  await invoiceItemField(page).fill('Draft')
  await invoiceItemField(page).fill('')
  await invoiceSaveButton(page).click()
  await expect(invoiceItemField(page)).toHaveAttribute('aria-invalid', 'true')
  expect(await waves(page)).toBe(0)
})

test('Invoices: an unchanged record cannot save, so no wave starts', async ({page}) => {
  await openInvoiceEdit(page, 'expressive')
  await expect(invoiceSaveButton(page)).toBeDisabled()
  expect(await waves(page)).toBe(0)
})

test('Invoices: reverting an edit to the saved value never plays the wave', async ({page}) => {
  await openInvoiceEdit(page, 'expressive')
  const item = invoiceItemField(page)
  const original = await item.inputValue()
  await item.fill('Temporary invoice item')
  await item.fill(original)
  await invoiceSaveButton(page).click()
  await expect(item).toHaveValue(original)
  expect(await waves(page)).toBe(0)
})

test('Invoices: Save & New plays the wave after the confirmed save', async ({page}) => {
  await openInvoiceEdit(page, 'expressive')
  await page.locator('#mode').selectOption('create', {force: true})
  await invoiceItemField(page).fill('Save and new item')
  await invoiceSaveButton(page).locator('xpath=..').locator('button[aria-haspopup="menu"]:visible').click()
  await page.locator('[data-save="new"]:visible').click()
  await expect.poll(() => waves(page)).toBe(1)
  await expect(page.locator('#mode')).toHaveValue('create')
})

test('Invoices: full motion saves without the wave', async ({page}) => {
  await openInvoiceEdit(page, 'full')
  await invoiceItemField(page).fill('Quiet item')
  await invoiceSaveButton(page).click()
  await page.waitForTimeout(1500)
  expect(await waves(page)).toBe(0)
})
