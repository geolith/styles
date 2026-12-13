// The built entry, loaded in a real browser with no bundler and no polyfill.
//
// `validate()` runs in the console's page, so it must not need Node: this serves
// `dist/index.js` exactly as `pnpm build` wrote it to a headless Chromium page,
// maps its two bare imports to the packages' own ES module files with an import
// map (that is what a bundler does, and nothing else), calls `validate()` on one
// valid and one invalid record, and fails on any console error or page error.
//
//   node scripts/browser-proof.js
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, normalize } from 'node:path';
import { chromium } from '@playwright/test';

const require = createRequire(import.meta.url);
const say = (line) => process.stdout.write(`${line}\n`);
const root = new URL('..', import.meta.url).pathname;

/** The directory a dependency's ES module files are served from. */
const packageDir = (name) =>
  dirname(require.resolve(`${name}/package.json`, { paths: [root] }));
const SPEC = '@maplibre/maplibre-gl-style-spec';
const PROTOMAPS = '@protomaps/basemaps';
const specDir = join(
  dirname(require.resolve(`${SPEC}/package.json`, { paths: [root] })),
  'dist',
);
const protomapsDir = join(packageDir(PROTOMAPS), 'dist/esm');

const PAGE = `<!doctype html><meta charset="utf-8">
<script type="importmap">
{ "imports": {
  "${SPEC}": "/npm/spec/index.mjs",
  "${PROTOMAPS}": "/npm/protomaps/index.js" } }
</script>
<script type="module">
import { validate } from '/dist/index.js';
const valid = { schemaVersion: 1, base: 'light', lang: 'hi', labelNames: 'single' };
const invalid = { schemaVersion: 1, base: 'light', labelNames: 'both', colour: 'red' };
window.__results = {
  hasBuffer: typeof Buffer !== 'undefined',
  hasProcess: typeof process !== 'undefined',
  valid: validate(valid),
  invalid: validate(invalid),
};
window.__ready = true;
</script>`;

const serve = (dir, path, response) => {
  const file = normalize(join(dir, path));
  if (!file.startsWith(dir)) return response.writeHead(403).end();
  try {
    response.setHeader('content-type', 'text/javascript');
    response.end(readFileSync(file));
  } catch {
    response.writeHead(404).end();
  }
};

const server = createServer((request, response) => {
  const url = new URL(request.url ?? '/', 'http://x');
  if (url.pathname === '/') {
    response.setHeader('content-type', 'text/html; charset=utf-8');
    response.end(PAGE);
  } else if (url.pathname === '/dist/index.js') {
    serve(join(root, 'dist'), 'index.js', response);
  } else if (url.pathname.startsWith('/npm/spec/')) {
    serve(specDir, url.pathname.slice('/npm/spec/'.length), response);
  } else if (url.pathname.startsWith('/npm/protomaps/')) {
    serve(protomapsDir, url.pathname.slice('/npm/protomaps/'.length), response);
  } else {
    response.writeHead(404).end();
  }
}).listen(0, '127.0.0.1');
await new Promise((resolve) => server.once('listening', resolve));

const browser = await chromium.launch();
const page = await browser.newPage();
const problems = [];
page.on('console', (message) => {
  if (message.type() === 'error' || message.type() === 'warning')
    problems.push(`console ${message.type()}: ${message.text()}`);
});
page.on('pageerror', (error) => problems.push(`page error: ${error.message}`));
page.on('requestfailed', (request) =>
  problems.push(`request failed: ${request.url()}`),
);
await page.goto(`http://127.0.0.1:${server.address().port}/`);
await page.waitForFunction(() => window.__ready === true, null, {
  timeout: 30_000,
});
const results = await page.evaluate(() => window.__results);
await browser.close();
server.close();

say(
  `browser: Buffer defined=${results.hasBuffer}, process defined=${results.hasProcess}`,
);
say(
  `valid record   -> ok=${results.valid.ok}, problems=${JSON.stringify(results.valid.problems)}`,
);
say(
  `invalid record -> ok=${results.invalid.ok}, problems=${JSON.stringify(results.invalid.problems)}`,
);
say(`console errors and warnings: ${problems.length}`);
for (const problem of problems) say(`  ${problem}`);
const good =
  !results.hasBuffer &&
  results.valid.ok === true &&
  results.invalid.ok === false &&
  results.invalid.problems.length >= 2 &&
  problems.length === 0;
if (!good) {
  process.stderr.write('FAILED: validate() did not behave in the browser\n');
  process.exit(1);
}
say('OK: validate() runs in a real browser from the built entry');
