import type {
  RequestParameters,
  RequestTransformFunction,
  StyleSpecification,
  VectorSourceSpecification,
} from 'maplibre-gl';

/**
 * How a style binds its tiles.
 *
 * A map on geolith's hosted tile set reads a TileJSON URL: MapLibre takes the
 * tile template, the zooms, the bounds and the credit line from it, so a style
 * names no tile path of its own. A map whose host proxies the tiles itself
 * names the template directly, and then no TileJSON is read at all.
 *
 * The credential is a publishable key (`gc_pk_…`, origin-locked, which is why
 * it may sit in a page) or a secret key (`gc_sk_…`). Either travels in the
 * `Authorization: Bearer` header: the TileJSON, the tiles and the tile template
 * are asked for through MapLibre's `transformRequest`, so nothing in the style
 * carries the key and the URLs stay clean (one shared cache key, no key in
 * browser history, proxy logs or referrers). A client that cannot set a header
 * (a raw `.json` style, a TileJSON URL pasted into a tool) may put a
 * publishable key in the URL with `keyInUrl`; a secret key is never in a URL.
 */
export interface TileSourceOptions {
  /** The TileJSON URL, without a key. */
  readonly tilejson?: string;
  /** A tile template the caller serves itself, `{z}`/`{x}`/`{y}` unfilled. */
  readonly tiles?: readonly string[];
  /** `gc_pk_…` or `gc_sk_…`; left out, the request is anonymous. */
  readonly key?: string;
  /**
   * Put a publishable key in the URLs as `?api_key=` instead of the header.
   * Only for a client that cannot set a header: the default header form keeps
   * the key out of URLs and lets every visitor share one cached tile. A secret
   * key is never put in a URL, whatever this says.
   */
  readonly keyInUrl?: boolean;
  /**
   * The credit line to carry on the source. Left out, the TileJSON's own
   * attribution is used; `''` is for a map that lists its credits itself.
   */
  readonly attribution?: string;
  /** The source's zooms; read from the TileJSON when it names them. */
  readonly minzoom?: number;
  readonly maxzoom?: number;
}

/** The source name every style here binds. */
export const SOURCE = 'geolith';

/** The hosted planet tile set's TileJSON. */
export const PRODUCTION_TILEJSON =
  'https://api.geolith.app/v1/tiles/planet.json';

/** The origin that serves the fonts and sprites of the house styles. */
export const PRODUCTION_ASSETS = 'https://geolith.app';

/** The API origin: the hosted tiles, and the fonts and sprites once they live there. */
export const API_ORIGIN = 'https://api.geolith.app';

/** What a ready style document carries where a key goes. */
export const PLACEHOLDER_KEY = 'YOUR_PUBLISHABLE_KEY';

/** The secret key prefix: headers only, never a URL. */
export const SECRET_PREFIX = 'gc_sk_';

/** Whether `key` may only travel in a header. */
export function isSecretKey(key: string | undefined): boolean {
  return key !== undefined && key.startsWith(SECRET_PREFIX);
}

/** Whether `key` goes in the URL: a publishable key, with the caller's opt-in. */
function keyInUrl(key: string | undefined, inUrl: boolean): boolean {
  return inUrl && key !== undefined && key !== '' && !isSecretKey(key);
}

/** `url` with a publishable key added when the caller opted into URL keys. */
function withKey(url: string, key: string | undefined, inUrl: boolean): string {
  if (!keyInUrl(key, inUrl)) return url;
  const parsed = new URL(url);
  parsed.searchParams.set('api_key', key ?? '');
  return parsed.toString();
}

/** The TileJSON URL: keyless by default, a publishable key with `keyInUrl`. */
export function tilejsonFor(options: TileSourceOptions): string {
  if (options.tilejson === undefined)
    throw new Error('the tile source names no TileJSON URL');
  return withKey(options.tilejson, options.key, options.keyInUrl === true);
}

/** The header a key travels in, publishable or secret; none for no key. */
export function tileHeaders(key: string | undefined): Record<string, string> {
  return key === undefined || key === ''
    ? {}
    : { Authorization: `Bearer ${key}` };
}

/** The origin of a URL, or '' when it has none. */
function originOf(url: string): string {
  try {
    return new URL(url).origin;
  } catch {
    return '';
  }
}

/**
 * The `transformRequest` that carries the key in the `Authorization` header,
 * for a publishable key and a secret key alike. It is `undefined` for no key,
 * and for a publishable key the caller put in the URL with `keyInUrl`.
 *
 * The header is added only to requests to the tile origin, so a caller's font,
 * sprite or glyph host on another origin never receives the key.
 */
export function transformRequest(
  options: TileSourceOptions,
): RequestTransformFunction | undefined {
  const key = options.key;
  if (key === undefined || key === '') return undefined;
  if (keyInUrl(key, options.keyInUrl === true)) return undefined;
  const first = options.tilejson ?? options.tiles?.[0];
  const origin = first === undefined ? '' : originOf(first);
  const headers = tileHeaders(key);
  return (url: string): RequestParameters | undefined => {
    if (origin === '' || originOf(url) !== origin) return undefined;
    return { url, headers };
  };
}

/** The vector source a style binds, and the request transform it needs. */
export interface BoundSource {
  readonly source: VectorSourceSpecification;
  /** Present when the key travels in a header: hand it to the map's options. */
  readonly transformRequest?: RequestTransformFunction;
}

/**
 * The vector source for one binding.
 *
 * `tilejson` and `tiles` are alternatives and one of them is required; a
 * source that names both is a mistake, not a preference.
 */
export function tileSource(options: TileSourceOptions): BoundSource {
  const hasJson = options.tilejson !== undefined;
  const hasTiles = options.tiles !== undefined && options.tiles.length > 0;
  if (hasJson === hasTiles)
    throw new Error(
      'a tile source names either a TileJSON URL or a tile template',
    );
  const source: VectorSourceSpecification = {
    type: 'vector',
    ...(hasJson
      ? { url: tilejsonFor(options) }
      : {
          tiles: (options.tiles ?? []).map((tile) =>
            withKey(tile, options.key, options.keyInUrl === true),
          ),
          minzoom: options.minzoom ?? 0,
          maxzoom: options.maxzoom ?? 15,
        }),
    ...(options.attribution === undefined
      ? {}
      : { attribution: options.attribution }),
  };
  const transform = transformRequest(options);
  return transform === undefined
    ? { source }
    : { source, transformRequest: transform };
}

/** A style and the request transform its credential needs. */
export interface BoundStyle {
  readonly style: StyleSpecification;
  /** Present when the key travels in a header: hand it to the map's options. */
  readonly transformRequest?: RequestTransformFunction;
}

/**
 * The style with its source bound to a TileJSON URL or a tile template.
 *
 * `sources[SOURCE]` keeps whatever the style already carried (a zoom, a credit
 * line) and takes the binding from here. A key given here is sent by header:
 * hand the returned `transformRequest` to the map.
 */
export function bindStyle(
  style: StyleSpecification,
  options: TileSourceOptions,
): BoundStyle {
  const existing = style.sources[SOURCE] as
    | VectorSourceSpecification
    | undefined;
  const { source, transformRequest: transform } = tileSource(options);
  const bound: VectorSourceSpecification = { ...existing, ...source };
  const styleWithSource: StyleSpecification = {
    ...style,
    sources: { ...style.sources, [SOURCE]: bound },
  };
  return transform === undefined
    ? { style: styleWithSource }
    : { style: styleWithSource, transformRequest: transform };
}
