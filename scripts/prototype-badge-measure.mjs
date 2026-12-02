// PROTOTYPE, throwaway. Measures every visible .badge for #64: font size, box size, truncation and
// wrapping on Customers, Invoices, People and the Point of Sale pages, at 390, 768, 1024 and 1440px,
// left to right and right to left. Read-only.
// Usage: PROTOTYPE_URL=http://127.0.0.1:4173 node scripts/prototype-badge-measure.mjs <outFile>
import {chromium} from '@playwright/test';
import {mkdir, writeFile} from 'node:fs/promises';
import path from 'node:path';

const BASE = process.env.PROTOTYPE_URL ?? 'http://127.0.0.1:4173';
const OUT = process.argv[2];
const WIDTHS = [390, 768, 1024, 1440];
const DIRECTIONS = ['ltr', 'rtl'];
const SCREENS = [
  {id: 'customers-list', path: '/customers/list'},
  {id: 'invoices-cards', path: '/sales-systems-management/sales-invoices', click: '[data-list-view="cards"]'},
  {id: 'people', path: '/help-screens/people-data'},
  {id: 'pos-points', path: '/pos-system-management/point-of-sale'},
  {id: 'pos-reservations', path: '/pos-system-management/reservations'},
  {id: 'pos-clearance', path: '/pos-system-management/sales-clearance'},
  {id: 'pos-settings', path: '/pos-system-management/settings'},
];

function measure() {
  const visible = el => el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden';
  return [...document.querySelectorAll('.badge')].filter(visible).map(el => {
    const rect = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    const lineHeight = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.2;
    return {
      text: el.textContent.trim().slice(0, 28),
      fontSize: parseFloat(cs.fontSize),
      lineHeight,
      width: Math.round(rect.width * 100) / 100,
      height: Math.round(rect.height * 100) / 100,
      truncated: el.scrollWidth > el.clientWidth + 1,
      wrapped: rect.height > lineHeight * 1.5,
    };
  });
}

const browser = await chromium.launch();
const results = [];
try {
  for (const width of WIDTHS) {
    for (const direction of DIRECTIONS) {
      const context = await browser.newContext({viewport: {width, height: 900}, reducedMotion: 'reduce'});
      await context.route('https://cdn.jsdelivr.net/npm/apexcharts**', route => route.abort());
      for (const screen of SCREENS) {
        const page = await context.newPage();
        let row;
        try {
          await page.goto(`${BASE}${screen.path}`);
          await page.locator('.skeleton-overlay').waitFor({state: 'hidden', timeout: 8000}).catch(() => {});
          if (direction === 'rtl') {
            await page.locator('#rtl').evaluate(control => {
              control.checked = true;
              control.dispatchEvent(new Event('change', {bubbles: true}));
            });
          }
          await page.waitForTimeout(900);
          if (screen.click) {
            await page.evaluate(selector => document.querySelector(selector)?.click(), screen.click);
            await page.waitForTimeout(700);
          }
          row = {width, direction, screen: screen.id, badges: await page.evaluate(measure)};
        } catch (error) {
          row = {width, direction, screen: screen.id, error: String(error.message || error).split('\n')[0]};
        }
        results.push(row);
        await page.close();
      }
      await context.close();
    }
  }
} finally {
  await browser.close();
}
const badges = results.flatMap(row => row.badges ?? []);
const summary = {
  states: results.length,
  errors: results.filter(row => row.error).length,
  badges: badges.length,
  fontSizes: [...new Set(badges.map(badge => badge.fontSize))],
  truncated: badges.filter(badge => badge.truncated).length,
  wrapped: badges.filter(badge => badge.wrapped).length,
};
await mkdir(path.dirname(OUT), {recursive: true});
await writeFile(OUT, JSON.stringify({base: BASE, widths: WIDTHS, summary, results}, null, 2));
console.log(JSON.stringify(summary));
