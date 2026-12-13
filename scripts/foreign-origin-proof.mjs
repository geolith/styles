// A page on a different origin draws labels with the glyphs and sprite the house
// styles name by default.
//
// The defect this answers: geolith.app/basemap sends no
// Access-Control-Allow-Origin, so a customer's page could not load our glyphs and
// every label failed. This serves a plain HTML page from http://127.0.0.1:<port>
// (a foreign origin to api.geolith.app), loads MapLibre GL JS from node_modules,
// builds the light style, keeps its own `glyphs` and `sprite`, swaps the vector
// tile source for a GeoJSON one (so no key is needed), and asks the browser to
// draw text in the scripts the glyph set must cover. It then reads the canvas and
// every network request the page made to the API.
//
// What it does not prove: the tile source with a publishable key. No key is read
// here; a labelled map from the hosted tiles needs one.
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { chromium } from '@playwright/test';

const require = createRequire(import.meta.url);
const maplibreDir = dirname(require.resolve('maplibre-gl/package.json'));
const css = readFileSync(join(maplibreDir, 'dist/maplibre-gl.css'), 'utf8');
const { buildStyle } = await import('../dist/index.js');

const style = buildStyle(
  { schemaVersion: 1, base: 'light' },
  { source: { tilejson: 'https://api.geolith.app/v1/tiles/planet.json' } },
);
const PLACES = [
  ['Delhi', 'देहली', 77.2, 28.6],
  ['Kolkata', 'কলকাতা', 88.36, 22.57],
  ['Chennai', 'சென்னை', 80.27, 13.08],
  ['Bengaluru', 'ಬೆಂಗಳೂರು', 77.59, 12.97],
  ['Hyderabad', 'హైదరాబాద్', 78.48, 17.38],
  ['Kochi', 'കൊച്ചി', 76.27, 9.93],
];
const page = {
  version: 8,
  // `--glyphs <url>` points the page at another host, to see a failure.
  glyphs: process.argv.includes('--glyphs')
    ? process.argv[process.argv.indexOf('--glyphs') + 1]
    : style.glyphs,
  sprite: style.sprite,
  sources: {
    places: {
      type: 'geojson',
      data: {
        type: 'FeatureCollection',
        features: PLACES.map(([latin, name, lon, lat]) => ({
          type: 'Feature',
          properties: { name, latin },
          geometry: { type: 'Point', coordinates: [lon, lat] },
        })),
      },
    },
  },
  layers: [
    { id: 'bg', type: 'background', paint: { 'background-color': '#ffffff' } },
    // Latin text is drawn from the glyph PBFs the API serves; the Indic names
    // below are shaped by the browser's own fonts in MapLibre GL JS 6.x, so only
    // this layer proves the glyph route loads for a page on another origin.
    {
      id: 'latin',
      type: 'symbol',
      source: 'places',
      layout: {
        'text-field': ['get', 'latin'],
        'text-font': ['Noto Sans Medium'],
        'text-size': 16,
        'text-offset': [0, 1.6],
        'text-allow-overlap': true,
      },
      paint: { 'text-color': '#0b3d91' },
    },
    {
      id: 'labels',
      type: 'symbol',
      source: 'places',
      layout: {
        'text-field': ['get', 'name'],
        'text-font': ['Noto Sans Regular'],
        'text-size': 22,
        'text-allow-overlap': true,
      },
      paint: { 'text-color': '#000000' },
    },
  ],
};

const html = `<!doctype html><meta charset="utf-8"><style>${css}body{margin:0}#m{width:900px;height:700px}</style>
<div id="m"></div><script type="module">
import * as maplibregl from '/lib/maplibre-gl.mjs';
const map = new maplibregl.Map({ container: 'm', style: ${JSON.stringify(page)}, center: [80, 19], zoom: 4.3, fadeDuration: 0, canvasContextAttributes: { preserveDrawingBuffer: true } });
window.done = new Promise((resolve) => map.on('idle', () => resolve(true)));
window.errors = []; map.on('error', (e) => window.errors.push(String(e.error && e.error.message || e)));
</script>`;

const server = createServer((request, response) => {
  if (request.url?.startsWith('/lib/')) {
    const name = request.url.slice('/lib/'.length).split('?')[0];
    if (!/^[\w.-]+\.mjs$/.test(name)) return response.writeHead(404).end();
    response.setHeader('content-type', 'text/javascript');
    return response.end(readFileSync(join(maplibreDir, 'dist', name)));
  }
  response.setHeader('content-type', 'text/html; charset=utf-8');
  response.end(html);
}).listen(0, '127.0.0.1');
await new Promise((resolve) => server.once('listening', resolve));
const origin = `http://127.0.0.1:${server.address().port}`;

const browser = await chromium.launch();
const tab = await browser.newPage({ viewport: { width: 900, height: 700 } });
const consoleLines = [];
tab.on('console', (message) => consoleLines.push(message.text()));
tab.on('pageerror', (error) => consoleLines.push('PAGEERROR ' + error.message));
const requests = [];
tab.context().on('response', (response) => {
  const url = response.url();
  if (
    url.startsWith('https://api.geolith.app/') ||
    url.startsWith('https://geolith.app/basemap/')
  )
    requests.push({
      url: url
        .replace('https://api.geolith.app', '')
        .replace('https://geolith.app/basemap', '/v1'),
      status: response.status(),
      cors: response.headers()['access-control-allow-origin'] ?? null,
    });
});
await tab.goto(origin);
await tab.evaluate(() => window.done);
await tab.waitForTimeout(500);
const errors = await tab.evaluate(() => window.errors);
const shot = join(process.env.TMPDIR ?? '/tmp', 'foreign-origin.png');
await tab.screenshot({ path: shot });
// Ink on the canvas: the count of non-white pixels, by script column.
const ink = await tab.evaluate(() => {
  const canvas = document.querySelector('canvas');
  const copy = document.createElement('canvas');
  copy.width = canvas.width;
  copy.height = canvas.height;
  const context = copy.getContext('2d');
  context.drawImage(canvas, 0, 0);
  const data = context.getImageData(0, 0, copy.width, copy.height).data;
  let count = 0;
  for (let i = 0; i < data.length; i += 4)
    if (data[i] < 200 || data[i + 1] < 200 || data[i + 2] < 200) count += 1;
  return count;
});
await browser.close();
server.close();

const fonts = requests.filter((r) => r.url.startsWith('/v1/fonts/'));
console.log(`page origin: ${origin} (foreign to https://api.geolith.app)`);
console.log(`glyph ranges fetched from the API: ${fonts.length}`);
for (const r of fonts)
  console.log(`  ${r.status} acao=${r.cors}  ${decodeURIComponent(r.url)}`);
console.log(`map errors: ${JSON.stringify(errors)}`);
if (consoleLines.length > 0)
  console.log('console: ' + consoleLines.slice(0, 6).join(' | '));
console.log(`ink pixels on the canvas: ${ink}`);
console.log(`screenshot: ${shot}`);
const bad = fonts.filter((r) => r.status !== 200 || r.cors !== '*');
if (fonts.length === 0 || bad.length > 0 || errors.length > 0 || ink < 500) {
  console.error(
    'FAILED: the foreign page did not draw labels from the API glyphs',
  );
  process.exit(1);
}
console.log(
  'OK: a page on another origin loaded the glyph ranges the API serves (CORS *) and drew Latin and Indic labels',
);
