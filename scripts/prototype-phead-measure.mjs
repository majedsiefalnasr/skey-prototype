// PROTOTYPE, throwaway. Measures the page heading for #65: whether it sits in `.phead`, the size
// and weight of the h1, its inset from the page edge, the breadcrumb position, any framed box around
// it, and page-level sideways scroll, on the five admin Point of Sale pages and on People and
// Customers as the reference, at 390, 768, 1024 and 1440px, left to right and right to left. Read-only.
// Usage: PROTOTYPE_URL=http://127.0.0.1:4173 node scripts/prototype-phead-measure.mjs <outFile>
import {chromium} from '@playwright/test';
import {mkdir, writeFile} from 'node:fs/promises';
import path from 'node:path';

const BASE = process.env.PROTOTYPE_URL ?? 'http://127.0.0.1:4173';
const OUT = process.argv[2];
const WIDTHS = [390, 768, 1024, 1440];
const DIRECTIONS = ['ltr', 'rtl'];
const SCREENS = [
  {id: 'reservations', path: '/pos-system-management/reservations'},
  {id: 'clearance', path: '/pos-system-management/sales-clearance'},
  {id: 'return-payments', path: '/pos-system-management/return-payments'},
  {id: 'settings', path: '/pos-system-management/settings'},
  {id: 'kitchen', path: '/pos-system-management/kitchen'},
  {id: 'people-reference', path: '/help-screens/people-data'},
  {id: 'customers-reference', path: '/customers/list'},
];

function measure() {
  const visible = el => el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden';
  const page = document.querySelector('.page-content');
  const pageBox = page.getBoundingClientRect();
  const rtl = getComputedStyle(page).direction === 'rtl';
  const h1 = [...page.querySelectorAll('h1')].find(visible);
  if (!h1) return {missing: 'h1'};
  const hb = h1.getBoundingClientRect();
  const hs = getComputedStyle(h1);
  const crumbs = [...page.querySelectorAll('.crumbs, nav[aria-label="Breadcrumb"]')].find(visible);
  const cb = crumbs?.getBoundingClientRect();
  let framed = null;
  for (let node = h1.parentElement; node && node !== page; node = node.parentElement) {
    const cs = getComputedStyle(node);
    if (parseFloat(cs.borderTopWidth) > 0) {
      const box = node.getBoundingClientRect();
      framed = {tag: node.tagName.toLowerCase(), left: Math.round(box.left - pageBox.left), width: Math.round(box.width), height: Math.round(box.height)};
      break;
    }
  }
  const phead = h1.closest('.phead');
  const pb = phead?.getBoundingClientRect();
  const inset = box => Math.round(rtl ? pageBox.right - box.right : box.left - pageBox.left);
  return {
    text: h1.textContent.trim().slice(0, 40),
    hasPhead: Boolean(phead),
    h1: {fontSize: parseFloat(hs.fontSize), lineHeight: hs.lineHeight, weight: hs.fontWeight, inset: inset(hb), top: Math.round(hb.top - pageBox.top), height: Math.round(hb.height)},
    crumbs: cb ? {inset: inset(cb), top: Math.round(cb.top - pageBox.top), fontSize: parseFloat(getComputedStyle(crumbs).fontSize)} : null,
    phead: pb ? {inset: inset(pb), top: Math.round(pb.top - pageBox.top), height: Math.round(pb.height), width: Math.round(pb.width)} : null,
    framed,
    pageScrollsSideways: page.scrollWidth > page.clientWidth + 1,
    documentScrollsSideways: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
  };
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
          await page.waitForTimeout(1100);
          row = {width, direction, screen: screen.id, ...(await page.evaluate(measure))};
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
const summary = {
  states: results.length,
  errors: results.filter(row => row.error || row.missing).length,
  withPhead: results.filter(row => row.hasPhead).length,
  framed: results.filter(row => row.framed).length,
  sideways: results.filter(row => row.pageScrollsSideways || row.documentScrollsSideways).length,
};
await mkdir(path.dirname(OUT), {recursive: true});
await writeFile(OUT, JSON.stringify({base: BASE, widths: WIDTHS, summary, results}, null, 2));
console.log(JSON.stringify(summary));
