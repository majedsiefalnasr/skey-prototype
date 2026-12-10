import {test, expect} from '@playwright/test';
import {boot, openSurface, settle} from './support/browser.mjs';

test.beforeEach(async ({page, baseURL}) => {
  await boot(page, baseURL);
});

test('Home restores the same topbar actions and releases the inert shell', async ({page}) => {
  await expect(page.locator('.fbody')).toHaveAttribute('inert', '');
  const actions = await page.locator('.lp-actions .right').elementHandle();
  await openSurface(page, 'list');
  await expect(page.locator('.fbody')).not.toHaveAttribute('inert', '');
  expect(await page.locator('.gtop .right').evaluate((node, original) => node === original, actions)).toBe(true);
});

test('reading a notification email preserves unread state and appearance', async ({page}) => {
  await openSurface(page, 'list');
  const unread = Number(await page.locator('#notif-badge').textContent());
  await openSurface(page, 'email');
  await settle(page);
  await expect(page.locator('.email-reading-scroll')).toBeVisible();
  await expect(page.locator('#notif-badge')).toHaveText(String(unread - 1));
});

test('email compose retains send feedback', async ({page}, testInfo) => {
  await openSurface(page, 'list');
  await openSurface(page, 'email');
  await settle(page);
  await page.locator('.email-compose').click();
  await page.locator('#email-compose-to').fill('reader@example.com');
  await page.locator('.email-composer-input').fill('Test message');
  await page.locator('.email-send').click();
  await expect(page.getByText(testInfo.project.use.rtl ? 'تم إرسال الرسالة' : 'Message sent', {exact: true})).toBeVisible();
  await expect(page.locator('.email-composer-input')).toHaveValue('');
});

test('notification tabs preserve keyboard selection', async ({page}) => {
  // The alerts button's aria-label is data-i18n'd (System Alerts /
  // تنبيهات النظام), so key the locator off aria-controls, which never
  // translates.
  const alertsButton = page.locator('button[aria-controls="notifications-popover"]');
  await alertsButton.click();
  const direct = page.locator('.notif-tabs [data-tab="direct"]');
  await direct.focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.notif-tabs [data-tab="email"]')).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('Escape');
  await expect(alertsButton).toBeFocused();
});

test('assistant proposal answers and closes with Escape', async ({page}) => {
  await openSurface(page, 'list');
  await page.locator('.right button.ai-btn').click();
  await expect(page.locator('#aiscrim')).toBeVisible();
  await page.locator('[data-ai="Summarize this invoice"]').first().click();
  await expect(page.locator('#ai-thread')).toContainText('Sales Invoice 126');
  await page.keyboard.press('Escape');
  await expect(page.locator('#aiscrim')).toBeHidden();
});

test('compose fields follow the interface when empty and the message language when filled', async ({page}, testInfo) => {
  await openSurface(page, 'list');
  await openSurface(page, 'email');
  await settle(page);
  await page.locator('.email-compose').click();
  for (const selector of ['#email-compose-subject', '#email-compose-body']) {
    const field = page.locator(selector);
    await expect(field).toHaveCSS('direction', testInfo.project.use.rtl ? 'rtl' : 'ltr');
    await field.fill('رسالة عربية');
    await expect(field).toHaveCSS('direction', 'rtl');
    await field.fill('English message');
    await expect(field).toHaveCSS('direction', 'ltr');
    await field.clear();
    await expect(field).toHaveCSS('direction', testInfo.project.use.rtl ? 'rtl' : 'ltr');
  }
});

test('compose pane labels follow the interface language', async ({page}, testInfo) => {
  const rtl = Boolean(testInfo.project.use.rtl);
  const pick = (en, ar) => (rtl ? ar : en);
  await openSurface(page, 'list');
  await openSurface(page, 'email');
  await settle(page);
  await page.locator('.email-compose').click();
  const pane = page.locator('#email-reading');
  const to = page.locator('#email-compose-to');
  await expect(pane.locator('h2')).toHaveText(pick('New message', 'رسالة جديدة'));
  await expect(pane.locator('[data-draft-status]')).toHaveText(pick('Not saved yet', 'لم تُحفظ بعد'));
  await expect(pane.locator('label[for="email-compose-to"]')).toHaveText(pick('To', 'إلى'));
  await expect(to).toHaveAttribute('placeholder', pick('Name or email…', 'الاسم أو البريد الإلكتروني…'));

  await page.locator('[data-add-cc]').click();
  await expect(pane.locator('label[for="email-compose-cc"]')).toHaveText(pick('Cc', 'نسخة إلى'));
  await expect(page.locator('#email-compose-cc')).toHaveAttribute('placeholder', pick('Add Cc…', 'إضافة نسخة…'));

  await to.fill('reader@example.com');
  await to.press('Enter');
  await expect(pane.locator('[data-remove-recipient]')).toHaveAttribute('aria-label', pick('Remove reader@example.com', 'إزالة reader@example.com'));

  await page.locator('[data-save-draft]').click();
  await expect(pane.locator('[data-draft-status]')).toContainText(pick('Draft saved', 'تم حفظ المسودة'));
  await expect(pane.locator('[data-related-link]')).toHaveText(pick('Link existing…', 'ربط عنصر موجود…'));
});
