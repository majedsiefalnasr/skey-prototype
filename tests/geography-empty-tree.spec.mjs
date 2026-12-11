import {test, expect} from '@playwright/test';
import {boot, openSurface} from './support/browser.mjs';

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

// Deletes the tree rooted at `code` from the flow view of the open record.
async function deleteTree(page, code) {
  // On a narrow screen the hierarchy lives in a dialog behind the panel toggle.
  const inDialog = test.info().project.use.isMobile;
  if (inDialog) await page.locator('[data-geo-tree-collapse]').click();
  const hierarchy = inDialog ? page.locator('#geo-hierarchy-scrim') : page;
  await hierarchy.locator('[data-geo-view="flow"]').click();
  await hierarchy.locator(`[data-geo-flow-node-action="delete"][data-geo-node-target="${code}"]`).evaluate(el => el.click());
  await expect(page.locator('#geo-delete-tree-scrim')).toHaveClass(/open/);
  await page.locator('#geo-delete-tree-confirm-input').fill(code);
  await page.locator('#geo-delete-tree-confirm').click();
  await expect(page.locator('#geo-delete-tree-scrim')).not.toHaveClass(/open/);
}

// The fixture holds one root tree (EG) with its 11 children; deleting it
// empties GEO_ROWS completely.
async function deleteOnlyTree(page) {
  await openSurface(page, 'geo-list');
  await page.locator('[data-list-open-record]').first().click();
  await deleteTree(page, 'EG');
}

test('deleting the last geography tree returns to the list without an error', async ({page}) => {
  await deleteOnlyTree(page);
  await expect(page.locator('#geo-list-add')).toBeVisible();
  await expect(page.locator('[data-list-open-record]')).toHaveCount(0);
});

test('New location works when no geography locations exist', async ({page}) => {
  await deleteOnlyTree(page);
  await page.locator('#geo-list-add').click();
  await expect(page.locator('#geo-field-name')).toBeEditable();
});

// Guard against over-correcting: the empty-list branch must not fire while
// another tree remains. This passes without the fix too; it pins the
// behaviour the fix must keep.
test('deleting one of two trees keeps the other and stays on a valid record', async ({page}) => {
  await openSurface(page, 'geo-list');
  await page.locator('#geo-list-add').click();
  await page.locator('#geo-field-code').fill('T2');
  await page.locator('#geo-field-name').fill('Second tree');
  await page.locator('#geo-field-parent').selectOption('');
  await page.locator('#geo-record-chrome [data-geo-record-action="save"]').click();
  await expect(page.locator('#geo-field-code')).toHaveValue('T2');
  await deleteTree(page, 'EG');
  await expect(page.locator('#geo-field-code')).toHaveValue('T2');
  await expect(page.locator('#geo-field-name')).toHaveValue('Second tree');
  await expect(page.locator('[data-geo-node="EG"]')).toHaveCount(0);
});
