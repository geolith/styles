// A real browser, MapLibre GL JS, and `geolith://` (PROTOTYPE; see
// docs/geolith-addresses.md and the decision note it belongs to).
//
// Two origins, as in production: a page origin and a stub of the API on another
// port, so the browser does its real cross-origin work and a header the API did
// not allow would fail. The stub API answers like the hosted one where it
// matters here:
//
// - `/v1/styles/house/<base>.json`: the package's own house style, no key in it;
// - `/v1/tiles/planet.json`: a TileJSON whose tiles name no key;
// - `/v1/tiles/planet/{z}/{x}/{y}.mvt`: 401 unless `Authorization: Bearer gc_pk_…`;
//   the tiles are the public Protomaps build (the schema ours follow), read from
//   a cache on disk, so a run is offline after the first.
//
// It logs every request it gets and every URL the browser asked for, and the run
// FAILS if any URL carries the key, if the console reports an error, or if the
// canvas is blank.
//
//   node scripts/address-proof.js [--runs 5] [--latency <ms>] [--out <dir>]
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { chromium } from '@playwright/test';
import { PNG } from 'pngjs';

import { KEY, startApi } from './address-stub-api.js';

const say = (line) => process.stdout.write(`${line}\n`);
const require = createRequire(import.meta.url);
const root = new URL('..', import.meta.url).pathname;
const maplibreDir = join(
  dirname(require.resolve('maplibre-gl/package.json')),
  'dist',
);
const argument = (name, fallback) => {
  const at = process.argv.indexOf(name);
  return at === -1 ? fallback : process.argv[at + 1];
};
const RUNS = Number(argument('--runs', '5'));
// Milliseconds the stub API waits before it answers: a real network is not instant.
const LATENCY = Number(argument('--latency', '0'));
const OUT = argument('--out', join(root, '.cache/address-proof'));
mkdirSync(OUT, { recursive: true });

/** The page origin: MapLibre, the built `@geolith/styles/maplibre`, and the pages. */
function startPages(apiOrigin) {
  const page = (body) => `<!doctype html><meta charset="utf-8">
<style>html,body{margin:0}#map{width:800px;height:600px}</style>
<div id="map"></div>
<script type="module">
import * as maplibregl from '/lib/maplibre-gl.mjs';
import { geolith, createProtocol } from '/pkg/maplibre.js';
const API = ${JSON.stringify(apiOrigin)};
const KEY = ${JSON.stringify(KEY)};
const T0 = performance.now();
window.__errors = [];
window.__calls = [];
const idle = (map) => new Promise((resolve) => map.once('idle', resolve));
async function run(map) {
  map.on('error', (event) => window.__errors.push(String(event.error?.message ?? event)));
  await idle(map);
  window.__firstIdle = performance.now() - T0;
  // A pan at z12: new tiles, none cached.
  map.jumpTo({ center: [13.405, 52.52], zoom: 12 });
  await idle(map);
  const p0 = performance.now();
  map.panBy([800, 300], { duration: 0 });
  await idle(map);
  window.__pan = performance.now() - p0;
  window.__done = true;
}
const view = { container: 'map', center: [13.405, 52.52], zoom: 9, fadeDuration: 0, canvasContextAttributes: { preserveDrawingBuffer: true } };
${body}
</script>`;
  const pages = {
    // The user-written snippet of the hosted docs: https URLs, one function passed.
    https: `
const map = new maplibregl.Map({ ...view,
  style: API + '/v1/styles/house/light.json',
  transformRequest: (url) => url.startsWith(API + '/v1/') ? { url, headers: { Authorization: 'Bearer ' + KEY } } : undefined });
run(map);`,
    // Mechanism 2 with the helper: the address resolved to https, one function passed.
    transform: `
geolith.accessToken = KEY; geolith.apiBase = API;
const map = new maplibregl.Map({ ...view,
  style: geolith.style('geolith://styles/house/light'),
  transformRequest: geolith.transformRequest });
run(map);`,
    // Mechanism 1: the scheme, no function passed to the map.
    protocol: `
geolith.use(maplibregl, { accessToken: KEY, apiBase: API });
const map = new maplibregl.Map({ ...view, style: 'geolith://styles/house/light' });
run(map);`,
    // Mechanism 1, with the loader wrapped to count what MapLibre asked it for.
    counted: `
const load = createProtocol({ accessToken: KEY, apiBase: API });
maplibregl.addProtocol('geolith', async (params, abort) => {
  window.__calls.push(params.type + ' ' + params.url.replace(/\\/\\d+\\/\\d+\\/\\d+\\.mvt$/, '/z/x/y.mvt'));
  return load(params, abort);
});
const map = new maplibregl.Map({ ...view, style: 'geolith://styles/house/light' });
run(map);`,
    // The CPU cost of the loader itself, per tile, on the main thread: the address
    // is parsed and resolved and a 60 KB answer is read; the network is a stub.
    micro: `
const body = new ArrayBuffer(60000);
const load = createProtocol({ accessToken: KEY, apiBase: API, fetch: async () => new Response(body.slice(0), { headers: { 'cache-control': 'public' } }) });
const N = 3000; const controller = new AbortController();
for (let i = 0; i < 300; i += 1) await load({ url: 'geolith://tiles/planet/12/' + i + '/7.mvt', type: 'arrayBuffer' }, controller);
const t = performance.now();
for (let i = 0; i < N; i += 1) await load({ url: 'geolith://tiles/planet/12/' + (i % 4000) + '/7.mvt', type: 'arrayBuffer' }, controller);
window.__micro = ((performance.now() - t) / N) * 1000; window.__done = true;`,
    // Can geolith.use() replace maplibregl.Map for every map? An ES module namespace is read-only.
    patch: `
let outcome;
try { maplibregl.Map = class extends maplibregl.Map {}; outcome = 'replaced'; }
catch (error) { outcome = error.name + ': ' + error.message; }
window.__patch = outcome; window.__done = true;`,
  };
  const server = createServer((request, response) => {
    const url = new URL(request.url ?? '/', 'http://x');
    const send = (type, body) =>
      response
        .writeHead(200, { 'content-type': type, 'cache-control': 'no-store' })
        .end(body);
    const mode = /^\/page\/([a-z]+)\.html$/.exec(url.pathname);
    if (mode !== null && pages[mode[1]] !== undefined)
      return send('text/html; charset=utf-8', page(pages[mode[1]]));
    const lib = /^\/lib\/([\w.-]+\.mjs)$/.exec(url.pathname);
    if (lib !== null && existsSync(join(maplibreDir, lib[1])))
      return send('text/javascript', readFileSync(join(maplibreDir, lib[1])));
    const pkg = /^\/pkg\/([\w.-]+\.js)$/.exec(url.pathname);
    if (pkg !== null && existsSync(join(root, 'dist', pkg[1])))
      return send('text/javascript', readFileSync(join(root, 'dist', pkg[1])));
    response.writeHead(404).end();
  }).listen(0, '127.0.0.1');
  return new Promise((resolve) =>
    server.once('listening', () =>
      resolve({
        origin: `http://127.0.0.1:${server.address().port}`,
        close: () => server.close(),
      }),
    ),
  );
}

/** How many distinct colours a screenshot holds: a blank map holds a handful. */
function colours(buffer) {
  const png = PNG.sync.read(buffer);
  const seen = new Set();
  for (let i = 0; i < png.data.length; i += 4)
    seen.add((png.data[i] << 16) | (png.data[i + 1] << 8) | png.data[i + 2]);
  return seen.size;
}

const median = (values) =>
  [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];

async function once(browser, pages, api, mode) {
  const context = await browser.newContext({
    viewport: { width: 800, height: 600 },
  });
  const urls = [];
  context.on('request', (request) => urls.push(request.url()));
  const page = await context.newPage();
  const messages = [];
  page.on('console', (message) => {
    if (message.type() === 'error') messages.push(message.text());
  });
  page.on('pageerror', (error) => messages.push(error.message));
  api.log.length = 0;
  await page.goto(`${pages.origin}/page/${mode}.html`);
  if (mode === 'micro') {
    await page.waitForFunction(() => window.__done === true, null, {
      timeout: 60_000,
    });
    const microsecondsPerTile = await page.evaluate(() => window.__micro);
    await context.close();
    return { microsecondsPerTile };
  }
  if (mode === 'patch') {
    await page.waitForFunction(() => window.__done === true, null, {
      timeout: 30_000,
    });
    const patch = await page.evaluate(() => window.__patch);
    await context.close();
    return { patch };
  }
  await page.waitForFunction(() => window.__done === true, null, {
    timeout: 120_000,
  });
  const result = await page.evaluate(() => ({
    firstIdle: window.__firstIdle,
    pan: window.__pan,
    errors: window.__errors,
    calls: window.__calls,
  }));
  const shot = await page.screenshot();
  await context.close();
  const keyed = urls.filter((url) => /gc_pk_|api_key|access_token/.test(url));
  return {
    ...result,
    consoleErrors: messages,
    keyInUrl: keyed,
    colours: colours(shot),
    shot,
    apiLog: api.log.map((entry) => ({ ...entry })),
  };
}

const api = await startApi(LATENCY);
const pages = await startPages(api.origin);
const browser = await chromium.launch();
const failures = [];
const summary = {};

// Warm the tile cache once, so the timed runs never wait for the internet.
await once(browser, pages, api, 'https');

const MODES = ['https', 'transform', 'protocol'];
const all = Object.fromEntries(MODES.map((mode) => [mode, []]));
// Interleaved, so a machine that gets busier does not favour one mode.
for (let i = 0; i < RUNS; i += 1)
  for (const mode of MODES)
    all[mode].push(await once(browser, pages, api, mode));

for (const mode of MODES) {
  const runs = all[mode];
  const last = runs.at(-1);
  writeFileSync(join(OUT, `${mode}.png`), last.shot);
  const tiles = last.apiLog.filter((entry) =>
    entry.path.startsWith('/v1/tiles/planet/'),
  );
  const withAuth = last.apiLog.filter(
    (entry) =>
      entry.method === 'GET' && entry.authorization === `Bearer ${KEY}`,
  );
  summary[mode] = {
    firstIdleMs: runs.map((run) => Math.round(run.firstIdle)),
    panMs: runs.map((run) => Math.round(run.pan)),
    median: {
      firstIdle: Math.round(median(runs.map((r) => r.firstIdle))),
      pan: Math.round(median(runs.map((r) => r.pan))),
    },
    tileRequests: tiles.filter((entry) => entry.method === 'GET').length,
    requestsWithTokenHeader: withAuth.length,
    // A header the browser did not see allowed makes it ask first (CORS preflight).
    preflights: last.apiLog.filter((entry) => entry.method === 'OPTIONS')
      .length,
    colours: last.colours,
  };
  for (const run of runs) {
    if (run.keyInUrl.length > 0)
      failures.push(
        `${mode}: key in a URL: ${run.keyInUrl[0].replace(KEY, '[key]')}`,
      );
    if (run.consoleErrors.length > 0 || run.errors.length > 0)
      failures.push(
        `${mode}: errors: ${[...run.consoleErrors, ...run.errors].slice(0, 2).join(' | ')}`,
      );
    if (run.colours < 200)
      failures.push(`${mode}: the canvas looks blank (${run.colours} colours)`);
  }
}

const counted = await once(browser, pages, api, 'counted');
const kinds = {};
for (const call of counted.calls) kinds[call] = (kinds[call] ?? 0) + 1;
summary.loaderWasCalledFor = kinds;
summary.loaderMicrosecondsPerTile = [];
for (let i = 0; i < 3; i += 1)
  summary.loaderMicrosecondsPerTile.push(
    Math.round((await once(browser, pages, api, 'micro')).microsecondsPerTile),
  );
summary.patchOutcome = (await once(browser, pages, api, 'patch')).patch;
if (counted.keyInUrl.length > 0) failures.push('counted: key in a URL');

await browser.close();
pages.close();
api.close();
say(JSON.stringify(summary, null, 2));
say(`screenshots in ${OUT}`);
if (failures.length > 0) {
  for (const failure of failures) process.stderr.write(`FAILED: ${failure}\n`);
  process.exit(1);
}
say(
  'OK: no key in any URL, zero console errors, the canvas drew in every mode',
);
