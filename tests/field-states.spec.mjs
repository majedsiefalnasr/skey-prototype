import {test, expect} from '@playwright/test';
import {readFileSync} from 'node:fs';
import {blockJsDelivr, boot, openSurface, settle} from './support/browser.mjs';
import {preparePos, pointCard, openTableOrder, POS_PATH} from './support/pos.mjs';

const CUSTOMERS_LIST_PATH = '/customers/list';

// Every fade-in of a field message or record status is recorded (0 -> 1 opacity, #211),
// so "it did not replay" is checked against the real calls.
test.beforeEach(async ({page}) => {
  await page.addInitScript(() => {
    window.__messageFades = [];
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (frames, options) {
      if (frames?.[0]?.opacity === 0 && frames?.[1]?.opacity === 1 && frames.length === 2) {
        window.__messageFades.push({
          key: this.matches('[data-record-status]') ? 'status' : this.matches('[data-pos-pay-error]') ? 'pay-error' : this.id,
          duration: options.duration,
        });
      }
      return animate.call(this, frames, options);
    };
  });
});

// A focused invalid field keeps the danger colour: no blue ring beside the error (#211).
async function expectDangerFocus(locator) {
  await expect.poll(() => locator.evaluate(el => {
    const probe = document.createElement('i');
    probe.style.color = 'var(--danger)';
    document.body.append(probe);
    const danger = getComputedStyle(probe).color;
    probe.remove();
    const cs = getComputedStyle(el);
    return {
      border: cs.borderTopColor === danger,
      shadow: cs.boxShadow.includes(danger),
      outline: cs.outlineStyle === 'none' || cs.outlineWidth === '0px',
    };
  })).toEqual({border: true, shadow: true, outline: true});
}

const fadeCount = (page, key) => page.evaluate(k => window.__messageFades.filter(fade => fade.key === k).length, key);

async function expectFadeDurations(page) {
  const duration = (await page.locator('html').getAttribute('data-motion')) === 'reduced' ? 100 : 150;
  for (const fade of await page.evaluate(() => window.__messageFades)) expect(fade.duration).toBe(duration);
}

const setControl = (page, id, on) =>
  page.locator(`#${id}`).evaluate((control, checked) => {
    control.checked = checked;
    control.dispatchEvent(new Event('change', {bubbles: true}));
  }, on);

async function useRtl(page, info) {
  if (!info.project.use.rtl) return;
  await setControl(page, 'rtl', true);
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
}

async function openCustomer(page, customerNo = '200002', {rtl = false} = {}) {
  await blockJsDelivr(page);
  await page.goto(CUSTOMERS_LIST_PATH);
  const simulateLoading = page.locator('#simulate-loading');
  if (await simulateLoading.isChecked()) await simulateLoading.uncheck();
  if (rtl) {
    await page.locator('#rtl').evaluate(el => {
      el.checked = true;
      el.dispatchEvent(new Event('change', {bubbles: true}));
    });
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  }
  await settle(page);
  const kitMin = page.locator('#kit-min');
  if (await kitMin.isVisible()) await kitMin.click();
  await page.locator(`[data-list-row-key="${customerNo}"] [data-list-open-record]`).first().click();
  await expect(page.locator('#customer-record-chrome')).toBeVisible();
  await settle(page);
}

const nameField = page => page.locator('#customer-field-customerName');
const modifyBtn = page => page.locator('.customer-record-view .phead [data-customer-action="modify"]');
const saveBtn = page => page.locator('.customer-record-view .phead [data-customer-action="save"]');
const recordStatus = page => page.locator('.customer-record-view [data-record-status]');
const firstErrorBadge = page => page.locator('.customer-record-view [data-customer-action="first-error"]');

test('customer record shows A+C field state badges across invalid, corrected, dirty, saved and failed save', async ({page}, info) => {
  const rtl = Boolean(info.project.use.rtl);
  await openCustomer(page, '200002', {rtl});

  const errorBadgeText = rtl ? 'حقل واحد يحتاج إلى مراجعة' : '1 field needs attention';
  const unsavedText = rtl ? 'تغييرات غير محفوظة' : 'Unsaved changes';
  const savedText = rtl ? 'تم الحفظ' : 'Saved';

  // Clean view state: no empty status row or dots.
  await expect(recordStatus(page)).toHaveCount(0);

  await modifyBtn(page).click();
  await expect(nameField(page)).toBeEnabled();
  await expect(recordStatus(page)).toHaveCount(0);

  // Clear required Customer Name and attempt Save (failed save).
  await nameField(page).fill('');
  await saveBtn(page).click();
  await settle(page);

  // Title drops trailing separator when name is empty.
  await expect(page.locator('.customer-record-view .phead h1')).toHaveText('200002');

  // Focus stays on the invalid field and the inline error remains readable text.
  await expect(nameField(page)).toHaveAttribute('aria-invalid', 'true');
  await expect(nameField(page)).toBeFocused();
  const errorMsg = page.locator('#customer-field-customerName-error');
  await expect(errorMsg).toBeVisible();
  await expect(errorMsg).toHaveText(rtl ? 'اسم العميل مطلوب.' : 'Customer Name is required.');
  await expect(errorMsg.locator('svg')).toHaveCount(0);

  // Record-level badges: error + unsaved, never Saved.
  await expect(firstErrorBadge(page)).toContainText(errorBadgeText);
  await expect(recordStatus(page)).toContainText(unsavedText);
  await expect(recordStatus(page)).not.toContainText(savedText);
  await expect.poll(() => fadeCount(page, 'customer-field-customerName-error')).toBe(1);
  await expect.poll(() => fadeCount(page, 'status')).toBeGreaterThan(0);
  const statusFades = await fadeCount(page, 'status');

  // Saving again with the same invalid field does not replay the fresh cue.
  await saveBtn(page).click();
  await settle(page);
  await expect(nameField(page)).toHaveAttribute('aria-invalid', 'true');
  expect(await fadeCount(page, 'customer-field-customerName-error')).toBe(1);
  expect(await fadeCount(page, 'status')).toBe(statusFades);
  await expectFadeDurations(page);
  await expect(recordStatus(page)).not.toContainText(savedText);

  // Clicking the error badge moves focus back to the first invalid field.
  await saveBtn(page).focus();
  await firstErrorBadge(page).click();
  await expect(nameField(page)).toBeFocused();
  await expectDangerFocus(nameField(page));

  // Fix the field: error clears, unsaved remains, focus is preserved.
  await nameField(page).fill('Al Noor Updated');
  await expect(nameField(page)).not.toHaveAttribute('aria-invalid');
  await expect(nameField(page)).toBeFocused();
  await expect(firstErrorBadge(page)).toHaveCount(0);
  await expect(recordStatus(page)).toContainText(unsavedText);

  // Confirmed save shows Saved badge and drops Unsaved changes.
  await saveBtn(page).click();
  await settle(page);
  await expect(recordStatus(page)).toContainText(savedText);
  await expect(recordStatus(page)).not.toContainText(unsavedText);
  await expect(page.locator('.customer-record-view .phead h1')).toHaveText('200002 · Al Noor Updated');

  // Re-entering Modify clears the transient Saved badge without leaving an empty row.
  await modifyBtn(page).click();
  await settle(page);
  await expect(recordStatus(page)).toHaveCount(0);
});

const INVOICES_PATH = '/sales-systems-management/sales-invoices';
const invoiceItem = page => page.locator('#items-body tr[data-item-row] [data-i18n-aria-label="Item"]').first();
const invoiceSave = page => page.locator('[data-act="Save"]:visible').first();
const invoiceStatus = page => page.locator('.design.active [data-record-status]');

test('invoice line errors, unsaved changes and Saved follow the same record status', async ({page}, info) => {
  const rtl = Boolean(info.project.use.rtl);
  await blockJsDelivr(page);
  await page.goto(INVOICES_PATH);
  if (await page.locator('#kit-hide').isVisible()) await page.locator('#kit-hide').click();
  await useRtl(page, info);
  await expect(page.locator('.skeleton-overlay:visible')).toHaveCount(0);
  await page.locator('[data-list-open-record="145"]:visible').first().click();
  await expect(page.locator('#canvas-root')).toBeVisible();
  await expect(invoiceStatus(page)).toHaveCount(0);
  await page.locator('[data-act="Modify"]:visible').first().click();

  // A typed edit that leaves the required Item empty.
  await invoiceItem(page).fill('Draft');
  await invoiceItem(page).fill('');
  await expect(invoiceStatus(page)).toContainText(rtl ? 'تغييرات غير محفوظة' : 'Unsaved changes');
  await invoiceSave(page).click();
  await expect(invoiceItem(page)).toHaveAttribute('aria-invalid', 'true');
  await expect(invoiceItem(page)).toBeFocused();
  await expectDangerFocus(invoiceItem(page));
  // The quiet edge: one danger line inside the cell, no outer ring.
  await expect.poll(() => invoiceItem(page).evaluate(el => getComputedStyle(el).boxShadow)).toMatch(/inset/);
  const errorBadge = page.locator('.design.active [data-invoice-action="first-error"]');
  await expect(errorBadge).toContainText(rtl ? 'حقل واحد يحتاج إلى مراجعة' : '1 field needs attention');
  await expect(invoiceStatus(page)).not.toContainText(rtl ? 'تم الحفظ' : 'Saved');
  await expect.poll(() => fadeCount(page, 'items-error-summary')).toBe(1);

  // Saving again with the same problem does not replay the message.
  await invoiceSave(page).click();
  await expect(page.locator('#items-error-summary')).toBeVisible();
  expect(await fadeCount(page, 'items-error-summary')).toBe(1);

  await invoiceSave(page).focus();
  await errorBadge.click();
  await expect(invoiceItem(page)).toBeFocused();

  await invoiceItem(page).fill('Demo item');
  await expect(invoiceItem(page)).not.toHaveAttribute('aria-invalid');
  await expect(errorBadge).toHaveCount(0);
  await expect(page.locator('#items-error-summary')).toBeHidden();
  await invoiceSave(page).click();
  await expect(invoiceStatus(page)).toContainText(rtl ? 'تم الحفظ' : 'Saved');
  await expect(invoiceStatus(page)).not.toContainText(rtl ? 'تغييرات غير محفوظة' : 'Unsaved changes');
  await expectFadeDurations(page);
});

test('a refused Unlock PIN marks the field and fades its message once per new refusal', async ({page}, info) => {
  await blockJsDelivr(page);
  await page.goto('/pos-system-management/point-of-sale');
  await useRtl(page, info);
  await page.locator('.pos-view article[data-list-row-key="main-hall"] footer button').click();
  await openTableOrder(page, 'A3');
  await page.locator('.lock-menu').first().evaluate(node => node.click());
  await page.locator('#lock-new-pin').fill('4821');
  await page.locator('[data-lock-next]').click();
  await page.locator('#lock-new-pin2').fill('4821');
  await page.locator('[data-lock-save]').click();
  await expect(page.locator('[data-lock]')).toBeVisible();

  const enterPin = async pin => {
    if (await page.locator('[data-action="lock-key"]').first().isVisible()) {
      for (const key of pin) await page.locator(`[data-action="lock-key"][data-key="${key}"]`).click();
    } else await page.locator('#lock-pin').fill(pin);
    await page.locator('[data-lock] button[type="submit"]').click();
  };
  await enterPin('1111');
  await expect(page.locator('#lock-pin')).toHaveAttribute('aria-invalid', 'true');
  await expect(page.locator('#lock-message')).not.toBeEmpty();
  await expect.poll(() => fadeCount(page, 'lock-message')).toBe(1);
  await enterPin('12');
  await expect.poll(() => fadeCount(page, 'lock-message')).toBe(2);
  // Unlock again without typing is unchanged validation: the message stays still.
  await page.locator('[data-lock] button[type="submit"]').click();
  await expect(page.locator('#lock-pin')).toHaveAttribute('aria-invalid', 'true');
  expect(await fadeCount(page, 'lock-message')).toBe(2);
  await expectFadeDurations(page);
});

test('a declined card shows its refusal once and records no payment', async ({page}, info) => {
  await preparePos(page);
  await page.goto(POS_PATH);
  await useRtl(page, info);
  await pointCard(page, 'main-hall').click();
  await openTableOrder(page, 'A3');
  await page.locator('[data-fk="pay"]:visible').click();
  await setControl(page, 'pos-card-decline', true);
  await page.locator('#pos-method-card').click();
  await page.locator('#pos-pay-take').click();
  const refusal = page.locator('[data-pos-pay-error]');
  await expect(refusal).toBeVisible();
  await expect(page.locator('#pos-done-title')).toHaveCount(0);
  await expect.poll(() => fadeCount(page, 'pay-error')).toBe(1);
  // Taking the same card again is the same refusal: no replay.
  if (info.project.use.hasTouch) await page.waitForTimeout(400);
  await page.locator('#pos-pay-take').click();
  await expect(refusal).toBeVisible();
  await expect(page.locator('#pos-done-title')).toHaveCount(0);
  expect(await fadeCount(page, 'pay-error')).toBe(1);
  await expectFadeDurations(page);
});

test('an invalid accent colour marks the field and fades its message once', async ({page}, info) => {
  await blockJsDelivr(page);
  await page.goto('/system/profile?section=appearance');
  await setControl(page, 'simulate-loading', false);
  if (await page.locator('#kit-hide').isVisible()) await page.locator('#kit-hide').click();
  await useRtl(page, info);
  const hex = page.locator('#appearance-custom-hex');
  await hex.fill('#zz');
  await hex.press('Enter');
  await expect(hex).toHaveAttribute('aria-invalid', 'true');
  await expect(page.locator('#appearance-custom-error')).not.toBeEmpty();
  await expect.poll(() => fadeCount(page, 'appearance-custom-error')).toBe(1);
  await hex.press('Enter');
  expect(await fadeCount(page, 'appearance-custom-error')).toBe(1);
  await hex.fill('#7A3E9D');
  await hex.press('Enter');
  await expect(hex).not.toHaveAttribute('aria-invalid');
  await expect(page.locator('#appearance-custom-error')).toBeEmpty();
  await expectFadeDurations(page);
});

test('a collaboration form error fades once and clears when corrected', async ({page}, info) => {
  await blockJsDelivr(page);
  await page.goto('/help-screens/notes');
  await setControl(page, 'simulate-loading', false);
  if (await page.locator('#kit-hide').isVisible()) await page.locator('#kit-hide').click();
  await useRtl(page, info);
  await page.locator('.notes-view [data-collab-new]').click();
  const save = page.locator('#collab-panel [data-panel-save]');
  await save.click();
  await expect(page.locator('#note-title')).toHaveAttribute('aria-invalid', 'true');
  await expect(page.locator('#note-title-error')).toBeVisible();
  await page.locator('#note-title').focus();
  await expectDangerFocus(page.locator('#note-title'));
  await expect.poll(() => fadeCount(page, 'note-title-error')).toBe(1);
  await save.click();
  expect(await fadeCount(page, 'note-title-error')).toBe(1);
  await page.locator('#note-title').fill('Visit plan');
  await save.click();
  await expect(page.locator('#collab-panel')).toBeHidden();
  await expectFadeDurations(page);
});

// Dialogs whose error text is one fixed element (#211): the refused field is marked,
// described by that text, and the text fades in once per new refusal.
const BASE_URL = process.env.PARITY_URL ?? 'http://127.0.0.1:4173';

async function openFromAvatar(page, selector, tab) {
  await page.locator('.avatar-btn').click();
  const entry = page.locator(selector);
  if (await entry.count()) await entry.click();
  else {
    await page.locator('.profile-menu[data-profile-section="profile"]:not(.user-card)').click();
    await page.locator(`[data-profile-scroll-section="${tab}"]`).click();
  }
  await settle(page);
}

test('a refused session reason marks the field, describes it and fades once', async ({page}, info) => {
  await boot(page, BASE_URL);
  await useRtl(page, info);
  await openFromAvatar(page, '.organization-menu[data-organization-section="overview"]');
  await page.locator('[data-organization-section="application-sessions"]').click();
  await page.locator('#organization-app-sessions-canvas [data-list-row-key="app-2"] [data-organization-session-action="revoke"]').click();
  const reason = page.locator('#organization-session-reason');
  await expect(page.locator('#organization-session-dialog')).toHaveClass(/open/);
  await expect(reason).not.toHaveAttribute('aria-invalid');

  await page.locator('#organization-session-form button[type="submit"]').click();
  await expect(reason).toHaveAttribute('aria-invalid', 'true');
  await expect(reason).toHaveAttribute('aria-describedby', 'organization-session-error');
  await expect(reason).toBeFocused();
  await expectDangerFocus(reason);
  await expect.poll(() => fadeCount(page, 'organization-session-error')).toBe(1);
  // The same refusal again is unchanged validation and stays still.
  await page.locator('#organization-session-form button[type="submit"]').click();
  expect(await fadeCount(page, 'organization-session-error')).toBe(1);

  await reason.fill('Unexpected device');
  await expect(reason).not.toHaveAttribute('aria-invalid');
  await expect(page.locator('#organization-session-error')).toBeEmpty();
  await expectFadeDurations(page);
});

test('change password marks the field that is refused and fades each new message once', async ({page}, info) => {
  await boot(page, BASE_URL);
  await useRtl(page, info);
  await openFromAvatar(page, '.profile-menu[data-profile-section="security"]:not(.user-card)', 'security');
  await page.locator('[data-profile-open-change-password]').click();
  const next = page.locator('#new-password');
  const confirm = page.locator('#confirm-password');
  const submit = page.locator('#change-password-form button[type=submit]');

  await page.locator('#current-password').fill('oldpass123');
  await next.fill('short');
  await confirm.fill('short');
  await submit.click();
  await expect(next).toHaveAttribute('aria-invalid', 'true');
  await expect(next).toHaveAttribute('aria-describedby', 'change-password-error');
  await expect(next).toBeFocused();
  await expectDangerFocus(next);
  await expect.poll(() => fadeCount(page, 'change-password-error')).toBe(1);

  await next.fill('newpassword1');
  await expect(next).not.toHaveAttribute('aria-invalid');
  await confirm.fill('different1');
  await submit.click();
  await expect(confirm).toHaveAttribute('aria-invalid', 'true');
  await expect(next).not.toHaveAttribute('aria-invalid');
  await expect(confirm).toBeFocused();
  await expect.poll(() => fadeCount(page, 'change-password-error')).toBe(2);
  await submit.click();
  expect(await fadeCount(page, 'change-password-error')).toBe(2);
  await expectFadeDurations(page);
});

test('a refused PIN in the profile dialog fades its message', async ({page}, info) => {
  await boot(page, BASE_URL);
  await useRtl(page, info);
  await openFromAvatar(page, '.profile-menu[data-profile-section="security"]:not(.user-card)', 'security');
  await page.locator('[data-profile-open-set-pin]').click();
  await page.locator('#new-pin').fill('12');
  await page.locator('#set-pin-form button[type=submit]').click();
  await expect(page.locator('#new-pin')).toHaveAttribute('aria-invalid', 'true');
  await expect(page.locator('#set-pin-error')).not.toBeEmpty();
  await expect.poll(() => fadeCount(page, 'set-pin-error')).toBeGreaterThanOrEqual(1);
  await expectFadeDurations(page);
});

test('a PIN confirmation that does not match fades its message in the lock dialog', async ({page}, info) => {
  await blockJsDelivr(page);
  await page.goto('/pos-system-management/point-of-sale');
  await useRtl(page, info);
  await page.locator('.pos-view article[data-list-row-key="main-hall"] footer button').click();
  await openTableOrder(page, 'A3');
  await page.locator('.lock-menu').first().evaluate(node => node.click());
  await page.locator('#lock-new-pin').fill('4821');
  await page.locator('[data-lock-next]').click();
  await page.locator('#lock-new-pin2').fill('4822');
  await expect(page.locator('#lock-new-pin2')).toHaveAttribute('aria-invalid', 'true');
  await expect(page.locator('#lock-new-pin2')).toHaveAttribute('aria-describedby', 'lock-new-error');
  await expect.poll(() => fadeCount(page, 'lock-new-error')).toBe(1);
  await expectFadeDurations(page);
});

async function openMail(page, info) {
  await blockJsDelivr(page);
  await page.goto('/help-screens/email');
  await useRtl(page, info);
  await settle(page);
}

test('a mail date range that ends before it starts marks the To date and fades once', async ({page}, info) => {
  await openMail(page, info);
  await page.locator('[data-mail-filters]').click();
  const to = page.locator('[data-mail-filter="to"]');
  await page.locator('[data-mail-filter="from"]').fill('2026-05-10');
  await to.fill('2026-05-01');
  await page.locator('[data-mail-filter-apply]').click();
  await expect(to).toHaveAttribute('aria-invalid', 'true');
  await expect(to).toHaveAttribute('aria-describedby', /mail-filter-error/);
  await expect(to).toBeFocused();
  await expectDangerFocus(to);
  await expect.poll(() => fadeCount(page, 'mail-filter-error')).toBe(1);
  await page.locator('[data-mail-filter-apply]').click();
  expect(await fadeCount(page, 'mail-filter-error')).toBe(1);
  await to.fill('2026-05-20');
  await expect(to).not.toHaveAttribute('aria-invalid');
  await expectFadeDurations(page);
});

test('an empty folder name marks the name field and fades the message once', async ({page}, info) => {
  await openMail(page, info);
  const toggle = page.locator('[data-rail-toggle]');
  // Phones file mail through the folder select; the rail form is not offered.
  test.skip(info.project.name.startsWith('mobile'), 'The folder rail is not offered on phones.');
  if ((await toggle.getAttribute('aria-expanded')) === 'false') {
    await page.mouse.move(1200, 40);
    await toggle.click();
  }
  await page.locator('[data-new-folder]').click();
  const name = page.locator('[data-folder-name]');
  await name.press('Enter');
  await expect(name).toHaveAttribute('aria-invalid', 'true');
  await expect(name).toHaveAttribute('aria-describedby', /folder-error/);
  await expect.poll(() => fadeCount(page, 'email-folder-error')).toBe(1);
  await name.press('Enter');
  expect(await fadeCount(page, 'email-folder-error')).toBe(1);
  await name.fill('Archive 2026');
  await expect(name).not.toHaveAttribute('aria-invalid');
  await expectFadeDurations(page);
});

test('sending mail with no recipient marks the To field and fades once', async ({page}, info) => {
  await openMail(page, info);
  await page.locator('.email-compose').click();
  await page.locator('.email-send').click();
  const to = page.locator('#email-compose-to');
  await expect(to).toHaveAttribute('aria-invalid', 'true');
  await expect(to).toHaveAttribute('aria-describedby', /compose-error/);
  await expect.poll(() => fadeCount(page, 'email-compose-error')).toBe(1);
  await page.locator('.email-send').click();
  expect(await fadeCount(page, 'email-compose-error')).toBe(1);
  await to.fill('a');
  await expect(to).not.toHaveAttribute('aria-invalid');
  await expectFadeDurations(page);
});

// Sign-in (#211): the messages already mark their field; they now fade once per change.
const ADMIN_EMAIL = readFileSync(new URL('../concepts/app/pages/signin/signin.js', import.meta.url), 'utf8').match(/ADMIN_EMAIL = '([^']+)'/)[1];

async function openSignIn(page, info) {
  await page.addInitScript(() => {
    if (!window.sessionStorage.getItem('skey-proto-state')) {
      window.sessionStorage.setItem('skey-proto-state', JSON.stringify({'signed-in': false, launchpad: true}));
    }
  });
  await page.goto(BASE_URL);
  await useRtl(page, info);
  await settle(page);
}

test('a malformed sign-in email fades its message once', async ({page}, info) => {
  await openSignIn(page, info);
  const email = page.locator('#si-email');
  await email.fill('not-an-email');
  await page.locator('#si-to2').click();
  await expect(email).toHaveAttribute('aria-invalid', 'true');
  await expect(email).toHaveAttribute('aria-describedby', /si-email-error/);
  await expect.poll(() => fadeCount(page, 'si-email-error')).toBe(1);
  await page.locator('#si-to2').click();
  expect(await fadeCount(page, 'si-email-error')).toBe(1);
  await email.fill('another-bad');
  await page.locator('#si-to2').click();
  await expect.poll(() => fadeCount(page, 'si-email-error')).toBe(2);
  await expectFadeDurations(page);
});

test('a wrong sign-in password fades its message once', async ({page}, info) => {
  await openSignIn(page, info);
  await page.locator('#si-email').fill(ADMIN_EMAIL);
  await page.locator('#si-to2').click();
  const branchGo = page.locator('#si-branch-go');
  if (await branchGo.isVisible()) await branchGo.click();
  const pass = page.locator('#si-pass');
  await pass.fill('wrong');
  await page.locator('#si-signin').click();
  await expect(pass).toHaveAttribute('aria-invalid', 'true');
  await expect.poll(() => fadeCount(page, 'si-password-error')).toBe(1);
  await page.locator('#si-signin').click();
  await expect.poll(() => fadeCount(page, 'si-password-error'), {timeout: 3000}).toBe(2);
});

// Saved filters (#211): an empty name marks the field and fades its message once.
async function openSaveFilter(page) {
  await boot(page, BASE_URL);
  await page.locator('#rtl').evaluate(element => {
    if (element.checked) {
      element.checked = false;
      element.dispatchEvent(new Event('change', {bubbles: true}));
    }
  });
  await openSurface(page, 'list');
  await settle(page);
  const canvas = page.locator('.list-view');
  const addFilterMenu = canvas
    .locator('.data-menu')
    .filter({has: page.locator(':scope > summary', {hasText: 'Filter'})})
    .last();
  await addFilterMenu.locator(':scope > summary').click();
  await addFilterMenu.locator('[data-list-add-filter]').first().click();
  const toolbarMore = canvas.locator('.data-toolbar-overflow > summary');
  if (await toolbarMore.isVisible()) await toolbarMore.click();
  await canvas.locator('[data-list-save-view]').click();
  return canvas;
}

test('saving a filter without a name marks the name and fades the message once', async ({page}) => {
  await openSaveFilter(page);
  const name = page.locator('#save-filter-name');
  await page.locator('#save-filter-confirm').click();
  await expect(name).toHaveAttribute('aria-invalid', 'true');
  await expect(name).toHaveAttribute('aria-describedby', /save-filter-name-error/);
  await expect(page.locator('#save-filter-name-error')).toHaveText('Give the filter a name.');
  await expect(name).toBeFocused();
  await expectDangerFocus(name);
  await expect.poll(() => fadeCount(page, 'save-filter-name-error')).toBe(1);
  await page.locator('#save-filter-confirm').click();
  expect(await fadeCount(page, 'save-filter-name-error')).toBe(1);
  await name.fill('Cash this week');
  await expect(name).not.toHaveAttribute('aria-invalid');
  await expect(page.locator('#save-filter-name-error')).toHaveText('');
  await expectFadeDurations(page);
});

test('renaming a saved filter to nothing marks the name and fades the message once', async ({page}) => {
  const canvas = await openSaveFilter(page);
  await page.locator('#save-filter-name').fill('Cash this week');
  await page.locator('#save-filter-confirm').click();
  await expect(page.locator('.toast.ok')).toBeVisible();
  const toolbarMore = canvas.locator('.data-toolbar-overflow > summary');
  if (await toolbarMore.isVisible()) await toolbarMore.click();
  await canvas.locator('[data-list-manage-filters]').first().evaluate(control => control.click());
  await page.locator('.data-manage-filters-item').first().click();
  const name = page.locator('#manage-filter-name');
  await name.fill('');
  await page.locator('#manage-filter-save').click();
  await expect(name).toHaveAttribute('aria-invalid', 'true');
  await expect(name).toHaveAttribute('aria-describedby', /manage-filter-name-error/);
  await expect.poll(() => fadeCount(page, 'manage-filter-name-error')).toBe(1);
  await page.locator('#manage-filter-save').click();
  expect(await fadeCount(page, 'manage-filter-name-error')).toBe(1);
  await name.fill('Cash');
  await expect(name).not.toHaveAttribute('aria-invalid');
});

// People conversion and Notes groups (#211).
test('converting a person without choosing a customer marks the choice and fades the message once', async ({page}, info) => {
  test.skip(info.project.name !== 'desktop', 'People record flows run on the desktop project (see collaboration.spec).');
  await blockJsDelivr(page);
  await page.goto('/help-screens/people-data');
  const loading = page.locator('#simulate-loading');
  if (await loading.isChecked()) await loading.uncheck();
  await settle(page);
  if (await page.locator('#kit-hide').isVisible()) await page.locator('#kit-hide').click();
  await page.locator('.people-view [data-row-open]', {hasText: 'Sara Mahmoud'}).click();
  const panel = page.locator('#collab-panel');
  await page.locator('.people-record-view').getByRole('button', {name: 'More actions'}).click();
  await page.getByRole('menuitem', {name: 'Convert to Customer'}).click();
  await panel.locator('[data-panel-save]').click();
  const choice = panel.locator('[data-conversion-results]');
  await expect(choice).toHaveAttribute('aria-invalid', 'true');
  await expect(choice).toHaveAttribute('aria-describedby', 'conversion-error');
  await expect.poll(() => fadeCount(page, 'conversion-error')).toBe(1);
  await panel.locator('[data-panel-save]').click();
  expect(await fadeCount(page, 'conversion-error')).toBe(1);
  await panel.locator('[name="conversion-customer"]').first().check();
  await expect(choice).not.toHaveAttribute('aria-invalid');
  await expect(panel.locator('#conversion-error')).toHaveText('');
  await expectFadeDurations(page);
});

test('a note group saved without a name fades its message once', async ({page}) => {
  await blockJsDelivr(page);
  await page.goto('/help-screens/notes');
  await settle(page);
  await page.locator('[data-manage-columns]').click();
  const panel = page.locator('#collab-panel');
  await panel.locator('[data-stage-add]').click();
  const label = panel.locator('[data-stage-id^="stage-"] [data-stage-label]').last();
  await label.fill('');
  await panel.locator('[data-panel-save]').click();
  await expect(panel.locator('#note-stage-error')).not.toHaveText('');
  await expect.poll(() => fadeCount(page, 'note-stage-error')).toBe(1);
  await panel.locator('[data-panel-save]').click();
  expect(await fadeCount(page, 'note-stage-error')).toBe(1);
  await expectFadeDurations(page);
});

// Customer lookup dialogs (#211): the required-name messages fade once per change.
async function openLookupAdd(page, lookup) {
  await boot(page, BASE_URL);
  await openSurface(page, 'customer-record');
  await settle(page);
  await page.locator('#customer-mode').selectOption('edit', {force: true});
  await settle(page);
  await page.locator(`[data-customer-lookup="${lookup}"]`).first().click();
  await page.locator('[data-customer-lookup-action="add"]').click();
}

test('adding a customer type without a name fades the message once', async ({page}) => {
  await openLookupAdd(page, 'customerType');
  await page.locator('#customer-type-add-save').click();
  const name = page.locator('#customer-type-name');
  await expect(name).toHaveAttribute('aria-invalid', 'true');
  await expect.poll(() => fadeCount(page, 'customer-type-name-error')).toBe(1);
  await page.locator('#customer-type-add-save').click();
  expect(await fadeCount(page, 'customer-type-name-error')).toBe(1);
  await expectFadeDurations(page);
});

test('adding a location without code and name fades each message once', async ({page}) => {
  await openLookupAdd(page, 'operationUnit');
  await page.locator('#customer-unit-location-trigger').click();
  await page.locator('#customer-unit-lookup-menu [data-customer-lookup-action="add"]').click();
  await page.locator('#customer-location-add-save').click();
  await expect.poll(() => fadeCount(page, 'customer-location-code-error')).toBe(1);
  await expect.poll(() => fadeCount(page, 'customer-location-name-error')).toBe(1);
  await page.locator('#customer-location-add-save').click();
  expect(await fadeCount(page, 'customer-location-code-error')).toBe(1);
  await page.locator('#customer-location-code').fill('LOC-1');
  await page.locator('#customer-location-add-save').click();
  await expect(page.locator('#customer-location-code')).not.toHaveAttribute('aria-invalid');
  expect(await fadeCount(page, 'customer-location-name-error')).toBe(1);
});

// Customer contacts dialog (#211): field problems are inline text, not browser bubbles.
test('the contact dialog marks invalid fields inline and fades each message once', async ({page}, info) => {
  await openCustomer(page, '200002', {rtl: Boolean(info.project.use.rtl)});
  await page.locator('.customer-record-view .phead [data-customer-action="modify"]').click();
  await page.locator('[data-contact-add]').click();
  const dialog = page.locator('#customer-contact-dialog');
  const field = key => dialog.locator(`[data-customer-field="contactEditor_${key}"]`);
  const submit = dialog.locator('button[type="submit"]');
  await submit.click();
  const name = field('name');
  const nameId = await name.getAttribute('id');
  await expect(name).toHaveAttribute('aria-invalid', 'true');
  await expect(name).toHaveAttribute('aria-required', 'true');
  await expect(field('classification')).toHaveAttribute('aria-required', 'true');
  await expect(name).toHaveAttribute('aria-describedby', `${nameId}-error`);
  await expect(dialog.locator(`#${nameId}-error`)).not.toHaveText('');
  await expect(name).toBeFocused();
  await expectDangerFocus(name);
  expect(await name.evaluate(el => el.validationMessage)).toBe('');
  await expect.poll(() => fadeCount(page, `${nameId}-error`)).toBe(1);
  await submit.click();
  expect(await fadeCount(page, `${nameId}-error`)).toBe(1);
  await name.fill('Temporary Contact');
  await expect(name).not.toHaveAttribute('aria-invalid');
  await expect(dialog.locator(`#${nameId}-error`)).toBeHidden();
  const email = field('email');
  await email.fill('invalid-email');
  await submit.click();
  const emailId = await email.getAttribute('id');
  await expect(email).toHaveAttribute('aria-invalid', 'true');
  await expect(email).toBeFocused();
  await expect(dialog.locator(`#${emailId}-error`)).not.toHaveText('');
  await expect.poll(() => fadeCount(page, `${emailId}-error`)).toBe(1);
  await email.fill('temporary@example.com');
  await expect(email).not.toHaveAttribute('aria-invalid');
  await expectFadeDurations(page);
});

test('contact connection rows and coordinates keep their own problem state', async ({page}, info) => {
  await openCustomer(page, '200002', {rtl: Boolean(info.project.use.rtl)});
  await page.locator('.customer-record-view .phead [data-customer-action="modify"]').click();
  await page.locator('[data-contact-add]').click();
  const dialog = page.locator('#customer-contact-dialog');
  const field = key => dialog.locator(`[data-customer-field="contactEditor_${key}"]`);
  const submit = dialog.locator('button[type="submit"]');
  // The first invalid field in page order takes focus, even when a later one is checked first.
  await field('email').fill('invalid-email');
  await submit.click();
  await expect(field('name')).toBeFocused();
  await field('name').fill('Temporary Contact');
  await field('email').fill('');
  // Two blank connection rows each get their own message.
  await dialog.locator('[data-connection-add]').click();
  await dialog.locator('[data-connection-add]').click();
  const rows = dialog.locator('[data-connection-description]');
  await expect(rows).toHaveCount(2);
  await submit.click();
  const first = rows.nth(0);
  const second = rows.nth(1);
  const firstId = await first.getAttribute('id');
  const secondId = await second.getAttribute('id');
  expect(firstId).toBeTruthy();
  expect(secondId).toBeTruthy();
  expect(firstId).not.toBe(secondId);
  await expect(first).toHaveAttribute('aria-describedby', `${firstId}-error`);
  await expect(second).toHaveAttribute('aria-describedby', `${secondId}-error`);
  await expect(first).toBeFocused();
  await expect.poll(() => fadeCount(page, `${firstId}-error`)).toBe(1);
  await expect.poll(() => fadeCount(page, `${secondId}-error`)).toBe(1);
  await first.fill('someone@example.com');
  await expect(first).not.toHaveAttribute('aria-invalid');
  await expect(second).toHaveAttribute('aria-invalid', 'true');
  await second.fill('x');
  // A coordinate pair error marks both inputs and clears from either.
  await field('latitude').fill('30');
  await submit.click();
  await expect(field('latitude')).toHaveAttribute('aria-invalid', 'true');
  await expect(field('longitude')).toHaveAttribute('aria-invalid', 'true');
  const latitudeId = await field('latitude').getAttribute('id');
  await expect(field('longitude')).toHaveAttribute('aria-describedby', `${latitudeId}-error`);
  await field('longitude').fill('31');
  await expect(field('latitude')).not.toHaveAttribute('aria-invalid');
  await expect(field('longitude')).not.toHaveAttribute('aria-invalid');
});

test('a new Geography location marks code and name errors and shows a status badge', async ({page}) => {
  await boot(page, BASE_URL);
  await openSurface(page, 'geo-list');
  await settle(page);
  await page.locator('#geo-list-add').click();
  await page.locator('#geo-record-chrome [data-geo-record-action="save"]').click();
  const code = page.locator('#geo-field-code');
  const name = page.locator('#geo-field-name');
  await expect(code).toHaveAttribute('aria-invalid', 'true');
  await expect(name).toHaveAttribute('aria-invalid', 'true');
  await expect(page.locator('#geo-field-code-error')).not.toHaveText('');
  await expect(page.locator('#geo-field-name-error')).not.toHaveText('');
  await expect(page.locator('[data-record-status]')).toContainText(/fields need attention|حقول تحتاج إلى مراجعة/);
  await expect.poll(() => fadeCount(page, 'geo-field-code-error')).toBe(1);
  await expect.poll(() => fadeCount(page, 'geo-field-name-error')).toBe(1);
});

test('a Geography saved badge belongs to the location that was saved and clears on real changes', async ({page}, info) => {
  const rtl = Boolean(info.project.use.rtl);
  const text = (en, ar) => (rtl ? ar : en);
  await boot(page, BASE_URL);
  await useRtl(page, info);
  await openSurface(page, 'geo-list');
  await settle(page);
  const status = page.locator('#geo-record-chrome [data-record-status]');
  await page.locator('[data-list-open-record="CAI"]').click();
  await expect(page.locator('#geo-field-code')).toBeVisible();
  // Modify alone is not a change.
  await page.locator('.geo-record-view [data-geo-record-action="modify"]').last().evaluate(el => el.click());
  await expect(status).toHaveCount(0);
  await page.locator('#geo-field-name').fill('Cairo Governorate X');
  await expect(status).toContainText(text('Unsaved changes', 'تغييرات غير محفوظة'));
  await page.locator('#geo-record-chrome [data-geo-record-action="save"]').click();
  await expect(status).toContainText(text('Saved', 'تم الحفظ'));
  // Another location was not saved, so it must not carry the badge.
  await page.locator('.geo-record-footer .pg-n').click();
  await expect(page.locator('#geo-field-code')).not.toHaveValue('CAI');
  await expect(status).toHaveCount(0);
  // Modify with no edit stays quiet; an edit shows unsaved; Undo clears both.
  await page.locator('.geo-record-view [data-geo-record-action="modify"]').last().evaluate(el => el.click());
  await expect(status).toHaveCount(0);
  await page.locator('#geo-field-name').fill('Another name');
  await expect(status).toContainText(text('Unsaved changes', 'تغييرات غير محفوظة'));
  await page.locator('#geo-record-chrome [data-geo-record-action="undo"]').click();
  await expect(status).toHaveCount(0);
  await expect(status).toHaveCount(0);
});

test('a corrected Geography field clears its message and the badge follows', async ({page}, info) => {
  const rtl = Boolean(info.project.use.rtl);
  const text = (en, ar) => (rtl ? ar : en);
  await boot(page, BASE_URL);
  await useRtl(page, info);
  await openSurface(page, 'geo-list');
  await settle(page);
  await page.locator('#geo-list-add').click();
  await page.locator('#geo-record-chrome [data-geo-record-action="save"]').click();
  const code = page.locator('#geo-field-code');
  const name = page.locator('#geo-field-name');
  const codeError = page.locator('#geo-field-code-error');
  const nameError = page.locator('#geo-field-name-error');
  const status = page.locator('#geo-record-chrome [data-record-status]');
  await expect(codeError).toHaveText(text('Location Code is required.', 'رمز الموقع مطلوب.'));
  await expect(nameError).toHaveText(text('Location Name is required.', 'اسم الموقع مطلوب.'));
  await expect(status).toContainText(/2 fields need attention|2 حقول تحتاج إلى مراجعة/);
  // The attention badge moves focus to the first invalid field.
  await name.focus();
  await status.locator('[data-geo-record-action="first-error"]').click();
  await expect(code).toBeFocused();
  // A failed save keeps the heading on the new record, not the parent.
  await expect(page.locator('#geo-record-chrome')).not.toContainText(/Inactive|غير نشط/);
  await code.fill('ZZ');
  await expect(code).not.toHaveAttribute('aria-invalid');
  await expect(codeError).toBeHidden();
  await expect(name).toHaveAttribute('aria-invalid', 'true');
  await expect(status).toContainText(text('1 field needs attention', 'حقل واحد يحتاج إلى مراجعة'));
  await name.fill('Zed');
  await expect(name).not.toHaveAttribute('aria-invalid');
  await expect(nameError).toBeHidden();
  await expect(status).toContainText(/Unsaved changes|تغييرات غير محفوظة/);
});
