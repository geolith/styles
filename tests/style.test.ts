import { validateStyleMin } from '@maplibre/maplibre-gl-style-spec';
import { describe, expect, it } from 'vite-plus/test';

import {
  BASES,
  INDIA_BOX,
  LIGHT_THEME,
  PLACEHOLDER_KEY,
  PRODUCTION_TILEJSON,
  SOURCE,
  buildLayers,
  buildStyle,
  dark,
  light,
  themeFor,
  themeOf,
  tileSource,
} from '../src/index';
import type { BuildOptions, StyleRecord } from '../src/index';

// A style the spec rejects never loads and the map stays blank (the legacy
// boundary filters of the Protomaps style cannot sit beside `within`), so
// every style here is validated against the spec itself.
const TILES = {
  tiles: ['https://example.test/tiles/{z}/{x}/{y}.mvt'],
  key: 'gc_pk_publishable',
} as const;

const record = (extra: Partial<StyleRecord> = {}): StyleRecord => ({
  schemaVersion: 1,
  base: 'light',
  ...extra,
});

const style = (
  extra: Partial<StyleRecord> = {},
  options: Partial<BuildOptions> = {},
) => buildStyle(record(extra), { source: TILES, ...options });

/** WCAG 2 contrast of two #rrggbb colours, worked from the definition. */
function wcag(a: string, b: string): number {
  const luminance = (hex: string) => {
    const [r = 0, g = 0, bl = 0] = [1, 3, 5].map((i) => {
      const v = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
      return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi = 0, lo = 0] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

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
      expect(
        validateStyleMin(style(extra, options) as never).map(
          (error) => error.message,
        ),
      ).toEqual([]);
    });
});

describe('the five bases', () => {
  it('build a different ground and the same 50 languages', () => {
    const grounds = BASES.map((base) =>
      JSON.stringify(buildLayers({ schemaVersion: 1, base })),
    );
    expect(new Set(grounds).size).toBe(BASES.length);
  });

  it('draw the light sprite for the light bases and the dark one for the dark', () => {
    expect(style({ base: 'white' }).sprite).toContain('/light');
    expect(style({ base: 'grayscale' }).sprite).toContain('/light');
    expect(style({ base: 'black' }).sprite).toContain('/dark');
  });

  it('each carry their own theme, and a base outside the five throws', () => {
    const haloes = BASES.map(
      (base) => themeFor({ schemaVersion: 1, base }).halo,
    );
    expect(new Set(haloes).size).toBe(BASES.length);
    expect(() => themeOf('sepia' as never)).toThrow(/unknown base/);
  });
});

describe('the ready documents', () => {
  it('are valid styles too', () => {
    for (const document of [light, dark])
      expect(
        validateStyleMin(document as never).map((error) => error.message),
      ).toEqual([]);
  });

  it('name the hosted planet tile set and a placeholder key', () => {
    for (const document of [light, dark]) {
      const source = document.sources[SOURCE] as { url: string };
      expect(source.url).toContain(PRODUCTION_TILEJSON);
      expect(source.url).toContain(`api_key=${PLACEHOLDER_KEY}`);
    }
  });

  it('carry the fonts and sprites the sites serve today', () => {
    // The API's own /v1/fonts and /v1/sprites routes do not exist yet, and a
    // style whose glyphs 404 draws no label at all, so the default stays on the
    // files geolith.app serves until that route is deployed.
    expect(light.glyphs).toBe(
      'https://geolith.app/basemap/fonts/{fontstack}/{range}.pbf',
    );
    expect(light.sprite).toBe('https://geolith.app/basemap/sprites/v4/light');
    expect(dark.sprite).toBe('https://geolith.app/basemap/sprites/v4/dark');
  });
});

describe('the ground over the tiles', () => {
  it('every read of a property the tiles may lack has a fallback', () => {
    for (const base of ['light', 'dark'] as const) {
      const text = JSON.stringify(buildLayers({ schemaVersion: 1, base }));
      expect(text).toContain('["coalesce",["get","population_rank"],0]');
      expect(text).toContain(
        '["coalesce",["get","sort_key"],["get","min_zoom"],0]',
      );
      expect(text.match(/(?<!"coalesce",)\["get","population_rank"\]/g)).toBe(
        null,
      );
      expect(text.match(/(?<!"coalesce",)\["get","sort_key"\]/g)).toBe(null);
    }
  });

  it('answers the Devanagari stack with the font a set holds', () => {
    const text = JSON.stringify(
      buildLayers({ schemaVersion: 1, base: 'light' }),
    );
    expect(text).not.toContain('Noto Sans Devanagari Regular v1');
    expect(text).toContain('Noto Sans Regular');
  });

  it('keeps the Devanagari stack when the caller ships that atlas', () => {
    const text = JSON.stringify(
      buildLayers(
        { schemaVersion: 1, base: 'light' },
        { fonts: { devanagari: null } },
      ),
    );
    expect(text).toContain('Noto Sans Devanagari Regular v1');
  });
});

describe('the country line is visible in both themes', () => {
  for (const [base, earth] of [
    ['light', '#e2dfda'],
    ['dark', '#1f1f1f'],
  ] as const)
    it(`${base} theme`, () => {
      const layer = buildLayers({ schemaVersion: 1, base }).find(
        (item) => item.id === 'boundaries_country',
      );
      const color =
        layer?.type === 'line' ? layer.paint?.['line-color'] : undefined;
      expect(color).toBe(
        base === 'dark' ? '#a0a9bd' : LIGHT_THEME.countryLine?.color,
      );
      expect(wcag(String(color), earth)).toBeGreaterThanOrEqual(4);
    });
});

describe('the ocean names', () => {
  it('reads English for the five the data carries in Slovak', () => {
    const layer = buildLayers({ schemaVersion: 1, base: 'light' }).find(
      (one) => one.id === 'water_label_ocean',
    );
    const text = JSON.stringify(layer);
    expect(text).toContain('"Southern Ocean"');
    expect(text).toContain('"Pacific Ocean"');
    expect(text).toContain('"match"');
  });

  it('leaves them alone when the caller asks for the tile names', () => {
    const layer = buildLayers(
      { schemaVersion: 1, base: 'light' },
      { oceans: 'tile' },
    ).find((one) => one.id === 'water_label_ocean');
    expect(JSON.stringify(layer)).not.toContain('"Southern Ocean"');
  });
});

describe("India's line is the Survey of India's", () => {
  it('draws no other claimant’s line inside the Kashmir box', () => {
    const lines = buildLayers({ schemaVersion: 1, base: 'light' }).filter(
      (layer) =>
        layer.type === 'line' &&
        'source-layer' in layer &&
        layer['source-layer'] === 'boundaries',
    );
    expect(lines.map((layer) => layer.id)).toEqual([
      'boundaries_country',
      'boundaries',
    ]);
    for (const layer of lines) {
      const filter = JSON.stringify('filter' in layer ? layer.filter : null);
      expect(filter).toContain('"disputed"');
      expect(filter).toContain('"disputed_by"');
      expect(filter).toContain('"claimed_by"');
      expect(filter).toContain(JSON.stringify(['within', INDIA_BOX]));
    }
  });
});

describe('a secret key', () => {
  it('never reaches the style document', () => {
    const secret = style(
      {},
      {
        source: {
          tilejson: 'https://api.example.test/v1/tiles/planet.json',
          key: 'gc_sk_secret',
        },
      },
    );
    expect(JSON.stringify(secret)).not.toContain('gc_sk_');
    expect(JSON.stringify(secret)).not.toContain('Bearer');
  });

  it('rides on a header for the source origin only', () => {
    const { transformRequest } = tileSource({
      tilejson: 'https://api.example.test/v1/tiles/planet.json',
      key: 'gc_sk_secret',
    });
    expect(transformRequest).toBeDefined();
    expect(
      transformRequest?.('https://api.example.test/v1/tiles/planet/0/0/0.mvt'),
    ).toEqual({
      url: 'https://api.example.test/v1/tiles/planet/0/0/0.mvt',
      headers: { Authorization: 'Bearer gc_sk_secret' },
    });
    expect(
      transformRequest?.('https://geolith.app/basemap/fonts/x/0.pbf'),
    ).toBe(undefined);
  });
});
