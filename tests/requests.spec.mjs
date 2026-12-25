import {test, expect} from '@playwright/test'
import {boot, settle} from './support/browser.mjs'

const BASE_URL = process.env.PARITY_URL ?? 'http://127.0.0.1:4173'
const ROUTE = '/experimental/employee-requests'

async function openRequests(page, variant = 'modal') {
  await boot(page, BASE_URL)
  await page.goto(`${BASE_URL}${ROUTE}?variant=${variant}`)
  await expect(page.locator('.requests-view')).toBeVisible()
  await settle(page)
}

const decisionDialog = page => page.locator('[role="dialog"][aria-labelledby="request-decision-title"]')

const openFirstRow =async (page, id = 'REQ-1042') => {
  await page.locator(`[data-open="${id}"]:visible`).first().click()
  const dialog = page.locator('[role="dialog"][aria-labelledby="request-title"]')
  await expect(dialog).toBeVisible()
  return dialog
}

for (const variant of ['modal', 'drawer']) {
  test(`${variant}: renders at ADS width on desktop and fills viewport on 390px`, async ({page}) => {
    await openRequests(page, variant)
    const dialog = await openFirstRow(page)
    const box = await dialog.boundingBox()
    const {width, height} = page.viewportSize()
    if (width >= 1024) {
      expect(Math.round(box.width)).toBe(variant === 'modal' ? 968 : 600)
    } else if (width < 480) {
      expect(Math.round(box.width)).toBe(width)
      expect(Math.round(box.height)).toBe(height)
    }
  })

  test(`${variant}: footer More actions uses shared .menu/.mlist with keyboard and Escape layering`, async ({page}) => {
    await openRequests(page, variant)
    const dialog = await openFirstRow(page)
    const more = dialog.locator('footer .menu > button[data-fk="more"]')
    await expect(more).toBeVisible()
    // No invented <details> dropdown, and the header keeps only Close.
    await expect(dialog.locator('details')).toHaveCount(0)
    await expect(dialog.locator('.dhd button')).toHaveCount(1)

    await more.click()
    const menu = dialog.locator('footer .mlist[role="menu"]')
    await expect(menu).toBeVisible()
    await expect(more).toHaveAttribute('aria-expanded', 'true')

    // Escape closes the menu first without closing the dialog.
    await page.keyboard.press('Escape')
    await expect(menu).toBeHidden()
    await expect(dialog).toBeVisible()
    await expect(more).toBeFocused()

    // ArrowDown opens from keyboard and moves focus into the menu items.
    await more.press('ArrowDown')
    await expect(menu).toBeVisible()
    const focusedRole = await page.evaluate(() => document.activeElement?.getAttribute('role'))
    expect(focusedRole).toBe('menuitem')

    // Choosing an action opens the decision dialog; Escape closes it first, then the record.
    await page.keyboard.press('Enter')
    const decision = decisionDialog(page)
    await expect(decision.locator('#request-reason')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(decision).toHaveCount(0)
    await expect(dialog).toBeVisible()
    await expect(more).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
  })

  test(`${variant}: +N approvers overflow uses shared menu popover`, async ({page}) => {
    await openRequests(page, variant)
    const dialog = await openFirstRow(page, 'REQ-1042')
    const moreApprovers = dialog.locator('[data-fk="approvers-more-2"]')
    await expect(moreApprovers).toBeVisible()
    await moreApprovers.click()
    const popover = moreApprovers.locator('xpath=following-sibling::div[contains(@class,"mlist")]')
    await expect(popover).toBeVisible()
    // Only the people the stack has no room for: eight approvers, five faces.
    const rows = popover.locator('[data-person]')
    await expect(rows).toHaveCount(3)
    const touch = await page.evaluate(() => matchMedia('(pointer: coarse)').matches)
    await rows.first()[touch ? 'tap' : 'hover']()
    await expect(page.locator('#request-person-card')).toBeVisible()
    await expect(popover).toBeVisible()
    // The card opens clear of the list, so every name stays readable.
    await expect.poll(async () => {
      const [a, b] = [await page.locator('#request-person-card').boundingBox(), await popover.boundingBox()]
      return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
    }).toBe(false)
    await rows.first().focus()
    // Escape peels one layer at a time: a card still showing goes first, then the list.
    if (await page.locator('#request-person-card').count()) {
      await page.keyboard.press('Escape')
      await expect(page.locator('#request-person-card')).toHaveCount(0)
      await expect(popover).toBeVisible()
    }
    await page.keyboard.press('Escape')
    await expect(popover).toBeHidden()
    await expect(page.locator('#request-person-card')).toHaveCount(0)
    await expect(dialog).toBeVisible()
  })

  test(`${variant}: stuck tabs leave no gap for content to show through`, async ({page}) => {
    await openRequests(page, variant)
    const dialog = await openFirstRow(page, 'REQ-1042')
    await dialog.locator('[data-stage-toggle="0"]').click()
    const gap = () => dialog.locator('.rec-tabs').evaluate(tabs => {
      let scroller = tabs.parentElement
      while (!/auto|scroll/.test(getComputedStyle(scroller).overflowY)) scroller = scroller.parentElement
      // Far enough that the tabs have to stick.
      scroller.scrollTop += tabs.getBoundingClientRect().top - scroller.getBoundingClientRect().top + 120
      return Math.abs(tabs.getBoundingClientRect().top - scroller.getBoundingClientRect().top)
    })
    await expect.poll(gap).toBeLessThanOrEqual(1)
  })

  test(`${variant}: Approval path and History tabs support keyboard switching`, async ({page}) => {
    await openRequests(page, variant)
    const dialog = await openFirstRow(page)
    const pathTab = dialog.locator('#request-tab-path')
    const historyTab = dialog.locator('#request-tab-history')
    await expect(pathTab).toHaveAttribute('aria-selected', 'true')
    await pathTab.focus()
    await page.keyboard.press('ArrowRight')
    await expect(historyTab).toHaveAttribute('aria-selected', 'true')
    await expect(dialog.locator('#request-panel-history')).toBeVisible()
    await page.keyboard.press('ArrowLeft')
    await expect(pathTab).toHaveAttribute('aria-selected', 'true')
  })

  test(`${variant}: mandatory reason validation and approve flow mutate state`, async ({page}) => {
    await openRequests(page, variant)
    const dialog = await openFirstRow(page, 'REQ-1042')
    const decision = decisionDialog(page)
    await dialog.locator('[data-fk="act-reject"]').click()
    await expect(decision).toHaveAttribute('data-tone', 'danger')
    await decision.locator('[data-fk="confirm"]').click()
    await expect(decision.locator('#request-reason')).toBeFocused()
    await expect(decision.locator('#request-reason')).toHaveAttribute('aria-invalid', 'true')

    await decision.locator('[data-fk="cancel"]').click()
    await expect(decision).toHaveCount(0)
    await dialog.locator('footer [data-fk="more"]').click()
    await dialog.locator('[data-fk="act-return"]').click()
    await expect(decision).toHaveAttribute('data-tone', 'warning')
    await decision.locator('[data-fk="decision-close"]').click()
    await dialog.locator('[data-fk="act-approve"]').click()
    await expect(decision).toHaveAttribute('data-tone', 'success')
    await decision.locator('[data-fk="confirm"]').click()
    await expect(decision).toHaveCount(0)
    await expect(page.locator('#toasts > *').first()).toBeVisible()
  })

  test(`${variant}: the footer shows at most "…", one secondary action and the main one last`, async ({page}) => {
    await openRequests(page, variant)
    const dialog = await openFirstRow(page)
    const order = await dialog.locator('footer > span:last-child').evaluate(node =>
      [...node.querySelectorAll('button')].filter(b => !b.closest('.mlist')).map(b => b.dataset.fk))
    expect(order).toEqual(['more', 'act-reject', 'act-approve'])
  })

  test(`${variant}: a note stays with the action it was written for`, async ({page}) => {
    await openRequests(page, variant)
    const dialog = await openFirstRow(page)
    const decision = decisionDialog(page)
    await dialog.locator('[data-fk="act-reject"]').click()
    await decision.locator('#request-reason').fill('Missing receipt')
    await decision.locator('[data-fk="cancel"]').click()
    await dialog.locator('[data-fk="act-approve"]').click()
    await expect(decision.locator('#request-reason')).toHaveValue('')
    await decision.locator('[data-fk="cancel"]').click()
    await dialog.locator('[data-fk="act-reject"]').click()
    await expect(decision.locator('#request-reason')).toHaveValue('Missing receipt')
  })

  test(`${variant}: deciding keeps the record scrolled where it was`, async ({page}) => {
    // Short enough that the record has something to scroll.
    await page.setViewportSize({width: page.viewportSize().width, height: 520})
    await openRequests(page, variant)
    const dialog = await openFirstRow(page)
    const scrolled =() => dialog.locator('[data-scroll]').evaluateAll(nodes => nodes.map(node => node.scrollTop))
    await dialog.locator('[data-scroll]').evaluateAll(nodes => nodes.forEach(node => { node.scrollTop = 120 }))
    const before = await scrolled()
    expect(before.some(top => top > 0)).toBe(true)
    await dialog.locator('[data-fk="act-approve"]').click()
    await decisionDialog(page).locator('[data-fk="cancel"]').click()
    expect(await scrolled()).toEqual(before)
  })

  test(`${variant}: Arabic RTL keeps menu in viewport with no horizontal overflow and Latin digits`, async ({page}) => {
    await page.addInitScript(() => localStorage.setItem('skey-proto-language', 'ar'))
    await openRequests(page, variant)
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
    const dialog = await openFirstRow(page, 'REQ-1042')
    const more = dialog.locator('footer .menu > button[data-fk="more"]')
    await more.click()
    const menu = dialog.locator('footer .mlist[role="menu"]')
    await expect(menu).toBeVisible()
    const bounds = await menu.boundingBox()
    const vw = page.viewportSize().width
    expect(bounds.x).toBeGreaterThanOrEqual(0)
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(vw + 1)

    const text = await dialog.innerText()
    expect(text).toMatch(/REQ-1042/)
    expect(text).not.toMatch(/[\u0660-\u0669]/)

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)
    expect(overflow).toBe(false)
  })
}

const setScale = (page, value) => page.evaluate(value => {
  const select = document.getElementById('interface-scale')
  select.value = value
  select.dispatchEvent(new Event('change', {bubbles: true}))
}, value)

for (const variant of ['modal', 'drawer']) {
  test(`${variant}: the record and the person card follow the interface scale`, async ({page}) => {
    await openRequests(page, variant)
    await setScale(page, '125')
    const dialog = await openFirstRow(page)
    await expect(dialog).toHaveCSS('zoom', '1.25')
    const {width} = page.viewportSize()
    await expect.poll(async () => Math.round((await dialog.boundingBox()).width)).toBeLessThanOrEqual(width)
    await dialog.locator('[data-person]:visible').first().click()
    const card = page.locator('#request-person-card')
    // The card sits inside the record, so it takes the record's scale once.
    await expect.poll(() => card.evaluate(node => node.currentCSSZoom)).toBe(1.25)
    const box = await card.boundingBox()
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(width + 1)
  })

  test(`${variant}: a request on its own has no pager and Alt+Left stays on the page`, async ({page}) => {
    await openRequests(page, variant)
    await page.locator('#request-search').fill('REQ-1042')
    const dialog = await openFirstRow(page)
    await expect(dialog.locator('footer .pager')).toHaveCount(0)
    const prevented = await dialog.evaluate(node => {
      const event = new KeyboardEvent('keydown', {key: 'ArrowLeft', altKey: true, bubbles: true, cancelable: true})
      node.dispatchEvent(event)
      return event.defaultPrevented
    })
    expect(prevented).toBe(true)
  })
}

test('drawer: the panel slides out with its scrim when closed', async ({page}, testInfo) => {
  test.skip(testInfo.project.name.includes('reduced-motion'), 'Reduced motion keeps the fade and drops the slide')
  // The projects ask for reduced motion; this is about the full one.
  await page.emulateMedia({reducedMotion: 'no-preference'})
  await openRequests(page, 'drawer')
  const dialog = await openFirstRow(page)
  await dialog.locator('[data-fk="close"]').click()
  const moving = await page.evaluate(() => document.getAnimations().map(a => a.effect.target.tagName))
  expect(moving).toContain('ASIDE')
})

test('modal: dark mode and forced-colors render cleanly without overflow', async ({page}) => {
  await openRequests(page, 'modal')
  await page.emulateMedia({colorScheme: 'dark', forcedColors: 'active'})
  const dialog = await openFirstRow(page)
  const overflow = await dialog.evaluate(el => el.scrollWidth > el.clientWidth + 1)
  expect(overflow).toBe(false)
})

for (const variant of ['modal', 'drawer']) {
  test(`${variant}: the app record pager in the footer moves between requests`, async ({page}) => {
    await openRequests(page, variant)
    // The default tab holds only the requests awaiting this viewer; "All" has several to page through.
    await page.locator('.requests-view [data-view-switch] [data-value="all"]').click()
    const dialog = await openFirstRow(page)
    const pager = dialog.locator('footer .pager')
    const title = dialog.locator('#request-title')
    const first = await title.innerText()
    const start = Number(await pager.locator('.pg-i').inputValue())
    await pager.locator('.pg-i').fill('1')
    await pager.locator('.pg-i').press('Enter')
    await expect(pager.locator('.pg-p')).toBeDisabled()
    await pager.locator('.pg-n').click()
    await expect(pager.locator('.pg-i')).toHaveValue('2')
    await pager.locator('.pg-l').click()
    await expect(pager.locator('.pg-n')).toBeDisabled()
    await pager.locator('.pg-i').fill(String(start))
    await pager.locator('.pg-i').press('Enter')
    await expect(title).toHaveText(first)
    await pager.locator('.pg-i').fill('1')
    await pager.locator('.pg-i').press('Enter')
    await dialog.focus()
    await page.keyboard.press('Alt+ArrowRight')
    await expect(pager.locator('.pg-i')).toHaveValue('2')
  })

  test(`${variant}: the footer menu stays on screen at every interface scale`, async ({page}) => {
    await openRequests(page, variant)
    const dialog = await openFirstRow(page)
    for (const scale of ['0.9', '1', '1.25']) {
      await page.evaluate(value => document.documentElement.style.setProperty('--ui-scale', value), scale)
      const more = dialog.locator('footer [data-fk="more"]')
      await more.click()
      const menu = dialog.locator('footer .mlist[role="menu"]')
      await expect(menu).toBeVisible()
      await settle(page)
      const list = await menu.boundingBox()
      const button = await more.boundingBox()
      const {width, height} = page.viewportSize()
      expect(list.x, `left at ${scale}`).toBeGreaterThanOrEqual(-1)
      expect(list.x + list.width, `right at ${scale}`).toBeLessThanOrEqual(width + 1)
      expect(list.y, `top at ${scale}`).toBeGreaterThanOrEqual(-1)
      expect(list.y + list.height, `bottom at ${scale}`).toBeLessThanOrEqual(height + 1)
      // It opens from its button, not somewhere else on the screen.
      expect(Math.abs(list.y + list.height - button.y), `gap at ${scale}`).toBeLessThan(24)
      await page.keyboard.press('Escape')
    }
  })

  test(`${variant}: an attachment can be viewed and downloaded`, async ({page}) => {
    await openRequests(page, variant)
    const dialog = await openFirstRow(page)
    const view = dialog.locator('[data-view-file="school-invoice.pdf"]')
    await view.click()
    const preview = page.locator('[role="dialog"][aria-labelledby="request-preview-title"]')
    await expect(preview).toBeVisible()
    const [file] = await Promise.all([page.waitForEvent('download'), preview.locator('[data-fk="preview-download"]').click()])
    expect(file.suggestedFilename()).toBe('school-invoice.pdf')
    await page.keyboard.press('Escape')
    await expect(preview).toBeHidden()
    await expect(dialog).toBeVisible()
    await expect(view).toBeFocused()
  })

  test(`${variant}: a dialog keeps the app font while it leaves`, async ({page}) => {
    await page.emulateMedia({reducedMotion: 'no-preference'})
    await openRequests(page, variant)
    await page.evaluate(() => { document.body.style.fontFamily = 'monospace' })
    const dialog = await openFirstRow(page)
    await settle(page)
    await dialog.locator('[data-fk="close"]').click()
    const leaving = await page.evaluate(() => {
      const title = document.getElementById('request-title')
      return title && getComputedStyle(title).fontFamily
    })
    expect(leaving).toBe('monospace')
  })

  test(`${variant}: a stage expands to its actions and stays open across tabs`, async ({page}) => {
    await openRequests(page, variant)
    const dialog = await openFirstRow(page)
    const toggle = dialog.locator('[data-stage-toggle="0"]')
    const rounds = dialog.locator('#request-actions-0')
    await expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await expect(rounds).toBeHidden()
    // Stages the request has not reached have nothing to open.
    await expect(dialog.locator('[data-stage-toggle="3"]')).toHaveCount(0)
    // Opening a stage must not move its header, or the pointer lands on something else.
    await toggle.scrollIntoViewIfNeeded()
    const before = await toggle.boundingBox()
    await toggle.click()
    await settle(page)
    expect((await toggle.boundingBox()).y).toBeCloseTo(before.y, 0)
    await toggle.click()
    await toggle.focus()
    await page.keyboard.press('Enter')
    await expect(toggle).toHaveAttribute('aria-expanded', 'true')
    // One list, oldest first, including the return made from the next stage.
    const actions = rounds.locator('ol > li')
    await expect(actions).toHaveCount(8)
    const times = (await actions.allInnerTexts()).map(text => text.match(/\d{4}-\d\d-\d\d \d\d:\d\d/)[0])
    expect(times).toEqual([...times].sort())
    await dialog.locator('[data-approval-tab="history"]').click()
    await dialog.locator('[data-approval-tab="path"]').click()
    await expect(rounds).toBeVisible()
    expect(await dialog.evaluate(el => el.scrollWidth > el.clientWidth + 1)).toBe(false)
    await dialog.locator('[data-stage-toggle="0"]').click()
    await expect(rounds).toBeHidden()
  })

  test(`${variant}: compact density tightens the record`, async ({page}) => {
    await openRequests(page, variant)
    const dialog = await openFirstRow(page)
    const stage = dialog.locator('ol > li').first()
    const regular = (await stage.boundingBox()).height
    await page.evaluate(() => document.body.classList.add('density-compact'))
    await expect.poll(async () => (await stage.boundingBox()).height).toBeLessThan(regular)
  })

  test(`${variant}: the approver row shows the times and buzzes once, and the card is only about the person`, async ({page}, info) => {
    test.skip(info.project.name === 'mobile-rtl', 'asserts English labels')
    await openRequests(page, variant)
    const dialog = await openFirstRow(page)
    await dialog.locator('[data-stage-toggle="2"]').click()
    const row = dialog.locator('#request-actions-2 li', {has: page.locator('[data-person="mona"]')})
    await expect(row.locator('dl')).toBeHidden()
    await row.locator('[data-times="2-mona"]').click()
    await expect(row.locator('dt')).toHaveText(['Sent time', 'Waiting duration'])
    await expect(row.locator('dd').first()).toHaveText('2026-12-22 11:00')
    await row.locator('[data-buzz="mona"]').click()
    await expect(row.locator('[data-buzz="mona"]')).toBeDisabled()
    await row.locator('[data-person="mona"]').click()
    const card = page.locator('#request-person-card')
    await expect(card).toContainText('Finance manager')
    await expect(card.locator('dt, button')).toHaveCount(0)
  })

  test(`${variant}: an internal message is logged on the stage and opens in Mail`, async ({page}) => {
    await openRequests(page, variant)
    const dialog = await openFirstRow(page)
    const stage = dialog.locator('ol > li').first()
    // The status sits in the stage's title row, not beside the person.
    await expect(stage.locator('[data-stage-toggle="0"] .badge')).toBeVisible()
    await expect(stage.locator('[data-person="hoda"] .badge:not([aria-hidden])')).toHaveCount(0)
    await stage.locator('[data-message="hoda"]').click()
    // The mail app's own composer, addressed to the approver.
    const composer = page.locator('[role="dialog"][aria-labelledby="email-compose-title"]')
    await expect(composer.locator('[data-recipient-chip]')).toHaveCount(1)
    await expect(composer.locator('#email-compose-subject')).toHaveValue(/^REQ-1042 · /)
    await composer.locator('#email-compose-body').fill('Please check the instalments.')
    await composer.locator('.email-send').click()
    await expect(composer).toHaveCount(0)
    await dialog.locator('[data-stage-toggle="0"]').click()
    const sent = dialog.locator('#request-actions-0 li', {hasText: 'Please check the instalments.'})
    await expect(sent).toBeVisible()
    await sent.locator('[data-open-mail]').click()
    await expect(dialog).toHaveCount(0)
    await expect(page.locator('.email-view')).toContainText('Please check the instalments.')
  })
}
