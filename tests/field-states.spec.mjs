import {test, expect} from '@playwright/test';
import {blockJsDelivr, settle} from './support/browser.mjs';

const CUSTOMERS_LIST_PATH = '/customers/list';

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
  await expect(nameField(page)).toHaveAttribute('data-field-fresh', '');

  // Saving again with the same invalid field does not replay the fresh cue.
  await saveBtn(page).click();
  await settle(page);
  await expect(nameField(page)).toHaveAttribute('aria-invalid', 'true');
  await expect(nameField(page)).not.toHaveAttribute('data-field-fresh');
  await expect(recordStatus(page)).not.toContainText(savedText);

  // Clicking the error badge moves focus back to the first invalid field.
  await saveBtn(page).focus();
  await firstErrorBadge(page).click();
  await expect(nameField(page)).toBeFocused();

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
