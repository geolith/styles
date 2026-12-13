import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import type { IncomingHttpHeaders } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vite-plus/test';

import { looksLikeKey, planetProxy } from './render/planet-proxy';

// The render comparison over our own planet tiles needs a key. The house rule is
// that a key never sits in a URL, a publishable one included, because the gateway
// accepts `?api_key=` and a URL that carries a key is a reusable credential. This
// runs the proxy against a stub API and checks what the API actually receives.
const KEY = 'gc_pk_abcdefgh12345678';
const ORIGIN = 'http://127.0.0.1:4999';

const received: { url: string; headers: IncomingHttpHeaders }[] = [];
const stub = createServer((request, response) => {
  received.push({ url: request.url ?? '', headers: request.headers });
  response.writeHead(200, { 'content-type': 'application/x-protobuf' });
  response.end(Buffer.from([1, 2, 3, 4]));
});
await new Promise<void>((resolve) => stub.listen(0, '127.0.0.1', resolve));
const upstreamPort = (stub.address() as { port: number }).port;
const cacheDir = mkdtempSync(join(tmpdir(), 'planet-proxy-'));

afterAll(() => {
  stub.close();
  rmSync(cacheDir, { recursive: true, force: true });
});

/** Runs the proxy handler on one request and returns what it answered. */
async function ask(
  path: string,
  cookie?: string,
): Promise<{ status: number; body: number[] }> {
  const handler = planetProxy({
    key: KEY,
    cookie,
    origin: ORIGIN,
    upstream: `http://127.0.0.1:${upstreamPort}/v1/tiles`,
    cacheDir,
  });
  const proxy = createServer((request, response) => {
    void handler(request, response);
  });
  await new Promise<void>((resolve) => proxy.listen(0, '127.0.0.1', resolve));
  const port = (proxy.address() as { port: number }).port;
  const answer = await fetch(`http://127.0.0.1:${port}${path}`);
  const body = [...new Uint8Array(await answer.arrayBuffer())];
  proxy.close();
  return { status: answer.status, body };
}

describe('the planet tile proxy', () => {
  it('sends the key in the Authorization header and the origin it is locked to, never in a URL', async () => {
    const first = await ask('/planet/10/723/433.mvt');
    expect(first).toEqual({ status: 200, body: [1, 2, 3, 4] });
    expect(received).toHaveLength(1);
    expect(received[0]?.url).toBe('/v1/tiles/planet/10/723/433.mvt');
    expect(received[0]?.headers.authorization).toBe(`Bearer ${KEY}`);
    expect(received[0]?.headers.origin).toBe(ORIGIN);
    // No key in anything that is a URL.
    expect(JSON.stringify(received.map((item) => item.url))).not.toContain(
      'gc_pk_',
    );
    expect(JSON.stringify(received.map((item) => item.url))).not.toContain(
      'api_key',
    );
    // A second ask for the same tile is answered from disk: the API is not asked again.
    expect(await ask('/planet/10/723/433.mvt')).toEqual(first);
    expect(received).toHaveLength(1);
  });

  it('sends a session cookie instead of the key when it is given one, and never the key with it', async () => {
    const before = received.length;
    await ask('/planet/9/361/216.mvt', 'session=abc123');
    expect(received).toHaveLength(before + 1);
    expect(received.at(-1)?.headers.cookie).toBe('session=abc123');
    expect(received.at(-1)?.headers.authorization).toBeUndefined();
  });

  it('answers a path that is not a tile with 404 and knows a key when it sees one', async () => {
    expect((await ask('/planet/10/723/433.png')).status).toBe(404);
    expect(received.length).toBeGreaterThanOrEqual(1);
    expect(looksLikeKey('gc_pk_abcdefgh12345678')).toBe(true);
    expect(looksLikeKey('gc_sk_abcdefgh12345678')).toBe(true);
    expect(looksLikeKey('not-a-key')).toBe(false);
    expect(looksLikeKey(undefined)).toBe(false);
  });
});
