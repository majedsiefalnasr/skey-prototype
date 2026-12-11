import {test, expect} from '@playwright/test';
import {boot, openSurface, settle} from './support/browser.mjs';

const pageErrors = new WeakMap();
test.beforeEach(async ({page}) => {
  const errors = [];
  pageErrors.set(page, errors);
  page.on('pageerror', error => errors.push(error.message));
  await boot(page, process.env.PARITY_URL ?? 'http://127.0.0.1:4173');
});

test.afterEach(async ({page}) => {
  expect(pageErrors.get(page) ?? []).toEqual([]);
});

// Fixture tree: EG (Egypt) > CAI (Cairo Governorate) > NSC (Nasr City), and
// EG > GIZ (Giza Governorate).
async function openRecord(page, code) {
  await page.locator(`[data-list-open-record="${code}"]`).click();
  await expect(page.locator('#geo-field-code')).toBeVisible();
}

// Edits one field set of the open record and saves it. The Modify item sits
// in a closed menu, so it is clicked directly, as the other geography specs do.
async function editAndSave(page, {name, parent}) {
  await page.locator('.geo-record-view [data-geo-record-action="modify"]').last().evaluate(el => el.click());
  if (name !== undefined) await page.locator('#geo-field-name').fill(name);
  if (parent !== undefined) await page.locator('#geo-field-parent').selectOption(parent);
  await page.locator('#geo-record-chrome [data-geo-record-action="save"]').click();
  await expect(page.locator('#geo-field-name')).toHaveJSProperty('readOnly', true);
}

async function backToList(page) {
  await page.locator('.geo-back-list').first().click();
  await expect(page.locator('#geo-list-add')).toBeVisible();
  await settle(page);
}

test.beforeEach(async ({page}) => {
  await openSurface(page, 'geo-list');
});

test('renaming a parent updates the parent name shown for its children', async ({page}) => {
  await openRecord(page, 'CAI');
  await editAndSave(page, {name: 'Cairo Renamed'});
  await backToList(page);
  const list = page.locator('.geo-list-view');
  await expect(list).toContainText('CAI - Cairo Renamed');
  await expect(list).not.toContainText('CAI - Cairo Governorate');
});

test('renaming the root updates its direct children and leaves deeper rows alone', async ({page}) => {
  await openRecord(page, 'EG');
  await editAndSave(page, {name: 'Egypt Renamed'});
  await backToList(page);
  const list = page.locator('.geo-list-view');
  await expect(list).toContainText('EG - Egypt Renamed');
  await expect(list).not.toContainText(/EG - Egypt(?! Renamed)/);
  // Nasr City hangs off Cairo, so its parent name is unchanged.
  await expect(list).toContainText('CAI - Cairo Governorate');
});

test('moving a location shows its new parent name', async ({page}) => {
  await openRecord(page, 'NSC');
  await editAndSave(page, {parent: 'GIZ'});
  await backToList(page);
  await expect(page.locator('.geo-list-view')).toContainText('GIZ - Giza Governorate');
});
