// The render harness: one style, one view, one PNG; two PNGs, one difference.
//
// A style that compiles can still draw something other than the style it
// replaces, so the bar for replacing a site's own style with this package is a
// picture: the same tiles, the same view, the old style and the new one, and a
// count of the pixels that differ.
//
// Both styles are drawn over the SAME vector tiles, through a local server, so
// the only thing that differs between two renders is the style. The tiles are
// the public Protomaps build named in `TILE_SOURCE` (the schema our tiles use),
// read with HTTP range requests through a caching proxy: the first run fetches
// each range once, every later run reads it from disk, so a rerun is byte
// identical and offline. Fonts and sprites come from the API for both sides.
//
// Nothing here reads a key: the hosted tiles need one and are covered by the
// real-browser proof, not by this harness.
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { chromium } from '@playwright/test';
import pixelmatch from 'pixelmatch';
import { PNG } from 'pngjs';

import { planetProxy } from './planet-proxy.ts';

const require = createRequire(import.meta.url);
const maplibreDir = dirname(require.resolve('maplibre-gl/package.json'));
const pmtilesFile = join(
  dirname(require.resolve('pmtiles/package.json')),
  'dist/pmtiles.js',
);

/** The public Protomaps build the tiles are read from (the schema our tiles use). */
export const TILE_SOURCE = 'https://build.protomaps.com/20261212.pmtiles';

/** The three places, as longitude and latitude. */
export const PLACES = {
  delhi: { name: 'Delhi', center: [77.209, 28.6139] },
  chennai: { name: 'Chennai', center: [80.2707, 13.0827] },
  berlin: { name: 'Berlin', center: [13.405, 52.52] },
};

/** The three zooms: a country, a city, a street. */
export const ZOOMS = [4, 10, 15];

/** The size of every render. */
export const VIEWPORT = { width: 800, height: 600 };

/** Reads the tile archive through ranges, keeping each range on disk. */
function tileProxy(cacheDir) {
  mkdirSync(cacheDir, { recursive: true });
  const keyOf = (range) =>
    join(cacheDir, createHash('sha256').update(range).digest('hex'));
  return async (request, response) => {
    const range = request.headers.range;
    if (range === undefined) {
      response.writeHead(400).end('a range is required');
      return;
    }
    const key = keyOf(range);
    let body;
    let total;
    if (existsSync(`${key}.bin`) && existsSync(`${key}.total`)) {
      body = readFileSync(`${key}.bin`);
      total = readFileSync(`${key}.total`, 'utf8');
    } else {
      const upstream = await fetch(TILE_SOURCE, { headers: { Range: range } });
      if (upstream.status !== 206 && upstream.status !== 200) {
        response.writeHead(502).end(`upstream ${upstream.status}`);
        return;
      }
      body = Buffer.from(await upstream.arrayBuffer());
      total = (upstream.headers.get('content-range') ?? '').split('/')[1] ?? '';
      writeFileSync(`${key}.bin`, body);
      writeFileSync(`${key}.total`, total);
    }
    const [from] = range.replace('bytes=', '').split('-');
    response.writeHead(206, {
      'content-type': 'application/octet-stream',
      'content-range': `bytes ${from}-${Number(from) + body.length - 1}/${total}`,
      'content-length': body.length,
      'accept-ranges': 'bytes',
    });
    response.end(body);
  };
}

const PAGE = `<!doctype html><meta charset="utf-8">
<style>html,body{margin:0}#m{width:${VIEWPORT.width}px;height:${VIEWPORT.height}px}</style>
<div id="m"></div>
<script src="/lib/pmtiles.js"></script>
<script type="module">
import * as maplibregl from '/lib/maplibre-gl.mjs';
const id = new URLSearchParams(location.search).get('id');
const job = await (await fetch('/job/' + id + '.json')).json();
const protocol = new pmtiles.Protocol();
maplibregl.addProtocol('pmtiles', protocol.tile);
const map = new maplibregl.Map({
  container: 'm', style: job.style, center: job.center, zoom: job.zoom,
  fadeDuration: 0, interactive: false, attributionControl: false,
  canvasContextAttributes: { preserveDrawingBuffer: true },
});
window.__errors = [];
map.on('error', (event) => window.__errors.push(String((event.error && event.error.message) || event)));
// Idle twice, a beat apart: the first idle can come before the last label is placed.
const idle = () => new Promise((resolve) => map.once('idle', resolve));
await idle();
await new Promise((resolve) => setTimeout(resolve, 400));
map.triggerRepaint();
await idle();
window.__ready = true;
</script>`;

/** The API's tile base: the hosted planet set is read under it. */
export const PLANET_UPSTREAM = 'https://api.geolith.app/v1/tiles';

/**
 * Starts the server and a browser; returns the means to render and to stop.
 *
 * With `planet: { key }` the tiles are geolith's own planet set, read through a
 * server-side proxy that sends the key in the Authorization header (never in a
 * URL; see planet-proxy.ts). Without it they are Protomaps' public build.
 */
export async function startHarness({ cacheDir, planet }) {
  const jobs = new Map();
  const proxy = tileProxy(cacheDir);
  let planetHandler;
  const server = createServer((request, response) => {
    const url = new URL(request.url ?? '/', 'http://x');
    if (url.pathname === '/page') {
      response.setHeader('content-type', 'text/html; charset=utf-8');
      response.end(PAGE);
    } else if (url.pathname.startsWith('/job/')) {
      response.setHeader('content-type', 'application/json');
      response.end(JSON.stringify(jobs.get(url.pathname.slice(5, -5))));
    } else if (url.pathname === '/lib/pmtiles.js') {
      response.setHeader('content-type', 'text/javascript');
      response.end(readFileSync(pmtilesFile));
    } else if (url.pathname.startsWith('/lib/')) {
      const name = url.pathname.slice('/lib/'.length);
      if (!/^[\w.-]+\.mjs$/.test(name)) return response.writeHead(404).end();
      response.setHeader('content-type', 'text/javascript');
      response.end(readFileSync(join(maplibreDir, 'dist', name)));
    } else if (url.pathname.startsWith('/planet/') && planetHandler) {
      planetHandler(request, response).catch(() =>
        response.writeHead(500).end(),
      );
    } else if (url.pathname === '/pm/tiles.pmtiles') {
      proxy(request, response).catch((error) => {
        response.writeHead(500).end(String(error));
      });
    } else {
      response.writeHead(404).end();
    }
  }).listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  if (planet)
    planetHandler = planetProxy({
      key: planet.key,
      cookie: planet.cookie,
      origin,
      upstream: planet.upstream ?? PLANET_UPSTREAM,
      cacheDir: join(cacheDir, 'planet'),
    });
  const browser = await chromium.launch();
  let counter = 0;

  /** One PNG of `style` at `view`, over the cached tiles. */
  async function render(style, view) {
    const id = String(counter++);
    // The tile source is the same for both sides; only the style's layers differ.
    const sources = { ...style.sources };
    for (const [name, source] of Object.entries(sources))
      if (source.type === 'vector')
        sources[name] = planet
          ? {
              type: 'vector',
              tiles: [`${origin}/planet/{z}/{x}/{y}.mvt`],
              minzoom: 0,
              maxzoom: 15,
            }
          : { type: 'vector', url: `pmtiles://${origin}/pm/tiles.pmtiles` };
    jobs.set(id, {
      style: { ...style, sources },
      center: view.center,
      zoom: view.zoom,
    });
    const page = await browser.newPage({ viewport: VIEWPORT });
    try {
      await page.goto(`${origin}/page?id=${id}`);
      await page.waitForFunction(() => window.__ready === true, null, {
        timeout: 120_000,
      });
      const errors = await page.evaluate(() => window.__errors);
      const png = await page.screenshot({ clip: { x: 0, y: 0, ...VIEWPORT } });
      return { png, errors };
    } finally {
      await page.close();
    }
  }

  return {
    render,
    stop: async () => {
      await browser.close();
      server.close();
    },
  };
}

/** The pixels that differ between two PNGs: a count, a share, and a picture. */
export function compare(pngA, pngB) {
  const a = PNG.sync.read(pngA);
  const b = PNG.sync.read(pngB);
  const diff = new PNG({ width: a.width, height: a.height });
  const pixels = pixelmatch(a.data, b.data, diff.data, a.width, a.height, {
    threshold: 0,
    includeAA: true,
  });
  return {
    pixels,
    total: a.width * a.height,
    share: pixels / (a.width * a.height),
    picture: PNG.sync.write(diff),
  };
}
