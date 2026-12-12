import { describe, expect, it } from 'vite-plus/test';

import {
  SOURCE,
  bindStyle,
  isSecretKey,
  tileHeaders,
  tileSource,
  tilejsonFor,
} from '../src/source';
import { buildStyle } from '../src/style';

const TILEJSON = 'https://api.example.test/v1/tiles/planet.json';

describe('which credential a URL may carry', () => {
  it('names a publishable key in the TileJSON URL', () => {
    expect(tilejsonFor({ tilejson: TILEJSON, key: 'gc_pk_abc' })).toBe(
      `${TILEJSON}?api_key=gc_pk_abc`,
    );
  });

  it('keeps a query the caller already had', () => {
    expect(
      tilejsonFor({ tilejson: `${TILEJSON}?style=light`, key: 'gc_pk_abc' }),
    ).toBe(`${TILEJSON}?style=light&api_key=gc_pk_abc`);
  });

  it('never puts a secret key in a URL', () => {
    const url = tilejsonFor({ tilejson: TILEJSON, key: 'gc_sk_abc' });
    expect(url).toBe(TILEJSON);
    expect(url).not.toContain('gc_sk_');
  });

  it('adds nothing for an anonymous request', () => {
    expect(tilejsonFor({ tilejson: TILEJSON })).toBe(TILEJSON);
    expect(tilejsonFor({ tilejson: TILEJSON, key: '' })).toBe(TILEJSON);
  });

  it('knows the two key kinds apart', () => {
    expect(isSecretKey('gc_sk_abc')).toBe(true);
    expect(isSecretKey('gc_pk_abc')).toBe(false);
    expect(isSecretKey(undefined)).toBe(false);
    expect(tileHeaders('gc_sk_abc')).toEqual({
      Authorization: 'Bearer gc_sk_abc',
    });
    expect(tileHeaders('gc_pk_abc')).toEqual({});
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

  it('carries a publishable key on every template, a secret on none', () => {
    const published = tileSource({
      tiles: ['https://example.test/t/{z}/{x}/{y}.mvt'],
      key: 'gc_pk_abc',
    });
    expect(JSON.stringify(published.source)).toContain(
      'api_key=gc_pk_abc',
    );
    const secret = tileSource({
      tiles: ['https://example.test/t/{z}/{x}/{y}.mvt'],
      key: 'gc_sk_abc',
    });
    expect(JSON.stringify(secret.source)).not.toContain('gc_sk_');
    expect(secret.transformRequest).toBeDefined();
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

  it('replaces the source and keeps the rest', () => {
    const { style: bound } = bindStyle(style, {
      tilejson: TILEJSON,
      key: 'gc_pk_abc',
    });
    expect((bound.sources[SOURCE] as { url: string }).url).toBe(
      `${TILEJSON}?api_key=gc_pk_abc`,
    );
    expect(bound.layers).toBe(style.layers);
    expect(bound.glyphs).toBe(style.glyphs);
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
