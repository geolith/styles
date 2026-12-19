import { describe, expect, it } from 'vite-plus/test';

import {
  SOURCE,
  bindStyle,
  isSecretKey,
  tileHeaders,
  tileSource,
  tilejsonFor,
  transformRequest,
} from '../src/source';
import { buildStyle } from '../src/style';

const TILEJSON = 'https://api.example.test/v1/tiles/planet.json';
const TILE = 'https://api.example.test/v1/tiles/planet/0/0/0.mvt';
const FONT = 'https://api.example.test/v1/fonts/x/0.pbf';

describe('which credential a URL may carry', () => {
  it('keeps a publishable key out of the TileJSON URL by default', () => {
    // The key travels in the Authorization header through `transformRequest`:
    // the URL stays clean (one shared cache key, no key in logs or referrers).
    expect(tilejsonFor({ tilejson: TILEJSON, key: 'gc_pk_abc' })).toBe(
      TILEJSON,
    );
  });

  it('puts a publishable key in the URL only when the caller opts in', () => {
    expect(
      tilejsonFor({ tilejson: TILEJSON, key: 'gc_pk_abc', keyInUrl: true }),
    ).toBe(`${TILEJSON}?api_key=gc_pk_abc`);
  });

  it('keeps a query the caller already had', () => {
    expect(
      tilejsonFor({
        tilejson: `${TILEJSON}?style=light`,
        key: 'gc_pk_abc',
        keyInUrl: true,
      }),
    ).toBe(`${TILEJSON}?style=light&api_key=gc_pk_abc`);
  });

  it('never puts a secret key in a URL, even with the URL opt-in', () => {
    for (const options of [
      { tilejson: TILEJSON, key: 'gc_sk_abc' },
      { tilejson: TILEJSON, key: 'gc_sk_abc', keyInUrl: true },
    ]) {
      const url = tilejsonFor(options);
      expect(url).toBe(TILEJSON);
      expect(url).not.toContain('gc_sk_');
    }
  });

  it('adds nothing for an anonymous request', () => {
    expect(tilejsonFor({ tilejson: TILEJSON })).toBe(TILEJSON);
    expect(tilejsonFor({ tilejson: TILEJSON, key: '' })).toBe(TILEJSON);
    expect(tilejsonFor({ tilejson: TILEJSON, key: '', keyInUrl: true })).toBe(
      TILEJSON,
    );
  });

  it('knows the two key kinds apart', () => {
    expect(isSecretKey('gc_sk_abc')).toBe(true);
    expect(isSecretKey('gc_pk_abc')).toBe(false);
    expect(isSecretKey(undefined)).toBe(false);
  });

  it('sends either key in the Authorization header, and none for no key', () => {
    expect(tileHeaders('gc_sk_abc')).toEqual({
      Authorization: 'Bearer gc_sk_abc',
    });
    expect(tileHeaders('gc_pk_abc')).toEqual({
      Authorization: 'Bearer gc_pk_abc',
    });
    expect(tileHeaders(undefined)).toEqual({});
    expect(tileHeaders('')).toEqual({});
  });
});

describe('the transformRequest a key travels through', () => {
  it('adds a publishable key header to the tile origin only', () => {
    const transform = transformRequest({
      tilejson: TILEJSON,
      key: 'gc_pk_abc',
    });
    expect(transform).toBeDefined();
    expect(transform?.(TILE, 'Tile')).toEqual({
      url: TILE,
      headers: { Authorization: 'Bearer gc_pk_abc' },
    });
    expect(transform?.(TILEJSON, 'Source')).toEqual({
      url: TILEJSON,
      headers: { Authorization: 'Bearer gc_pk_abc' },
    });
    expect(transform?.(FONT, 'Glyphs')).toEqual({
      url: FONT,
      headers: { Authorization: 'Bearer gc_pk_abc' },
    });
    expect(
      transform?.('https://other.example.test/t/{z}/{x}/{y}.mvt', 'Tile'),
    ).toBe(undefined);
  });

  it('keeps a secret key in the header on the tile origin only', () => {
    const transform = transformRequest({
      tilejson: TILEJSON,
      key: 'gc_sk_abc',
    });
    expect(transform?.(TILE, 'Tile')).toEqual({
      url: TILE,
      headers: { Authorization: 'Bearer gc_sk_abc' },
    });
    expect(
      transform?.('https://other.example.test/t/{z}/{x}/{y}.mvt', 'Tile'),
    ).toBe(undefined);
  });

  it('is absent for no key, and for a publishable key the URL already carries', () => {
    expect(transformRequest({ tilejson: TILEJSON })).toBeUndefined();
    expect(transformRequest({ tilejson: TILEJSON, key: '' })).toBeUndefined();
    expect(
      transformRequest({
        tilejson: TILEJSON,
        key: 'gc_pk_abc',
        keyInUrl: true,
      }),
    ).toBeUndefined();
    // A secret key is never in a URL: the opt-in does not remove its header.
    expect(
      transformRequest({
        tilejson: TILEJSON,
        key: 'gc_sk_abc',
        keyInUrl: true,
      }),
    ).toBeDefined();
  });
});

describe('a source that names its own tiles', () => {
  it('binds the template with the zooms a planet map needs', () => {
    const { source } = tileSource({
      tiles: ['https://example.test/t/{z}/{x}/{y}.mvt'],
    });
    expect(source).toEqual({
      type: 'vector',
      tiles: ['https://example.test/t/{z}/{x}/{y}.mvt'],
      minzoom: 0,
      maxzoom: 15,
    });
  });

  it('sends a publishable key by header by default, a secret on none in the URL', () => {
    const published = tileSource({
      tiles: ['https://example.test/t/{z}/{x}/{y}.mvt'],
      key: 'gc_pk_abc',
    });
    expect(JSON.stringify(published.source)).not.toContain('gc_pk_');
    expect(published.transformRequest).toBeDefined();
    expect(
      published.transformRequest?.('https://example.test/t/0/0/0.mvt', 'Tile'),
    ).toEqual({
      url: 'https://example.test/t/0/0/0.mvt',
      headers: { Authorization: 'Bearer gc_pk_abc' },
    });
    const secret = tileSource({
      tiles: ['https://example.test/t/{z}/{x}/{y}.mvt'],
      key: 'gc_sk_abc',
    });
    expect(JSON.stringify(secret.source)).not.toContain('gc_sk_');
    expect(secret.transformRequest).toBeDefined();
  });

  it('puts a publishable key in the templates only with the URL opt-in', () => {
    const published = tileSource({
      tiles: ['https://example.test/t/{z}/{x}/{y}.mvt'],
      key: 'gc_pk_abc',
      keyInUrl: true,
    });
    expect(JSON.stringify(published.source)).toContain('api_key=gc_pk_abc');
    expect(published.transformRequest).toBeUndefined();
  });

  it('asks for one binding, not two or none', () => {
    expect(() => tileSource({})).toThrow(/TileJSON URL or a tile template/);
    expect(() =>
      tileSource({ tilejson: TILEJSON, tiles: ['https://x.test/{z}/{x}/{y}'] }),
    ).toThrow(/TileJSON URL or a tile template/);
  });
});

describe('binding a built style', () => {
  const style = buildStyle(
    { schemaVersion: 1, base: 'light' },
    { source: { tiles: ['https://example.test/t/{z}/{x}/{y}.mvt'] } },
  );

  it('replaces the source, keeps the rest, and hands a publishable key as a transform', () => {
    const { style: bound, transformRequest: transform } = bindStyle(style, {
      tilejson: TILEJSON,
      key: 'gc_pk_abc',
    });
    expect((bound.sources[SOURCE] as { url: string }).url).toBe(TILEJSON);
    expect(JSON.stringify(bound)).not.toContain('gc_pk_');
    expect(transform).toBeDefined();
    expect(transform?.(TILE, 'Tile')).toEqual({
      url: TILE,
      headers: { Authorization: 'Bearer gc_pk_abc' },
    });
    expect(bound.layers).toBe(style.layers);
    expect(bound.glyphs).toBe(style.glyphs);
  });

  it('puts a publishable key in the source URL only with the URL opt-in', () => {
    const { style: bound, transformRequest: transform } = bindStyle(style, {
      tilejson: TILEJSON,
      key: 'gc_pk_abc',
      keyInUrl: true,
    });
    expect((bound.sources[SOURCE] as { url: string }).url).toBe(
      `${TILEJSON}?api_key=gc_pk_abc`,
    );
    expect(transform).toBeUndefined();
  });

  it('carries a credit line, including an empty one', () => {
    const { style: bound } = bindStyle(style, {
      tilejson: TILEJSON,
      attribution: '',
    });
    expect(bound.sources[SOURCE]).toMatchObject({ attribution: '' });
  });

  it('hands a secret key to the map as a transform, not the document', () => {
    const { style: bound, transformRequest } = bindStyle(style, {
      tilejson: TILEJSON,
      key: 'gc_sk_abc',
    });
    expect(JSON.stringify(bound)).not.toContain('gc_sk_');
    expect(transformRequest).toBeDefined();
  });
});
