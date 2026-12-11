import {test, expect} from '@playwright/test';
import {boot, openSurface} from './support/browser.mjs';

const pageErrors = new WeakMap();
test.beforeEach(async ({page}) => {
  // Narrow screens move the flow into the hierarchy dialog, a different path this
  // spec does not drive yet, so it runs on the desktop projects only.
  test.skip(test.info().project.name.startsWith('mobile'), 'narrow-screen hierarchy dialog path not covered yet');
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
  await page.locator('[data-geo-view="flow"]').click();
  await page.locator('[data-geo-flow-node-action="delete"]').first().evaluate(el => el.click());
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
