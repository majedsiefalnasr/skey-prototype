// Global search opens a Profile setting at the setting itself (#219): the
// section is shown, a collapsed card opens, the control is in view and holds
// focus. Reached from another screen through the real Ctrl+K palette.
import {test, expect} from '@playwright/test';
import {settle} from './support/browser.mjs';

const BASE = process.env.PARITY_URL ?? 'http://127.0.0.1:4173';

async function gotoRoute(page, path) {
  await page.goto(`${BASE}${path}`);
  const simulateLoading = page.locator('#simulate-loading');
  if (await simulateLoading.isChecked()) await simulateLoading.uncheck();
  await settle(page);
  const kitMin = page.locator('#kit-min');
  if (await kitMin.isVisible()) await kitMin.click();
  await settle(page);
}

async function setArabic(page) {
  await page.locator('#rtl').evaluate(el => {
    el.checked = true;
    el.dispatchEvent(new Event('change', {bubbles: true}));
  });
  await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
}

async function openSetting(page, query, resultText) {
  await page.keyboard.press('Control+k');
  const panel = page.getByRole('dialog').filter({has: page.getByRole('textbox')});
  await expect(panel).toBeVisible();
  await panel.getByRole('textbox').fill(query);
  await expect(panel.getByText(/Profile settings|إعدادات الملف الشخصي/)).toBeVisible();
  await panel.getByRole('option', {name: new RegExp(resultText)}).first().click();
  await settle(page);
}

const inView = async locator => {
  const box = await locator.boundingBox();
  const viewport = locator.page().viewportSize();
  expect(box).not.toBeNull();
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);
};

test('a Profile setting result opens at the setting, from another screen @quick', async ({page}) => {
  await gotoRoute(page, '/customers/list');
  await openSetting(page, 'motion', 'Motion');
  await expect(page).toHaveURL(/\/system\/profile\?section=appearance&setting=motion$/);
  const group = page.locator('[data-profile-setting="motion"]');
  await expect(group).toBeVisible();
  await expect(group.locator('[aria-checked="true"]')).toBeFocused();
  await inView(group);
});

test('a collapsed card opens so the setting is reachable', async ({page}) => {
  await gotoRoute(page, '/system/profile?section=appearance');
  const header = page.locator('[data-profile-setting-card="motion"]').getByRole('button').first();
  await header.click();
  await expect(header).toHaveAttribute('aria-expanded', 'false');
  await openSetting(page, 'motion', 'Motion');
  await expect(header).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('[data-profile-setting="motion"] [aria-checked="true"]')).toBeFocused();
});

test('keyboard selection opens the highlighted Profile setting', async ({page}) => {
  await gotoRoute(page, '/customers/list');
  await page.keyboard.press('Control+k');
  const panel = page.getByRole('dialog').filter({has: page.getByRole('textbox')});
  await panel.getByRole('textbox').fill('motion');
  await page.keyboard.press('ArrowDown');
  await expect(panel.getByRole('option', {name: /Motion/}).first()).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/setting=motion$/);
  await expect(page.locator('[data-profile-setting="motion"] [aria-checked="true"]')).toBeFocused();
});

test('a Security setting focuses its button', async ({page}) => {
  await gotoRoute(page, '/customers/list');
  await openSetting(page, 'pin', 'PIN code');
  await expect(page).toHaveURL(/setting=pin$/);
  await expect(page.locator('[data-profile-setting="pin"]')).toBeFocused();
});

test('Back returns to the screen the search started from', async ({page}) => {
  await gotoRoute(page, '/customers/list');
  await openSetting(page, 'contrast', 'High contrast');
  await expect(page).toHaveURL(/setting=contrast$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/customers\/list/);
});

test('Arabic: search by the Arabic title opens the setting', async ({page}) => {
  await gotoRoute(page, '/customers/list');
  await setArabic(page);
  await openSetting(page, 'الحركة', 'الحركة');
  await expect(page).toHaveURL(/setting=motion$/);
  await expect(page.locator('[data-profile-setting="motion"] [aria-checked="true"]')).toBeFocused();
});

test('Arabic keeps Latin digits in a setting value', async ({page}) => {
  await gotoRoute(page, '/system/profile?section=appearance&setting=scale');
  await setArabic(page);
  await expect(page.locator('#appearance-scale-value')).toHaveText('100%');
});

test('a deep link to a setting reveals it on load', async ({page}) => {
  await gotoRoute(page, '/system/profile?section=security&setting=password');
  await expect(page.locator('[data-profile-setting="password"]')).toBeFocused();
});

test('an unknown setting in the URL falls back to the section', async ({page}) => {
  await gotoRoute(page, '/system/profile?section=security&setting=nope');
  await expect(page.locator('#profile-section-security')).toBeVisible();
  await expect(page).toHaveURL(/\/system\/profile\?section=security$/);
});

test('a setting paired with the wrong section is removed from the URL', async ({page}) => {
  await gotoRoute(page, '/system/profile?section=security&setting=motion');
  await expect(page.locator('#profile-section-security')).toBeVisible();
  await expect(page).toHaveURL(/\/system\/profile\?section=security$/);
});
