// Helpers for keyboard and focus probes: open a screen in a given appearance,
// press keys as a keyboard user does, and record each focus stop.
// Used by scripts/pos-focus-probe.mjs; import it from new probes rather than
// copying it into a temporary folder.
import {chromium} from '@playwright/test';
import {preparePos} from '../tests/support/pos.mjs';

export {chromium};
export const BASE = process.env.PROTOTYPE_URL ?? 'http://127.0.0.1:4183';

export async function setControl(page, id, value) {
  await page.locator(`#${id}`).evaluate((element, next) => {
    if (element.type === 'checkbox') element.checked = next;
    else element.value = next;
    element.dispatchEvent(new Event('change', {bubbles: true}));
  }, value);
}

// Opens a path signed in, with the prototype controls set to one appearance.
// A 390px width is a touch phone unless touch is given.
export async function open(browser, path, {width = 1440, rtl = false, theme = 'light', contrast = false, touch = width === 390} = {}) {
  const context = await browser.newContext({viewport: {width, height: width === 390 ? 844 : 900}, isMobile: touch && width === 390, hasTouch: touch, reducedMotion: 'reduce'});
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  await preparePos(page);
  for (const pattern of ['https://unpkg.com/**', 'https://tile.openstreetmap.org/**']) await page.route(pattern, route => route.abort());
  await page.goto(`${BASE}${path}`, {timeout: 20000});
  await page.locator('.skeleton-overlay').waitFor({state: 'hidden', timeout: 10000});
  await setControl(page, 'simulate-loading', false);
  await setControl(page, 'theme', theme);
  await setControl(page, 'high-contrast', contrast);
  await setControl(page, 'rtl', rtl);
  await page.waitForTimeout(500);
  return {context, page};
}

export const wait = page => page.waitForTimeout(350);

// Focuses the first visible match and presses Enter.
export async function enter(page, selector) {
  const target = page.locator(selector).filter({visible: true}).first();
  await target.focus();
  await page.keyboard.press('Enter');
  await wait(page);
}

export const focused = page =>
  page.evaluate(() => {
    const element = document.activeElement;
    if (!element || element === document.body) return 'BODY';
    const text = (element.getAttribute('aria-label') || element.labels?.[0]?.textContent || element.textContent || element.getAttribute('name') || '').trim().replace(/\s+/g, ' ').slice(0, 40);
    const where = element.closest('[role="dialog"], [role="alertdialog"]') ? 'dlg ' : '';
    return `${where}${element.localName}${element.id ? '#' + element.id : ''}${element.dataset.action ? '[' + element.dataset.action + ']' : ''} "${text}"`;
  });

// Presses Tab and records each stop: whether it is off screen, covered by
// another element, or has no ring (its look, and that of the two boxes
// around it, is the same with and without focus).
export async function walk(page, {max = 60, key = 'Tab'} = {}) {
  const stops = [];
  const seen = new Set();
  for (let index = 0; index < max; index++) {
    await page.keyboard.press(key);
    await page.waitForTimeout(60);
    const stop = await page.evaluate(index => {
      const element = document.activeElement;
      if (!element || element === document.body) return {id: 'body', body: true};
      if (!element.dataset.kbd) element.dataset.kbd = String(index);
      const read = node => {
        if (!node) return '';
        const style = getComputedStyle(node);
        const after = getComputedStyle(node, '::after');
        return [style.outlineStyle === 'none' || style.outlineWidth === '0px' ? 'no-outline' : `${style.outlineWidth} ${style.outlineStyle} ${style.outlineColor}`, style.boxShadow, style.borderTopColor, style.borderBottomColor, style.backgroundColor, style.textDecorationLine, after.boxShadow, after.outlineStyle].join('|');
      };
      const rect = element.getBoundingClientRect();
      const x = Math.min(Math.max(rect.left + rect.width / 2, 0), innerWidth - 1);
      const y = Math.min(Math.max(rect.top + rect.height / 2, 0), innerHeight - 1);
      const top = document.elementFromPoint(x, y);
      const offscreen = rect.width === 0 || rect.bottom <= 0 || rect.top >= innerHeight || rect.right <= 0 || rect.left >= innerWidth;
      const covered = !offscreen && top && !element.contains(top) && !top.contains(element) && !element.labels?.[0]?.contains(top);
      window.kbdLooks ??= {};
      window.kbdLooks[element.dataset.kbd] = [element, element.parentElement, element.parentElement?.parentElement].map(read);
      return {id: element.dataset.kbd, offscreen, covered: covered ? `${top.localName}.${String(top.className).split(' ')[0]}` : ''};
    }, index);
    stop.name = await focused(page);
    // A date or time field takes several Tabs, one per segment.
    if (!stop.body && stops.at(-1)?.id === stop.id) continue;
    if (seen.has(stop.id)) break;
    seen.add(stop.id);
    stops.push(stop);
  }
  const flat = await page.evaluate(() => {
    const active = document.activeElement;
    active?.blur();
    const read = node => {
      if (!node) return '';
      const style = getComputedStyle(node);
      const after = getComputedStyle(node, '::after');
      return [style.outlineStyle === 'none' || style.outlineWidth === '0px' ? 'no-outline' : `${style.outlineWidth} ${style.outlineStyle} ${style.outlineColor}`, style.boxShadow, style.borderTopColor, style.borderBottomColor, style.backgroundColor, style.textDecorationLine, after.boxShadow, after.outlineStyle].join('|');
    };
    const result = Object.entries(window.kbdLooks ?? {}).flatMap(([id, looks]) => {
      const element = document.querySelector(`[data-kbd="${id}"]`);
      if (!element) return [];
      const now = [element, element.parentElement, element.parentElement?.parentElement].map(read);
      return now.join('~') === looks.join('~') ? [id] : [];
    });
    document.querySelectorAll('[data-kbd]').forEach(node => delete node.dataset.kbd);
    window.kbdLooks = {};
    active?.focus?.();
    return result;
  });
  for (const stop of stops) stop.noRing = flat.includes(stop.id);
  return stops;
}

export function report(stops) {
  return stops.map(stop => `    ${stop.name}${stop.noRing ? '  !!NO-RING' : ''}${stop.offscreen ? '  !!OFFSCREEN' : ''}${stop.covered ? '  !!COVERED by ' + stop.covered : ''}`).join('\n');
}
