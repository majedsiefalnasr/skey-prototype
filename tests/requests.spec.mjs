import {test, expect} from '@playwright/test'
import {boot, settle} from './support/browser.mjs'

const BASE_URL = process.env.PARITY_URL ?? 'http://127.0.0.1:4173'
const ROUTE = '/experimental/employee-requests'

async function openRequests(page) {
  await boot(page, BASE_URL)
  await page.goto(`${BASE_URL}${ROUTE}`)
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

test('renders at ADS drawer width on desktop and fills viewport on 390px', async ({page}) => {
  await openRequests(page)
  const dialog = await openFirstRow(page)
  const box = await dialog.boundingBox()
  const {width, height} = page.viewportSize()
  if (width >= 1024) {
    expect(Math.round(box.width)).toBe(600)
  } else if (width < 480) {
    expect(Math.round(box.width)).toBe(width)
    expect(Math.round(box.height)).toBe(height)
  }
})

test('footer More actions uses shared .menu/.mlist with keyboard and Escape layering', async ({page}) => {
  await openRequests(page)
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

test('+N approvers overflow uses shared menu popover', async ({page}) => {
  await openRequests(page)
  // On touch the +N is hidden behind the stack button, which the photos test covers.
  test.skip(await isTouch(page), 'touch lists every approver from the stack')
  const dialog = await openFirstRow(page, 'REQ-1042')
  const moreApprovers = dialog.locator('[data-fk="approvers-more-2"]')
  await expect(moreApprovers).toBeVisible()
  await moreApprovers.click()
  const popover = moreApprovers.locator('xpath=following-sibling::div[contains(@class,"mlist")]')
  await expect(popover).toBeVisible()
  // Only the people the faces have no room for: eight approvers, five faces or three stacked.
  const rows = popover.locator('[data-person]')
  await expect(rows).toHaveCount(5)
  const touch = await page.evaluate(() => matchMedia('(pointer: coarse)').matches)
  // The list can open past the fold, and a scroll under a resting pointer closes the card.
  await rows.first().scrollIntoViewIfNeeded()
  await settle(page)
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

test('stuck tabs leave no gap for content to show through', async ({page}) => {
  await openRequests(page)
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

test('Approval path and History tabs support keyboard switching', async ({page}) => {
  await openRequests(page)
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

test('mandatory reason validation and approve flow mutate state', async ({page}) => {
  await openRequests(page)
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

test('the footer shows at most "…", one secondary action and the main one last', async ({page}) => {
  await openRequests(page)
  const dialog = await openFirstRow(page)
  const order = await dialog.locator('footer > span:last-child').evaluate(node =>
    [...node.querySelectorAll('button')].filter(b => !b.closest('.mlist')).map(b => b.dataset.fk))
  expect(order).toEqual(['more', 'act-reject', 'act-approve'])
})

test('a note stays with the action it was written for', async ({page}) => {
  await openRequests(page)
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

test('deciding keeps the record scrolled where it was', async ({page}) => {
  // Short enough that the record has something to scroll.
  await page.setViewportSize({width: page.viewportSize().width, height: 520})
  await openRequests(page)
  const dialog = await openFirstRow(page)
  const scrolled =() => dialog.locator('[data-scroll]').evaluateAll(nodes => nodes.map(node => node.scrollTop))
  await dialog.locator('[data-scroll]').evaluateAll(nodes => nodes.forEach(node => { node.scrollTop = 120 }))
  const before = await scrolled()
  expect(before.some(top => top > 0)).toBe(true)
  await dialog.locator('[data-fk="act-approve"]').click()
  await decisionDialog(page).locator('[data-fk="cancel"]').click()
  expect(await scrolled()).toEqual(before)
})

test('Arabic RTL keeps menu in viewport with no horizontal overflow and Latin digits', async ({page}) => {
  await page.addInitScript(() => localStorage.setItem('skey-proto-language', 'ar'))
  await openRequests(page)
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

const setScale = (page, value) => page.evaluate(value => {
  const select = document.getElementById('interface-scale')
  select.value = value
  select.dispatchEvent(new Event('change', {bubbles: true}))
}, value)

test('the record and the person card follow the interface scale', async ({page}) => {
  await openRequests(page)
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


test('the record has no attachments, no pager and no Alt+arrow browsing', async ({page}) => {
    await openRequests(page)
    // "All" holds several requests, so a pager would have something to page through.
    await page.locator('.requests-view [data-view-switch] [data-value="all"]').click()
    const dialog = await openFirstRow(page)
    const title = await dialog.locator('#request-title').innerText()
    await expect(dialog).not.toContainText(/Attachments|المرفقات/)
    await expect(dialog.locator('[data-view-file], [data-download]')).toHaveCount(0)
    await expect(dialog.locator('footer .pager')).toHaveCount(0)
    await dialog.focus()
    await page.keyboard.press('Alt+ArrowRight')
    await expect(dialog.locator('#request-title')).toHaveText(title)
})

test('the panel slides out with its scrim when closed', async ({page}, testInfo) => {
  test.skip(testInfo.project.name.includes('reduced-motion'), 'Reduced motion keeps the fade and drops the slide')
  // The projects ask for reduced motion; this is about the full one.
  await page.emulateMedia({reducedMotion: 'no-preference'})
  await openRequests(page)
  const dialog = await openFirstRow(page)
  await dialog.locator('[data-fk="close"]').click()
  const moving = await page.evaluate(() => document.getAnimations().map(a => a.effect.target.tagName))
  expect(moving).toContain('ASIDE')
})

test('dark mode and forced-colors render cleanly without overflow', async ({page}) => {
  await openRequests(page)
  await page.emulateMedia({colorScheme: 'dark', forcedColors: 'active'})
  const dialog = await openFirstRow(page)
  const overflow = await dialog.evaluate(el => el.scrollWidth > el.clientWidth + 1)
  expect(overflow).toBe(false)
})

test('the footer menu stays on screen at every interface scale', async ({page}) => {
  await openRequests(page)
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

test('a dialog keeps the app font while it leaves', async ({page}) => {
  await page.emulateMedia({reducedMotion: 'no-preference'})
  await openRequests(page)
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

test('a stage expands to its actions and stays open across tabs', async ({page}) => {
  await openRequests(page)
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

test('compact density tightens the record', async ({page}) => {
  await openRequests(page)
  const dialog = await openFirstRow(page)
  const stage = dialog.locator('#request-panel-path ol > li').first()
  // Compact also insets the dialog on a phone, so text wraps more: measure the gap, not the height.
  const measure = () => stage.locator(':scope > div').nth(1).evaluate(node => parseFloat(getComputedStyle(node).paddingBottom))
  const regular = await measure()
  await page.evaluate(() => document.body.classList.add('density-compact'))
  await expect.poll(measure).toBeLessThan(regular)
})

const stepOf = (dialog, i) => dialog.locator(`#request-panel-path [data-step="${i}"]`)
const isTouch = page => page.evaluate(() => matchMedia('(pointer: coarse)').matches)
const LONG_NOTE = /Check the instalments against the current salary\./
/** A finger opens the whole list from the stack first; a pointer reaches the photo. */
const pickFace = async (faces, id) => {
  const person = faces.locator(`[data-person="${id}"]:visible`)
  if (!(await person.count())) await faces.locator('[data-fk^="face-stack"]').click()
  await person.click()
}

test('approver photos stand in for the stage icon, stacked, the rest behind +N', async ({page}) => {
  await openRequests(page)
  const dialog = await openFirstRow(page)
  await expect(stepOf(dialog, 0).getByTestId('stage-faces').locator(':scope > [data-person]')).toHaveCount(1)
  const faces = stepOf(dialog, 2).getByTestId('stage-faces')
  if (await isTouch(page)) {
    // A finger gets one stack button; it opens every approver, not the +N subset.
    await faces.locator('[data-fk^="face-stack"]').click()
    await expect(page.locator('.mlist.open [data-person]')).toHaveCount(8)
    await page.keyboard.press('Escape')
    return
  }
  const shown = faces.locator(':scope > [data-person]')
  await expect(shown).toHaveCount(3)
  await faces.scrollIntoViewIfNeeded()
  const boxes = await shown.evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().toJSON()))
  expect(new Set(boxes.map(box => Math.round(box.x))).size).toBe(1)
  for (const [above, below] of [[boxes[0], boxes[1]], [boxes[1], boxes[2]]]) {
    expect(below.y).toBeGreaterThan(above.y)
    expect(below.y).toBeLessThan(above.bottom - 6)
  }
  await expect(faces.locator('[data-fk="approvers-more-2"]')).toContainText('+5')
  // The people are no longer listed under the stage.
  await expect(dialog.locator('#request-actions-0 [data-person], #request-actions-2 [data-person]')).toHaveCount(0)
})

test('the stage row shows only the stage name, people are in the photos', async ({page}, info) => {
  test.skip(info.project.name === 'mobile-rtl', 'asserts English names')
  await openRequests(page)
  const dialog = await openFirstRow(page)
  const title = i => stepOf(dialog, i).getByTestId('stage-title')
  await expect(title(0)).toHaveText('HR review')
  await expect(title(2)).toHaveText('Review committee')
  await expect(title(3)).toHaveText('Finance review')
})

test('Info beside the expand button shows the times and the latest note together', async ({page}, info) => {
  test.skip(info.project.name === 'mobile-rtl', 'asserts English labels')
  await openRequests(page)
  const dialog = await openFirstRow(page)
  const step = stepOf(dialog, 0)
  const more = step.locator('[data-fk="times-0"]')
  const panel = step.getByTestId('stage-info')
  const note = step.getByTestId('stage-note')
  await expect(more).toHaveAttribute('aria-label', 'Info')
  await expect(panel).toBeHidden()
  await expect(note).toBeHidden()
  await more.click()
  await expect(more).toHaveAttribute('aria-expanded', 'true')
  await expect(panel.locator('dt')).toContainText(['Sent time', 'Approval time'])
  await expect(panel.getByTestId('stage-note')).toContainText('Three instalments, please.')
  await expect(note).toHaveCount(1)
  // Separated from the times by a top divider, not a nested card.
  await expect(note).toHaveCSS('border-top-width', '1px')
  await expect(note).toHaveCSS('border-right-width', '0px')
  await expect(note).toHaveCSS('border-bottom-width', '0px')
  await expect(note).toHaveCSS('border-left-width', '0px')
  // The action tree opens on its own.
  await expect(dialog.locator('#request-actions-0')).toBeHidden()
  // It opens under the stage row, in the flow, not over what follows.
  const row = await step.getByTestId('stage-title').boundingBox()
  expect((await panel.boundingBox()).y).toBeGreaterThanOrEqual(row.y + row.height)
  expect(await panel.evaluate(node => getComputedStyle(node).position)).toBe('static')
  await more.click()
  await expect(panel).toBeHidden()
  await expect(note).toBeHidden()
})

test('the card from a photo sends a message and a buzz', async ({page}, info) => {
      test.skip(info.project.name.startsWith('mobile'), 'on touch the card opens from the stack list, not a face')
  await openRequests(page)
  const dialog = await openFirstRow(page)
  const face = stepOf(dialog, 2).getByTestId('stage-faces').locator('[data-person="mona"]:visible')
  const card = page.locator('#request-person-card')
  await face.click()
  await card.locator('[data-buzz="mona"]').click()
  await face.click()
  await expect(card.locator('[data-buzz="mona"]')).toBeDisabled()
  await card.locator('[data-message="mona"]').click()
  const composer = page.locator('[role="dialog"][aria-labelledby="email-compose-title"]')
  await composer.locator('#email-compose-body').fill('Please check the instalments.')
  await composer.locator('.email-send').click()
  await expect(composer).toHaveCount(0)
  await dialog.locator('[data-stage-toggle="2"]').click()
  const sent = dialog.locator('#request-actions-2 li', {hasText: 'Please check the instalments.'})
  await expect(sent).toBeVisible()
  await sent.locator('[data-open-mail]').click()
  await expect(dialog).toHaveCount(0)
  await expect(page.locator('.email-view')).toContainText('Please check the instalments.')
})

test('a card opened by hover or keyboard can be reached', async ({page}) => {
  await openRequests(page)
  test.skip(await isTouch(page), 'hover and Tab need a pointer and a keyboard')
  const dialog = await openFirstRow(page)
  const face = stepOf(dialog, 2).getByTestId('stage-faces').locator('[data-person="mona"]:visible')
  const card = page.locator('#request-person-card')
  // A pointer that lands before the drawer scrolls the face into view never reaches it.
  await face.scrollIntoViewIfNeeded()
  await face.hover()
  await card.locator('[data-message="mona"]').hover()
  // Past the grace period that lets the pointer cross the gap.
  await page.waitForTimeout(400)
  await expect(card).toBeVisible()
  await page.mouse.move(2, 2)
  await expect(card).toHaveCount(0)
  await face.focus()
  await page.keyboard.press('Enter')
  await page.keyboard.press('Tab')
  await expect(card.locator('[data-message="mona"]')).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(card).toHaveCount(0)
  await expect(face).toBeFocused()
  await expect(dialog).toBeVisible()
})

test('Info holds the latest note, the earlier ones sit under their actions', async ({page}, info) => {
  test.skip(info.project.name === 'mobile-rtl', 'asserts English notes')
  await openRequests(page)
  const dialog = await openFirstRow(page)
  const card = stepOf(dialog, 0).getByTestId('stage-note')
  await dialog.locator('[data-fk="times-0"]').click()
  await expect(card).toHaveCount(1)
  await expect(card).toContainText('Three instalments, please.')
  await dialog.locator('[data-stage-toggle="0"]').click()
  const tree = dialog.locator('#request-actions-0')
  await expect(tree.getByTestId('action-note').filter({hasText: 'Add the school invoice number.'})).toBeVisible()
  await expect(tree).not.toContainText('Three instalments, please.')
})

test('a long note in Info shows in full without an expand toggle', async ({page}, info) => {
  test.skip(info.project.name === 'mobile-rtl', 'asserts English notes')
  await openRequests(page)
  const dialog = await openFirstRow(page)
  const note = stepOf(dialog, 1).getByTestId('stage-note')
  await dialog.locator('[data-fk="times-1"]').click()
  await expect(note.getByTestId('stage-note-head')).toContainText('Adel Mostafa')
  const text = note.getByTestId('stage-note-body')
  await expect(text).toContainText(LONG_NOTE)
  await note.scrollIntoViewIfNeeded()
  const metrics = await text.evaluate(node => ({
    lines: Math.round(node.clientHeight / parseFloat(getComputedStyle(node).lineHeight)),
    clipped: node.scrollHeight > node.clientHeight + 1,
  }))
  expect(metrics.lines).toBeGreaterThan(2)
  expect(metrics.clipped).toBe(false)
  await expect(note.locator('[data-note-toggle]')).toHaveCount(0)
  // The tree keeps the action and leaves the latest note to Info.
  await dialog.locator('[data-stage-toggle="1"]').click()
  const tree = dialog.locator('#request-actions-1')
  await expect(tree).toContainText('Returned to an earlier stage')
  await expect(tree).not.toContainText('Check the instalments')
})

test('no text in the record runs over two lines', async ({page}) => {
  await openRequests(page)
  const dialog = await openFirstRow(page)
  const clamped = dialog.locator('[data-clamp]')
  expect(await clamped.count()).toBeGreaterThan(5)
  const over = await clamped.evaluateAll(nodes => nodes
    .filter(node => node.clientHeight > parseFloat(getComputedStyle(node).lineHeight) * 2 + 2)
    .map(node => node.textContent))
  expect(over).toEqual([])
})

test('the whole request details header folds it, title first in both states', async ({page}) => {
  await openRequests(page)
  const dialog = await openFirstRow(page)
  const toggle = dialog.locator('[data-fk="info-toggle"]')
  const title = toggle.locator('[data-info-title]')
  const mark = toggle.locator('[data-info-mark]')
  const body = dialog.locator('#request-info-body')
  const rtl = await page.evaluate(() => document.documentElement.dir === 'rtl')
  const titleLeads = async () => ((await title.boundingBox()).x < (await mark.boundingBox()).x) !== rtl
  const section = await toggle.locator('xpath=ancestor::section[1]').boundingBox()
  expect((await toggle.boundingBox()).width).toBeGreaterThan(section.width * 0.95)
  expect(await titleLeads()).toBe(true)
  // Folded in place, the header is a card; open, the details have no border.
  await expect(toggle.locator('use[href="#i-next"], use[href="#i-prev"]')).toHaveCount(0)
  const border = () => toggle.locator('xpath=ancestor::section[1]').evaluate(node => getComputedStyle(node).borderTopWidth)
  expect(await border()).toBe('0px')
  await title.click()
  await expect(body).toBeHidden()
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')
  await expect(toggle).toBeFocused()
  expect(await titleLeads()).toBe(true)
  expect(await border()).toBe('1px')
  // The choice holds for the next record.
  await dialog.locator('[data-fk="close"]').click()
  await openFirstRow(page)
  await expect(body).toBeHidden()
  await title.click()
  await expect(body).toBeVisible()
  expect(await border()).toBe('0px')
})

test('the stage state sits with the row buttons, names take its place', async ({page}, info) => {
  await openRequests(page)
  const dialog = await openFirstRow(page)
  const step = stepOf(dialog, 0)
  const state = await step.getByTestId('stage-state').boundingBox()
  const more = await step.locator('[data-fk="times-0"]').boundingBox()
  expect(Math.abs(state.y + state.height / 2 - (more.y + more.height / 2))).toBeLessThan(6)
  // The job title follows the name on its line.
  const row = step.getByTestId('stage-names').locator('[data-fk^="name-"]')
  const name = await row.locator('[data-person-name]').boundingBox()
  const role = await row.locator('[data-person-role]').boundingBox()
  expect(Math.abs(name.y + name.height / 2 - (role.y + role.height / 2))).toBeLessThan(4)
  if (info.project.name === 'mobile-rtl') return
  await expect(row).toContainText(/Hoda Mansour.*HR manager/)
})

test('stage names share lines, two at most, the rest counted in +N', async ({page}) => {
  await openRequests(page)
  const dialog = await openFirstRow(page)
  const list = stepOf(dialog, 2).getByTestId('stage-names')
  const names = list.locator('[data-fk^="name-"]:visible')
  const more = list.locator('[data-fk="names-more-2"]')
  await list.scrollIntoViewIfNeeded()
  // Items are centred on their line, and the +N is taller than a name; 8 people are on this stage.
  const lines = () => list.evaluate(node => new Set([...node.children].filter(item => !item.hidden).map(item => Math.round(item.offsetTop + item.offsetHeight / 2))).size)
  const counted = async () => (await names.count()) + Number((await more.innerText()).replace('+', ''))
  expect(await lines()).toBeLessThanOrEqual(2)
  expect(await counted()).toBe(8)
  // Less room shows fewer names and counts more.
  const before = await names.count()
  await list.evaluate(node => (node.style.maxWidth = '13rem'))
  await expect.poll(() => names.count()).toBeLessThan(Math.max(before, 2) + 1)
  await expect.poll(lines).toBeLessThanOrEqual(2)
  await expect.poll(counted).toBe(8)
  await list.evaluate(node => (node.style.maxWidth = ''))
  await expect.poll(() => names.count()).toBe(before)
  // The +N takes the person card's corner, not a circle.
  for (const part of [more, more.locator(':scope > span').first()]) await expect(part).toHaveCSS('border-radius', '8px')
  await more.click()
  await expect(list.locator('.mlist.open [data-person]')).toHaveCount(8)
})

test('Prototype controls offer no request view switch', async ({page}) => {
  await openRequests(page)
  await expect(page.locator('#request-viewer')).toHaveCount(1)
  await expect(page.locator('#request-variant')).toHaveCount(0)
})

test('a clipped title in the list keeps its full text, also after a search', async ({page}) => {
  await openRequests(page)
  const title = page.locator('[data-rows] [data-open="REQ-1042"]:visible [data-clamp]').first()
  const narrowed = () => title.evaluate(node => {
    node.style.maxWidth = '6ch'
    return node.dataset.tip === node.textContent.trim()
  })
  await expect.poll(narrowed).toBe(true)
  await page.locator('#request-search').fill('1042')
  await expect.poll(narrowed).toBe(true)
})

test('the keyboard reaches Buzz for a person behind +N', async ({page}) => {
  await openRequests(page)
  test.skip(await isTouch(page), 'Tab needs a keyboard')
  const dialog = await openFirstRow(page)
  const more = dialog.locator('[data-fk="approvers-more-2"]')
  await more.focus()
  await page.keyboard.press('Enter')
  const row = stepOf(dialog, 2).locator('.mlist.open [data-person]').first()
  const id = await row.getAttribute('data-person')
  await row.focus()
  await page.keyboard.press('Shift+Tab')
  await page.keyboard.press('Tab')
  const card = page.locator('#request-person-card')
  await expect(card).toBeVisible()
  await page.keyboard.press('Tab')
  await expect(card.locator(`[data-message="${id}"]`)).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(card.locator(`[data-buzz="${id}"]`)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(card).toHaveCount(0)
  await expect(more).toBeFocused()
})

test('the card leaves the times to the info button', async ({page}) => {
  await openRequests(page)
  const dialog = await openFirstRow(page)
  await stepOf(dialog, 0).getByTestId('stage-faces').locator('[data-person="hoda"]').click()
  const card = page.locator('#request-person-card')
  await expect(card).toBeVisible()
  await expect(card).not.toContainText(/2026-\d\d-\d\d/)
})
