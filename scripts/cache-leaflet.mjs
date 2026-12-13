// Cache the Leaflet 1.9.4 map files the location picker loads from unpkg, for repeatable, offline browser verification.
// The hashes are Leaflet's published SRI values; the production URLs and loader are unchanged.
import {readFile, writeFile, mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';

export const leafletBase = 'https://unpkg.com/leaflet@1.9.4/dist/';
const integrity = {
  'leaflet.css': 'sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=',
  'leaflet.js': 'sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=',
};

export async function readLeaflet(name) {
  if (!(name in integrity)) throw new Error(`Unknown Leaflet file: ${name}`);
  const cachePath = new URL(`../.baseline/leaflet-1.9.4/${name}`, import.meta.url);
  let body;
  let fetched = false;
  try {
    body = await readFile(cachePath);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    const response = await fetch(leafletBase + name, {signal: AbortSignal.timeout(30000)});
    if (!response.ok) throw new Error(`Leaflet CDN returned ${response.status}`);
    body = Buffer.from(await response.arrayBuffer());
    fetched = true;
  }
  if (`sha256-${createHash('sha256').update(body).digest('base64')}` !== integrity[name]) {
    throw new Error(`Leaflet cache for ${name} does not match the published integrity hash`);
  }
  if (fetched) {
    await mkdir(new URL('../.baseline/leaflet-1.9.4/', import.meta.url), {recursive: true});
    await writeFile(cachePath, body);
  }
  return body;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  for (const name of Object.keys(integrity)) await readLeaflet(name);
  console.log('Verified Leaflet 1.9.4 cached in .baseline/leaflet-1.9.4/');
}
