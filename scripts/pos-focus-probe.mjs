// Walks the POS order and payment screens with Tab and lists every stop that
// has no ring, is off screen or is covered (for example by a sticky bar).
// Read-only. Writes <outDir>/<screen>.json and <outDir>/<screen>.png.
// Usage: PROTOTYPE_URL=http://127.0.0.1:4183 node scripts/pos-focus-probe.mjs <outDir> [--width=390] [--rtl] [--theme=dark] [--contrast]
import {mkdir, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {chromium, enter, open, report, walk} from './probe-browser.mjs';
import {POS_PATH, pointCard} from '../tests/support/pos.mjs';

const OUT = process.argv[2];
if (!OUT) throw new Error('Usage: node scripts/pos-focus-probe.mjs <outDir> [--width=390] [--rtl] [--theme=dark] [--contrast]');
const flag = name => process.argv.find(arg => arg === `--${name}` || arg.startsWith(`--${name}=`));
const value = name => flag(name)?.split('=')[1];
const options = {width: Number(value('width') ?? 1440), rtl: Boolean(flag('rtl')), theme: value('theme') ?? 'light', contrast: Boolean(flag('contrast'))};

async function record(page, screen) {
  await page.evaluate(() => document.querySelector('#app-main')?.focus());
  const stops = await walk(page, {max: 50});
  const end = stops.findIndex(stop => stop.name.includes('Skip to main') || stop.name === 'BODY');
  const own = end < 0 ? stops : stops.slice(0, end);
  const flagged = own.filter(stop => stop.noRing || stop.offscreen || stop.covered);
  await writeFile(path.join(OUT, `${screen}.json`), JSON.stringify({options, stops: own}, null, 2));
  await page.screenshot({path: path.join(OUT, `${screen}.png`)});
  console.log(`${screen}: ${own.length} stops, ${flagged.length} flagged`);
  if (flagged.length) console.log(report(flagged));
}

await mkdir(OUT, {recursive: true});
const browser = await chromium.launch();
const {page} = await open(browser, POS_PATH, options);
await pointCard(page, 'main-hall').click();
await enter(page, '[data-action="table"][data-id="A3"]');
await enter(page, '[data-pos-dialog] [data-action="table-open"]');
await record(page, 'order');
await enter(page, '.pos-view [data-action="pay"]');
await record(page, 'payment');
await browser.close();
