// Input styles keep labels clear of their values (#59): floating labels rise
// above read-only People values, and inline toggles use the whole field width.
import {expect, test} from '@playwright/test'
import {POS_PATH, openTableOrder, pointCard, preparePos} from './support/pos.mjs'

import {waitForAnimations} from './support/browser.mjs'

const BASE_URL = process.env.PARITY_URL ?? 'http://127.0.0.1:4173'

async function setControl(page, id, value) {
  await page.locator(`#${id}`).evaluate((element, value) => {
    if (element.type === 'checkbox') element.checked = value
    else element.value = value
    element.dispatchEvent(new Event('change', {bubbles: true}))
  }, value)
}

async function openRecord(page, testInfo, {path, record, width, style}) {
  await page.setViewportSize({width, height: 844})
  await page.route('https://cdn.jsdelivr.net/**', route => route.abort())
  await page.goto(`${BASE_URL}${path}`)
  await expect(page.locator('.skeleton-overlay')).toBeHidden()
  await setControl(page, 'rtl', Boolean(testInfo.project.use.rtl))
  await page.locator(record).filter({visible: true}).first().evaluate(control => control.click())
  await setControl(page, 'input-style', style)
}

test('floating labels stay clear of read-only People values', async ({page}, testInfo) => {
  test.skip(!['desktop', 'mobile-rtl'].includes(testInfo.project.name), 'One run per direction.')
  await openRecord(page, testInfo, {path: '/help-screens/people-data', record: '.people-view [data-row-open]', width: 1440, style: 'floated'})
  await expect(page.locator('.people-record-view .rec-field > p').first()).toBeVisible()
  const covered = await page.evaluate(() =>
    [...document.querySelectorAll('.people-record-view .rec-field > p')].filter(value => value.getClientRects().length).flatMap(value => {
      const label = value.parentElement.querySelector(':scope > label').getBoundingClientRect()
      const range = document.createRange()
      range.selectNodeContents(value)
      const text = range.getBoundingClientRect()
      const overlap = Math.max(0, Math.min(label.right, text.right) - Math.max(label.left, text.left)) * Math.max(0, Math.min(label.bottom, text.bottom) - Math.max(label.top, text.top))
      return overlap > 1 ? [value.parentElement.querySelector('label').textContent.trim()] : []
    })
  )
  expect(covered).toEqual([])
})

// Dialog fields that are not a wrapping label still follow every input style (#93).
async function openListDialog(page, testInfo, {open, style}) {
  await page.setViewportSize({width: 1440, height: 844})
  await page.route('https://cdn.jsdelivr.net/**', route => route.abort())
  await page.goto(`${BASE_URL}/sales-systems-management/sales-invoices`)
  await expect(page.locator('.skeleton-overlay')).toBeHidden()
  await setControl(page, 'rtl', Boolean(testInfo.project.use.rtl))
  await setControl(page, 'input-style', style)
  if (open === 'export') {
    await page.locator('.data-page-manage > summary').filter({visible: true}).first().click()
    await page.locator('[data-list-manage-action="export"]').first().evaluate(control => control.click())
    return page.locator('#data-export-scrim .dlg')
  }
  await setControl(page, 'filter-mode', 'modal')
  await page.locator('[data-list-open-filters]').filter({visible: true}).first().click()
  return page.locator('.geo-filter-modal')
}

const readFields = fields =>
  fields.map(field => {
    const label = field.querySelector(':scope > :is(label, span):first-child')
    const control = field.querySelector('input, select')
    const text = label.getBoundingClientRect()
    const box = control.getBoundingClientRect()
    const look = getComputedStyle(label)
    return {
      gap: Math.round(box.top - text.bottom),
      beside: text.right <= box.left + 0.5 || box.right <= text.left + 0.5,
      onBorder: text.top < box.top && text.bottom > box.top && text.left >= box.left && text.right <= box.right,
      look: `${look.fontSize} ${look.color}`,
      named: control.labels.length > 0 || Boolean(control.getAttribute('aria-label')),
    }
  })

const DIALOG_FIELDS = [
  {name: 'export fields', open: 'export', fields: '.rec-field'},
  {name: 'date filter', open: 'filter', fields: '.geo-filter-fields .data-filter-modal-date'},
]

for (const dialog of DIALOG_FIELDS) {
  for (const style of ['default', 'floated', 'inline']) {
    test(`${dialog.name} follow the ${style} input style`, async ({page}, testInfo) => {
      test.skip(!['desktop', 'mobile-rtl'].includes(testInfo.project.name), 'One run per direction.')
      const root = await openListDialog(page, testInfo, {open: dialog.open, style})
      await expect(root.locator(dialog.fields).first()).toBeVisible()
      await page.mouse.move(0, 0)
      await waitForAnimations(root)
      const readings = await root.locator(dialog.fields).evaluateAll(readFields)
      expect(readings.length).toBeGreaterThan(0)
      for (const reading of readings) {
        expect(reading.named).toBe(true)
        if (style === 'default') expect(reading.gap).toBe(4)
        if (style === 'floated') expect(reading.onBorder).toBe(true)
        if (style === 'inline') expect(reading.beside).toBe(true)
      }
      if (dialog.open === 'filter') {
        const [sibling] = await root.locator('.geo-filter-fields label.rec-field').first().evaluateAll(readFields)
        for (const reading of readings) expect(reading.look).toBe(sibling.look)
      }
    })
  }
}

// Reveals each field in turn and lists the labels whose text is cut off.
const cutLabels = () =>
  [...document.querySelectorAll('.rec-field > label, .rec-field > span:first-child')].flatMap(label => {
    if (label.classList.contains('sr-only') || !label.textContent.trim()) return []
    const restore = []
    for (let node = label; node && node !== document.body; node = node.parentElement) {
      if (node.hidden) {
        node.hidden = false
        restore.push(() => (node.hidden = true))
      }
      if (getComputedStyle(node).display === 'none') {
        const previous = node.style.display
        node.style.display = 'block'
        restore.push(() => (node.style.display = previous))
      }
    }
    const cut = label.clientWidth > 1 && label.scrollWidth > label.clientWidth + 1
    restore.reverse().forEach(undo => undo())
    return cut ? [label.textContent.trim().replace(/\s+/g, ' ')] : []
  })

test('inline labels show their whole text', async ({page}, testInfo) => {
  test.skip(!['desktop', 'mobile-rtl'].includes(testInfo.project.name), 'One run per direction.')
  await openRecord(page, testInfo, {path: '/customers/list', record: '[data-list-open-record]', width: 1440, style: 'inline'})
  expect(await page.evaluate(cutLabels)).toEqual([])
})

// How many pixels the selected option needs beyond the width its select has.
const valueCut = control => {
  const probe = control.cloneNode(true)
  probe.removeAttribute('id')
  probe.style.cssText = 'position:absolute;width:max-content;min-width:0;visibility:hidden'
  ;[...probe.options].filter((option, index) => index !== control.selectedIndex).forEach(option => option.remove())
  control.parentElement.append(probe)
  const needed = probe.getBoundingClientRect().width
  probe.remove()
  return Math.max(0, Math.round(needed - control.getBoundingClientRect().width))
}

async function openPoint(page, testInfo, width) {
  await page.setViewportSize({width, height: 844})
  await preparePos(page)
  await page.goto(`${BASE_URL}${POS_PATH}`)
  await expect(page.locator('.skeleton-overlay')).toBeHidden()
  await setControl(page, 'rtl', Boolean(testInfo.project.use.rtl))
  await setControl(page, 'input-style', 'inline')
  await pointCard(page, 'main-hall').evaluate(control => control.click())
}

async function openOrder(page, testInfo) {
  await openPoint(page, testInfo, 1440)
  await openTableOrder(page, 'A3')
  await expect(page.locator('#pos-pay')).toBeAttached()
}

test('the POS customer name fits in the inline style', async ({page}, testInfo) => {
  test.skip(!['desktop', 'mobile-rtl'].includes(testInfo.project.name), 'One run per direction.')
  await openOrder(page, testInfo)
  // The customer is a text input you can search in, so its value must not be cut.
  expect(await page.locator('#pos-customer').evaluate(input => input.scrollWidth - input.clientWidth)).toBeLessThanOrEqual(0)
})

test('the reservation time and guests keep room for their values on a phone in the inline style', async ({page}, testInfo) => {
  test.skip(!['desktop', 'mobile-rtl'].includes(testInfo.project.name), 'One run per direction.')
  await openPoint(page, testInfo, 390)
  await page.locator('.pos-view [data-action="reserve-new"]').evaluate(control => control.click())
  await expect(page.locator('#pos-res-time')).toBeVisible()
  for (const selector of ['#pos-res-time', '#pos-res-guests']) {
    expect(await page.locator(selector).evaluate(control => control.getBoundingClientRect().width)).toBeGreaterThan(120)
  }
})

for (const width of [390, 1440]) {
  test(`the unit drawer values fit in the inline style at ${width}px`, async ({page}, testInfo) => {
    test.skip(!['desktop', 'mobile-rtl'].includes(testInfo.project.name), 'One run per direction.')
    await openRecord(page, testInfo, {path: '/customers/list', record: '[data-list-open-record]', width, style: 'inline'})
    for (const selector of ['.customer-record-view .phead [data-customer-action="modify"]', '[data-customer-lookup="operationUnit"]', '#customer-lookup-menu [data-customer-lookup-action="add"]']) {
      await page.locator(selector).first().evaluate(control => control.click())
    }
    await expect(page.locator('#customer-unit-timezone')).toBeVisible()
    expect(await page.locator('#customer-unit-timezone').evaluate(valueCut)).toBe(0)
    expect(await page.locator('#customer-unit-parent').evaluate(valueCut)).toBe(0)
  })
}

test('the POS discount value looks like a field in the inline style', async ({page}, testInfo) => {
  test.skip(!['desktop', 'mobile-rtl'].includes(testInfo.project.name), 'One run per direction.')
  await openOrder(page, testInfo)
  await page.locator('#pos-pay').evaluate(control => control.click())
  const value = page.locator('#pos-discount')
  await expect(value).toBeVisible()
  await page.mouse.move(0, 0)
  const reading = await value.evaluate(control => {
    const look = getComputedStyle(control)
    return {
      line: look.borderBottomColor,
      width: parseFloat(look.borderBottomWidth),
      fill: Math.round(control.parentElement.getBoundingClientRect().width - control.getBoundingClientRect().width),
    }
  })
  expect(reading.width).toBeGreaterThan(0)
  expect(reading.line).not.toBe('rgba(0, 0, 0, 0)')
  expect(reading.fill).toBe(0)
})

const TOGGLES = [
  {name: 'invoice', path: '/sales-systems-management/sales-invoices', label: /Calculate Tax On Free Qty|الكمية المجانية/},
  {name: 'customer', path: '/customers/list', label: /Inactivation In Sales Order|أوامر البيع/},
]

for (const screen of TOGGLES) {
  for (const width of [320, 390, 768, 1440]) {
    test(`${screen.name} inline toggle keeps its label and switch inside at ${width}px`, async ({page}, testInfo) => {
      test.skip(!['desktop', 'mobile-rtl'].includes(testInfo.project.name), 'One run per direction.')
      await openRecord(page, testInfo, {path: screen.path, record: '[data-list-open-record]', width, style: 'inline'})
      const toggle = page.locator('label.customer-dialog-toggle').filter({hasText: screen.label}).first()
      await toggle.evaluate(element => {
        for (let node = element; node; node = node.parentElement) if (node.hidden) node.hidden = false
      })
      const reading = await toggle.evaluate(element => {
        const box = element.getBoundingClientRect()
        const range = document.createRange()
        range.selectNodeContents([...element.querySelectorAll('span')].find(span => span.textContent.trim()))
        const text = range.getBoundingClientRect()
        const trackElement = [...element.querySelectorAll('span')].filter(span => !span.textContent.trim() && span.getClientRects().length).at(-1)
        const track = trackElement.getBoundingClientRect()
        const thumb = getComputedStyle(trackElement, '::after')
        const inside = rect => rect.width > 0 && rect.left >= box.left - 0.5 && rect.right <= box.right + 0.5 && rect.top >= box.top - 0.5 && rect.bottom <= box.bottom + 0.5
        const field = element.closest('.rec-field:not(.customer-dialog-toggle)') ?? element
        return {
          text: inside(text),
          track: inside(track),
          fullWidth: Math.abs(field.getBoundingClientRect().width - box.width) < 1,
          trackSize: [Math.round(track.width), Math.round(track.height)],
          thumbSize: [parseFloat(thumb.width), parseFloat(thumb.height)],
        }
      })
      expect(reading).toEqual({text: true, track: true, fullWidth: true, trackSize: [32, 16], thumbSize: [12, 12]})
    })
  }
}
