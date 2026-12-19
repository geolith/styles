import { validateStyleMin } from '@maplibre/maplibre-gl-style-spec';
import { describe, expect, it } from 'vite-plus/test';

import { BASES, LANGUAGE_CODES, buildLayers, buildStyle } from '../src/index';
import type { BuildOptions, StyleRecord } from '../src/index';

// Every value of every option, on every base, must compile to a style the spec
// accepts. This is the test a weight once failed: `roadWeight: 'thin'` wrapped
// a zoom `interpolate` in a multiplication, and a zoom expression may only be
// the input of a top-level `interpolate` or `step`, so the style was refused
// with one error per stop — a style that does not validate is a blank map.
const VARIANTS: readonly (readonly [string, Partial<StyleRecord>])[] = [
  ['the defaults', {}],
  ['the tiles names', { labels: 'tile' }],
  ['English names', { labels: 'english' }],
  ['no points of interest', { density: { pois: 'none' } }],
  ['few points of interest', { density: { pois: 'few' } }],
  ['every point of interest', { density: { pois: 'all' } }],
  ['fewer names', { density: { labels: 'low' } }],
  ['normal names', { density: { labels: 'normal' } }],
  ['more names', { density: { labels: 'high' } }],
  ['thin roads', { roadWeight: 'thin' }],
  ['normal roads', { roadWeight: 'normal' }],
  ['bold roads', { roadWeight: 'bold' }],
  ['3d buildings', { buildings: '3d' }],
  ['flat buildings', { buildings: 'flat' }],
  [
    'every switch at once',
    {
      labels: 'english',
      density: { pois: 'few', labels: 'high' },
      roadWeight: 'bold',
      flavour: { earth: '#f2ede2', water: '#9fc4d8' },
      theme: { countryInk: '#333333', oceanInk: '#5b6b85' },
    },
  ],
];

const record = (base: StyleRecord['base'], extra: Partial<StyleRecord>) =>
  ({ schemaVersion: 1, base, ...extra }) as StyleRecord;

describe('every option value on every base', () => {
  for (const base of BASES)
    for (const [name, extra] of VARIANTS)
      it(`${base}, ${name}`, () => {
        const style = buildStyle(record(base, extra), {
          source: { tilejson: 'https://api.geolith.app/v1/tiles/planet.json' },
        });
        expect(
          validateStyleMin(style as never).map((error) => error.message),
        ).toEqual([]);
      });
});

describe('every style is a valid MapLibre style', () => {
  const cases: [string, Partial<StyleRecord>, Partial<BuildOptions>?][] = [
    ['light', { base: 'light' }],
    ['dark', { base: 'dark' }],
    ['white', { base: 'white' }],
    ['grayscale', { base: 'grayscale' }],
    ['black', { base: 'black' }],
    ['English labels', { labels: 'english' }],
    ['Tamil', { lang: 'ta' }],
    ['Odia', { lang: 'or' }],
    ['the tile oceans', {}, { oceans: 'tile' }],
    ['the tile water names', {}, { lakes: 'tile' }],
    ['no points of interest', { density: { pois: 'none' } }],
    ['few points of interest', { density: { pois: 'few' } }],
    ['fewer names', { density: { labels: 'low' } }],
    ['more names', { density: { labels: 'high' } }],
    ['thin roads', { roadWeight: 'thin' }],
    ['bold roads', { roadWeight: 'bold' }],
    ['a flavour override', { flavour: { earth: '#f0ead8', water: '#a9cde0' } }],
  ];
  for (const [name, extra, options] of cases)
    it(name, () => {
      const base = (extra.base ?? 'light') as StyleRecord['base'];
      const style = buildStyle(record(base, extra), {
        source: { tilejson: 'https://api.geolith.app/v1/tiles/planet.json' },
        ...(options ?? {}),
      });
      expect(
        validateStyleMin(style as never).map((error) => error.message),
      ).toEqual([]);
    });
});

describe('a road weight keeps the curve the style had', () => {
  const width = (layers: ReturnType<typeof buildLayers>, id: string) => {
    const layer = layers.find((one) => one.id === id);
    return layer?.type === 'line' ? layer.paint?.['line-width'] : undefined;
  };

  it('rebuilds a zoom interpolation instead of multiplying it', () => {
    const thin = buildLayers(record('light', { roadWeight: 'thin' }));
    const value = width(thin, 'roads_minor');
    if (typeof value === 'number') expect(value).toBeGreaterThan(0);
    else {
      expect(Array.isArray(value)).toBe(true);
      expect((value as unknown[])?.[0]).toBe('interpolate');
      // The input of the top-level interpolate is still the zoom, and no
      // multiplication sits above it.
      expect(JSON.stringify(value)).not.toContain('["*"');
    }
  });

  it('scales a road that has a plain width', () => {
    const normal = buildLayers(record('light', {}));
    const bold = buildLayers(record('light', { roadWeight: 'bold' }));
    const ids = normal
      .filter((layer) => layer.type === 'line' && layer.id.startsWith('roads'))
      .map((layer) => layer.id);
    const changed = ids.filter(
      (id) =>
        JSON.stringify(width(normal, id)) !== JSON.stringify(width(bold, id)),
    );
    expect(changed.length).toBeGreaterThan(0);
  });
});

describe('the names the style reads are the names the tiles carry', () => {
  for (const lang of LANGUAGE_CODES)
    it(`${lang} reads no positioned-glyph attribute`, () => {
      const text = JSON.stringify(buildLayers(record('light', { lang })));
      expect(text).not.toContain('pgf:');
    });

  it('reads Devanagari plain names for Hindi', () => {
    const layers = buildLayers(record('light', { lang: 'hi' }));
    const locality = layers.find((one) => one.id === 'places_locality');
    const layout = locality?.layout as Record<string, unknown> | undefined;
    const field = JSON.stringify(layout?.['text-field']);
    expect(field).toContain('name:hi');
  });
});
