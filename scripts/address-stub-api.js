// The stub of the hosted API for the geolith:// proof (PROTOTYPE), shared by
// scripts/address-proof.js and the wrapper proofs. It answers like the hosted API
// where it matters here and logs every request with its Authorization header.
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { PMTiles } from 'pmtiles';

import { TILE_SOURCE } from '../tests/render/harness.js';
import { BASES, buildStyle, houseRecord } from '../dist/index.js';

const root = new URL('..', import.meta.url).pathname;
const CACHE = join(root, '.cache/address-tiles');
mkdirSync(CACHE, { recursive: true });

export const KEY = 'gc_pk_prototype0000000000';

/** The Protomaps archive, its ranges kept on disk. */
const archive = new PMTiles({
  getKey: () => TILE_SOURCE,
  async getBytes(offset, length) {
    const range = `bytes=${offset}-${offset + length - 1}`;
    const file = join(CACHE, createHash('sha256').update(range).digest('hex'));
    if (existsSync(file))
      return { data: new Uint8Array(readFileSync(file)).buffer };
    const answer = await fetch(TILE_SOURCE, { headers: { Range: range } });
    const data = await answer.arrayBuffer();
    writeFileSync(file, Buffer.from(data));
    return { data };
  },
});

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'Authorization, Content-Type',
  'access-control-allow-methods': 'GET, OPTIONS',
  'cache-control': 'no-store',
};

/** The stub API: counts what it was asked, and what it was asked with. */
export function startApi(latency = 0) {
  const log = [];
  let origin = '';
  const server = createServer(async (request, response) => {
    const url = new URL(request.url ?? '/', 'http://x');
    const entry = {
      path: url.pathname + url.search,
      authorization: request.headers.authorization ?? null,
      method: request.method,
    };
    log.push(entry);
    if (latency > 0 && request.method === 'GET')
      await new Promise((resolve) => setTimeout(resolve, latency));
    if (request.method === 'OPTIONS')
      return response.writeHead(204, CORS).end();
    const json = (body) =>
      response
        .writeHead(200, { ...CORS, 'content-type': 'application/json' })
        .end(JSON.stringify(body));
    const house = /^\/v1\/styles\/house\/([a-z]+)\.json$/.exec(url.pathname);
    if (house !== null && BASES.includes(house[1]))
      return json(
        buildStyle(houseRecord(house[1]), {
          source: { tilejson: `${origin}/v1/tiles/planet.json` },
        }),
      );
    const authed = request.headers.authorization === `Bearer ${KEY}`;
    if (url.pathname.startsWith('/v1/tiles/') && !authed)
      return response
        .writeHead(401, CORS)
        .end('{"error":{"code":"missing_api_key"}}');
    if (url.pathname === '/v1/tiles/planet.json')
      return json({
        tilejson: '3.0.0',
        tiles: [`${origin}/v1/tiles/planet/{z}/{x}/{y}.mvt`],
        minzoom: 0,
        maxzoom: 15,
        attribution: '© OpenStreetMap contributors, Overture Maps Foundation',
      });
    const tile = /^\/v1\/tiles\/planet\/(\d+)\/(\d+)\/(\d+)\.mvt$/.exec(
      url.pathname,
    );
    if (tile !== null) {
      const found = await archive.getZxy(
        Number(tile[1]),
        Number(tile[2]),
        Number(tile[3]),
      );
      if (found === undefined) return response.writeHead(204, CORS).end();
      const data = Buffer.from(found.data);
      const gzip = data[0] === 0x1f && data[1] === 0x8b;
      return response
        .writeHead(200, {
          ...CORS,
          'content-type': 'application/x-protobuf',
          ...(gzip ? { 'content-encoding': 'gzip' } : {}),
        })
        .end(data);
    }
    return response.writeHead(404, CORS).end();
  }).listen(0, '127.0.0.1');
  return new Promise((resolve) =>
    server.once('listening', () => {
      origin = `http://127.0.0.1:${server.address().port}`;
      resolve({ origin, log, close: () => server.close() });
    }),
  );
}
