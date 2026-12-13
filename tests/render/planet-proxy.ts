import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { createHash } from 'node:crypto';
import { join } from 'node:path';

// A tile proxy for the render comparison over geolith's own planet tiles.
//
// The hosted tiles need a key, and the house rule is that a key never sits in a
// URL, a publishable one included: the gateway accepts `?api_key=`, which makes
// any URL that carries a key a reusable credential. So the key lives here, in
// the proxy, which is a server-side process: it sends the key to the API in the
// `Authorization` header, together with the `Origin` the key is locked to, and
// the page, its tile URLs, the logs and the screenshots never hold it.
//
// Every tile is kept on disk by its z/x/y, so a rerun is offline.

/** The tile route the page asks, and the upstream path it maps to. */
const TILE = /^\/planet\/(\d{1,2})\/(\d{1,7})\/(\d{1,7})\.mvt$/;

export interface PlanetProxyOptions {
  /** The key, read from the environment by the caller; never from argv. */
  readonly key: string;
  /**
   * A session cookie instead of a key, for a tile base that answers a signed-in
   * session (a local console in front of the gateway). It is sent in the `Cookie`
   * header, and is as secret as a key: never in a URL, a log or a screenshot.
   */
  readonly cookie?: string;
  /** The origin the key allows: the origin this harness serves its pages from. */
  readonly origin: string;
  /** The tile base: `https://api.geolith.app/v1/tiles` for the hosted API. */
  readonly upstream: string;
  readonly cacheDir: string;
}

/** Whether a string looks like a geolith key: the proxy refuses to start on anything else. */
export function looksLikeKey(value: string | undefined): value is string {
  return value !== undefined && /^gc_(pk|sk)_[A-Za-z0-9_-]{8,}$/.test(value);
}

/** Replaces every occurrence of the key in a message: an error never prints it. */
function redact(text: string, key: string): string {
  return key === '' ? text : text.split(key).join('[key]');
}

export function planetProxy(options: PlanetProxyOptions) {
  mkdirSync(options.cacheDir, { recursive: true });
  const fileOf = (z: string, x: string, y: string) =>
    join(
      options.cacheDir,
      createHash('sha256').update(`${z}/${x}/${y}`).digest('hex'),
    );
  return async (
    request: IncomingMessage,
    response: ServerResponse,
  ): Promise<void> => {
    const match = TILE.exec(new URL(request.url ?? '/', 'http://x').pathname);
    if (match === null) {
      response.writeHead(404).end();
      return;
    }
    const [, z = '', x = '', y = ''] = match;
    const file = fileOf(z, x, y);
    let body: Buffer;
    if (existsSync(`${file}.mvt`)) {
      body = readFileSync(`${file}.mvt`);
    } else {
      try {
        const upstream = await fetch(
          `${options.upstream}/planet/${z}/${x}/${y}.mvt`,
          {
            headers:
              options.cookie === undefined
                ? {
                    Authorization: `Bearer ${options.key}`,
                    Origin: options.origin,
                  }
                : { Cookie: options.cookie },
          },
        );
        if (upstream.status === 204 || upstream.status === 404) {
          // No tile there (open ocean): an empty answer, as the API gives.
          response.writeHead(204).end();
          return;
        }
        if (upstream.status !== 200) {
          response.writeHead(502).end(`upstream ${upstream.status}`);
          return;
        }
        body = Buffer.from(await upstream.arrayBuffer());
        writeFileSync(`${file}.mvt`, body);
      } catch (error) {
        const text = error instanceof Error ? error.message : String(error);
        response
          .writeHead(502)
          .end(
            redact(redact(text, options.key), options.cookie ?? options.key),
          );
        return;
      }
    }
    response.writeHead(200, {
      'content-type': 'application/x-protobuf',
      'content-length': body.length,
      // The tile is a gzip stream when the API sent one: say so.
      ...(body[0] === 0x1f && body[1] === 0x8b
        ? { 'content-encoding': 'gzip' }
        : {}),
    });
    response.end(body);
  };
}
