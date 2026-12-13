import type {
  AddProtocolAction,
  RequestParameters,
  RequestTransformFunction,
  StyleSpecification,
} from 'maplibre-gl';

import { BASES } from './bases';

// `geolith://` addresses for MapLibre GL JS (PROTOTYPE; see docs/geolith-addresses.md).
//
// MapLibre has no `accessToken` option and no built-in handling of a vendor
// scheme. What it has is the global `addProtocol(scheme, loadFn)`: the loader
// runs on the main thread for a URL that starts with the scheme, and a worker
// that meets the scheme asks the main thread for it. This module registers one
// for `geolith`, resolves an address to an https URL on the API, and sends the
// access token in the `Authorization` header: the key is in no URL, ever.
//
// It imports no MapLibre code at run time, so there is never a second copy: the
// caller hands over its own module to `geolith.use(maplibregl)`.

/** The API origin the addresses resolve to. */
export const API_ORIGIN = 'https://api.geolith.app';

/** A saved style's id: a ULID in Crockford's base 32, upper case. */
const ID = /^[0-9A-HJKMNP-TV-Z]{26}$/;
/** A saved style's published version: 1 to 9999, no leading zero. */
const VERSION = /^[1-9][0-9]{0,3}$/;
/** A tile set's name: `planet`, `india`. */
const SET = /^[a-z][a-z0-9-]{0,31}$/;
/** A house style's language: a tile language code, `ta` or `zh-Hans`. */
const LANG = /^[a-z]{2,3}(-[A-Z][a-z]{3})?$/;
const LABELS = ['tile', 'english'] as const;

export type Address =
  | {
      readonly kind: 'house';
      readonly base: string;
      readonly lang?: string;
      readonly labels?: string;
    }
  | { readonly kind: 'style'; readonly id: string; readonly version?: number }
  | { readonly kind: 'tileset'; readonly set: string }
  | {
      readonly kind: 'tile';
      readonly set: string;
      readonly z: number;
      readonly x: number;
      readonly y: number;
    };

/** An address that does not follow the grammar. */
export class AddressError extends Error {
  constructor(address: string, reason: string) {
    super(`"${address}" is not a geolith address: ${reason}`);
    this.name = 'AddressError';
  }
}

function integer(text: string, max: number): number | null {
  return /^(0|[1-9][0-9]*)$/.test(text) && Number(text) <= max
    ? Number(text)
    : null;
}

/** Reads a `geolith://` address, or throws {@link AddressError}. */
export function parseAddress(text: string): Address {
  const fail = (reason: string): never => {
    throw new AddressError(text, reason);
  };
  if (!text.startsWith('geolith://'))
    return fail('it must start with geolith://');
  const [path = '', query, ...extra] = text
    .slice('geolith://'.length)
    .split('?');
  if (extra.length > 0 || text.includes('#'))
    return fail('it has more than one ? or a #');
  const parts = path.split('/');
  const [head, ...rest] = parts;

  if (head === 'styles') {
    if (rest[0] === 'house') {
      const base = rest[1] ?? '';
      if (rest.length !== 2 || !BASES.includes(base as never))
        return fail(`a house style is styles/house/{${BASES.join('|')}}`);
      const found: { lang?: string; labels?: string } = {};
      for (const pair of query === undefined || query === ''
        ? []
        : query.split('&')) {
        const [key = '', value = '', ...more] = pair.split('=');
        if (more.length > 0) return fail('a query value cannot contain =');
        if (key === 'lang' && LANG.test(value) && found.lang === undefined)
          found.lang = value;
        else if (
          key === 'labels' &&
          (LABELS as readonly string[]).includes(value) &&
          found.labels === undefined
        )
          found.labels = value;
        else
          return fail(
            `query "${pair}" is not lang=<code> or labels=tile|english`,
          );
      }
      return { kind: 'house', base, ...found };
    }
    if (query !== undefined) return fail('a saved style takes no query');
    const saved = rest.length === 1 ? (rest[0] ?? '') : '';
    const [id = '', version, ...more] = saved.split('@');
    if (!ID.test(id) || more.length > 0)
      return fail('a saved style is styles/<26-character id>[@<version>]');
    if (version === undefined) return { kind: 'style', id };
    if (!VERSION.test(version)) return fail('a version is 1 to 9999');
    return { kind: 'style', id, version: Number(version) };
  }

  if (head === 'tiles') {
    if (query !== undefined) return fail('tiles take no query');
    const first = rest[0] ?? '';
    if (rest.length === 1 && first.endsWith('.json')) {
      const set = first.slice(0, -'.json'.length);
      return SET.test(set)
        ? { kind: 'tileset', set }
        : fail('bad tile set name');
    }
    if (rest.length === 4 && (rest[3] ?? '').endsWith('.mvt')) {
      const z = integer(rest[1] ?? '', 22);
      const x = integer(rest[2] ?? '', 2 ** 22);
      const y = integer((rest[3] ?? '').slice(0, -'.mvt'.length), 2 ** 22);
      if (SET.test(first) && z !== null && x !== null && y !== null)
        return { kind: 'tile', set: first, z, x, y };
    }
    return fail('tiles are tiles/<set>.json or tiles/<set>/<z>/<x>/<y>.mvt');
  }
  return fail('after geolith:// comes styles/ or tiles/');
}

/** The https URL on the API that an address names. */
export function resolveAddress(
  address: Address | string,
  apiBase: string = API_ORIGIN,
): string {
  const a = typeof address === 'string' ? parseAddress(address) : address;
  const api = apiBase.replace(/\/$/, '');
  switch (a.kind) {
    case 'house': {
      const query = [
        a.lang === undefined ? '' : `lang=${a.lang}`,
        a.labels === undefined ? '' : `labels=${a.labels}`,
      ].filter((part) => part !== '');
      return `${api}/v1/styles/house/${a.base}.json${query.length > 0 ? `?${query.join('&')}` : ''}`;
    }
    case 'style':
      return a.version === undefined
        ? `${api}/v1/styles/${a.id}.json`
        : `${api}/v1/styles/${a.id}@${String(a.version)}.json`;
    case 'tileset':
      return `${api}/v1/tiles/${a.set}.json`;
    case 'tile':
      return `${api}/v1/tiles/${a.set}/${String(a.z)}/${String(a.x)}/${String(a.y)}.mvt`;
  }
}

/** `https://api…/v1/tiles/planet.json` to `geolith://tiles/planet.json`, or null. */
function addressOfTileJson(url: string, api: string): string | null {
  const match = new RegExp(
    `^${escape(api)}/v1/tiles/([a-z][a-z0-9-]{0,31})\\.json(\\?.*)?$`,
  ).exec(url);
  return match === null ? null : `geolith://tiles/${match[1] ?? ''}.json`;
}

/** The same for a tile template, `…/planet/{z}/{x}/{y}.mvt?api_key=…`: the query is dropped. */
function addressOfTileTemplate(url: string, api: string): string | null {
  const match = new RegExp(
    `^${escape(api)}/v1/tiles/([a-z][a-z0-9-]{0,31})/\\{z\\}/\\{x\\}/\\{y\\}\\.mvt(\\?.*)?$`,
  ).exec(url);
  return match === null
    ? null
    : `geolith://tiles/${match[1] ?? ''}/{z}/{x}/{y}.mvt`;
}

function escape(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * A style whose API tile sources name `geolith://` addresses, so the tiles are
 * asked for through the loader and get the credential in a header. Fonts and
 * sprites stay https: they need no key. Any other source is left alone.
 */
export function rewriteSources<T extends { sources?: unknown }>(
  style: T,
  apiBase: string = API_ORIGIN,
): T {
  const api = apiBase.replace(/\/$/, '');
  const sources = style.sources as
    | Record<string, Record<string, unknown>>
    | undefined;
  if (sources === undefined) return style;
  const out: Record<string, Record<string, unknown>> = {};
  for (const [name, source] of Object.entries(sources)) {
    const next = { ...source };
    if (typeof next['url'] === 'string')
      next['url'] = addressOfTileJson(next['url'], api) ?? next['url'];
    if (Array.isArray(next['tiles']))
      next['tiles'] = next['tiles'].map((tile: unknown) =>
        typeof tile === 'string'
          ? (addressOfTileTemplate(tile, api) ?? tile)
          : tile,
      );
    out[name] = next;
  }
  return { ...style, sources: out };
}

export interface GeolithOptions {
  /** A publishable key, `gc_pk_…`. A secret key is refused in a browser. */
  accessToken?: string;
  /** The API origin; the default is the hosted API. */
  apiBase?: string;
  /** For a test: the `fetch` to use. */
  fetch?: typeof fetch;
}

function token(options: GeolithOptions): string {
  const key = options.accessToken ?? geolith.accessToken;
  if (key === undefined || key === '')
    throw new Error(
      'geolith: set geolith.accessToken (a gc_pk_ publishable key)',
    );
  if (key.startsWith('gc_sk_'))
    throw new Error(
      'geolith: a secret key (gc_sk_) must not be used in a page; use a publishable key (gc_pk_)',
    );
  return key;
}

/**
 * The `addProtocol` loader for `geolith://`: resolves the address, asks the API
 * with the token in the `Authorization` header and answers MapLibre in the shape
 * it asked for. A style and a TileJSON come back with their API tile URLs
 * turned into `geolith://` addresses, so every tile comes back through here.
 */
export function createProtocol(
  options: GeolithOptions = {},
): AddProtocolAction {
  return async (params: RequestParameters, abort: AbortController) => {
    const address = parseAddress(params.url);
    const api = options.apiBase ?? geolith.apiBase ?? API_ORIGIN;
    const url = resolveAddress(address, api);
    const response = await (options.fetch ?? fetch)(url, {
      headers: { Authorization: `Bearer ${token(options)}` },
      signal: abort.signal,
    });
    if (!response.ok) {
      const error = new Error(`geolith: ${String(response.status)} for ${url}`);
      Object.assign(error, { status: response.status });
      throw error;
    }
    const cacheControl = response.headers.get('cache-control') ?? undefined;
    const expires = response.headers.get('expires') ?? undefined;
    if (address.kind === 'tile')
      return { data: await response.arrayBuffer(), cacheControl, expires };
    const json = (await response.json()) as StyleSpecification & {
      tiles?: string[];
    };
    if (address.kind === 'tileset') {
      if (Array.isArray(json.tiles))
        json.tiles = [`geolith://tiles/${address.set}/{z}/{x}/{y}.mvt`];
      return { data: json, cacheControl, expires };
    }
    return { data: rewriteSources(json, api), cacheControl, expires };
  };
}

/**
 * Mechanism 2, no custom protocol: a `transformRequest` that adds the header to
 * the API's style, TileJSON and tile requests. MapLibre only takes it as a map
 * option, so the caller passes it to each map once.
 */
export function createTransformRequest(
  options: GeolithOptions = {},
): RequestTransformFunction {
  return (url, type) => {
    const api = options.apiBase ?? geolith.apiBase ?? API_ORIGIN;
    if (
      !url.startsWith(`${api}/v1/`) ||
      (type !== 'Style' && type !== 'Source' && type !== 'Tile')
    )
      return undefined;
    return { url, headers: { Authorization: `Bearer ${token(options)}` } };
  };
}

interface MaplibreModule {
  addProtocol: (scheme: string, load: AddProtocolAction) => void;
  Map: new (options: never) => unknown;
}

export const geolith: {
  /** Like `mapboxgl.accessToken`: set it once, before the first map. */
  accessToken: string | undefined;
  apiBase: string | undefined;
  /** Registers `geolith://` with the caller's own MapLibre module. */
  use: (
    maplibre: Pick<MaplibreModule, 'addProtocol'>,
    options?: GeolithOptions,
  ) => void;
  /** An address as the https URL it names (mechanism 2). */
  style: (address: string) => string;
  transformRequest: RequestTransformFunction;
} = {
  accessToken: undefined,
  apiBase: undefined,
  use(maplibre, options = {}) {
    if (options.accessToken !== undefined)
      geolith.accessToken = options.accessToken;
    if (options.apiBase !== undefined) geolith.apiBase = options.apiBase;
    maplibre.addProtocol('geolith', createProtocol(options));
  },
  style: (address) => resolveAddress(address, geolith.apiBase),
  transformRequest: (url, type) => createTransformRequest()(url, type),
};
