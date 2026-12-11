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

// The fixture holds one root tree (EG) with its 11 children; deleting it
// empties GEO_ROWS completely.
async function deleteOnlyTree(page) {
  await openSurface(page, 'geo-list');
  await page.locator('[data-list-open-record]').first().click();
  // On a narrow screen the hierarchy lives in a dialog behind the panel toggle.
  const inDialog = test.info().project.use.isMobile;
  if (inDialog) await page.locator('[data-geo-tree-collapse]').click();
  const hierarchy = inDialog ? page.locator('#geo-hierarchy-scrim') : page;
  await hierarchy.locator('[data-geo-view="flow"]').click();
  await hierarchy.locator('[data-geo-flow-node-action="delete"]').first().evaluate(el => el.click());
  await expect(page.locator('#geo-delete-tree-scrim')).toHaveClass(/open/);
  await page.locator('#geo-delete-tree-confirm-input').fill('EG');
  await page.locator('#geo-delete-tree-confirm').click();
  await expect(page.locator('#geo-delete-tree-scrim')).not.toHaveClass(/open/);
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
