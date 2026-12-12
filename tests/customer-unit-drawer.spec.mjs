// Narrow-screen layout of the Customer add dialogs: Add Operation Unit (#50),
// Add Parent Unit and Add Customer Type (#51). Below the sm breakpoint each
// General grid has one column, so every field must fill it. A field that keeps
// `grid-column: span 3` there creates two more columns and squeezes the first
// one. In the unit drawer that hid Parent Unit and covered its picker button
// with the next field.

import {test, expect} from '@playwright/test'
import {boot, openSurface, settle} from './support/browser.mjs'

const BASE_URL = process.env.PARITY_URL ?? 'http://127.0.0.1:4173'

async function openLookupAdd(page, lookup) {
  await boot(page, BASE_URL)
  await openSurface(page, 'customer-record')
  await settle(page)
  await page.locator('#customer-mode').selectOption('edit', {force: true})
  await settle(page)
  await page.locator(`[data-customer-lookup="${lookup}"]`).first().click()
  await page.locator('[data-customer-lookup-action="add"]').click()
}

async function openUnitDrawer(page) {
  await openLookupAdd(page, 'operationUnit')
  const drawer = page.locator('#customer-unit-drawer-scrim .customer-unit-drawer')
  await expect(drawer).toBeVisible()
  return drawer
}

const dialogs = {
  'Add Operation Unit': async page => {
    const drawer = await openUnitDrawer(page)
    return drawer.locator('.customer-unit-general .customer-form-grid')
  },
  'Add Parent Unit': async page => {
    await openUnitDrawer(page)
    await page.locator('#customer-unit-parent-trigger').click()
    await page.locator('#customer-unit-lookup-menu [data-customer-lookup-action="add"]').click()
    return page.locator('#customer-parent-unit-drawer-scrim .customer-form-grid')
  },
  'Add Customer Type': async page => {
    await openLookupAdd(page, 'customerType')
    return page.locator('#customer-type-add-scrim .customer-form-grid')
  },
}

for (const [name, open] of Object.entries(dialogs)) {
  for (const width of [320, 390, 480, 767]) {
    test(`${name}: every General field fills the single column at ${width}px`, async ({page}) => {
      const grid = await open(page)
      await expect(grid).toBeVisible()
      await page.setViewportSize({width, height: 844})
      await settle(page)
      const narrowed = await grid.evaluate(element => {
        const style = getComputedStyle(element)
        const column = element.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)
        return [...element.children]
          .map(field => ({
            field: field.textContent.trim().split(/\s{2,}|\n/)[0],
            missing: Math.round(column - field.getBoundingClientRect().width),
          }))
          .filter(({missing}) => Math.abs(missing) > 1)
      })
      expect(narrowed).toEqual([])
    })
  }
}

test('the Parent Unit hierarchy button opens the unit picker at 390px', async ({page}, info) => {
  const drawer = await openUnitDrawer(page)
  await page.setViewportSize({width: 390, height: 844})
  await settle(page)
  const button = drawer.locator('[data-unit-picker-open="customer-unit-parent"]')
  if (info.project.use.hasTouch) await button.tap({timeout: 5000})
  else await button.click({timeout: 5000})
  await expect(page.locator('#unit-picker-scrim .dlg')).toBeVisible()
})

test('the unit drawers keep their side panel and fill the phone', async ({page}) => {
  const drawer = await openUnitDrawer(page)
  await page.locator('#customer-unit-parent-trigger').click()
  await page.locator('#customer-unit-lookup-menu [data-customer-lookup-action="add"]').click()
  const nested = page.locator('#customer-parent-unit-drawer-scrim .customer-unit-drawer')
  await expect(nested).toBeVisible()
  await settle(page)

  const widthOf = locator => locator.evaluate(element => Math.round(element.getBoundingClientRect().width))
  const viewportWidth = page.viewportSize().width
  if (viewportWidth < 480) {
    expect(await widthOf(drawer)).toBe(viewportWidth)
    expect(await widthOf(nested)).toBe(viewportWidth)
  } else {
    expect(await widthOf(drawer)).toBe(Math.round(viewportWidth * 0.8))
    expect(await widthOf(nested)).toBe(Math.round(viewportWidth * 0.6))
  }
})

test('Add Location marks empty required fields invalid and clears them when filled', async ({page}) => {
  await openUnitDrawer(page)
  await page.locator('#customer-unit-location-trigger').click()
  await page.locator('#customer-unit-lookup-menu [data-customer-lookup-action="add"]').click()
  const dialog = page.locator('#customer-location-add-scrim')
  await expect(dialog).toBeVisible()
  const code = page.locator('#customer-location-code')
  const name = page.locator('#customer-location-name')
  await page.locator('#customer-location-add-save').click()
  for (const input of [code, name]) {
    await expect(input).toHaveAttribute('aria-invalid', 'true')
    await expect(input).toHaveAttribute('aria-describedby', `${await input.getAttribute('id')}-error`)
  }
  const danger = await code.evaluate(element => getComputedStyle(element).getPropertyValue('--danger').trim())
  const borderColor = await code.evaluate(element => getComputedStyle(element).borderTopColor)
  const dangerColor = await code.evaluate((element, value) => {
    element.style.setProperty('outline-color', value)
    const resolved = getComputedStyle(element).outlineColor
    element.style.removeProperty('outline-color')
    return resolved
  }, danger)
  expect(borderColor).toBe(dangerColor)
  await code.fill('LOC-1')
  await page.locator('#customer-location-add-save').click()
  await expect(code).not.toHaveAttribute('aria-invalid')
  await expect(code).not.toHaveAttribute('aria-describedby')
  await expect(name).toHaveAttribute('aria-invalid', 'true')
})
