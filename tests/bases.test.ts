import { validateStyleMin } from '@maplibre/maplibre-gl-style-spec';
import { describe, expect, it } from 'vite-plus/test';

import {
  BASES,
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
} from '../src/index';
import type { StyleRecord } from '../src/index';

// The six grounds a record may build on: five Protomaps flavours and this
// package's night flavour. Each one compiles, each
// one validates against the MapLibre spec, and each one carries a theme of its
// own — white, greyscale and black are not aliases of light and dark: their
// halo is the ground the label contrast is measured against.

const record = (extra: Partial<StyleRecord> = {}): StyleRecord => ({
  schemaVersion: 1,
  base: 'light',
  ...extra,
});

const style = (extra: Partial<StyleRecord> = {}) =>
  buildStyle(record(extra), {
    source: { tiles: ['https://example.test/tiles/{z}/{x}/{y}.mvt'] },
  });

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

describe('the six bases', () => {
  it('build a different ground', () => {
    const grounds = BASES.map((base) =>
      JSON.stringify(buildLayers({ schemaVersion: 1, base })),
    );
    expect(new Set(grounds).size).toBe(BASES.length);
  });

  it('are all valid MapLibre styles', () => {
    for (const base of BASES)
      expect(
        validateStyleMin(style({ base }) as never).map(
          (error) => error.message,
        ),
      ).toEqual([]);
  });

  it('draw the light sprite for the light bases and the dark one for the dark', () => {
    expect(style({ base: 'white' }).sprite).toContain('/light');
    expect(style({ base: 'grayscale' }).sprite).toContain('/light');
    expect(style({ base: 'black' }).sprite).toContain('/dark');
    expect(style({ base: 'night' }).sprite).toContain('/dark');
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
  it('carry the layers of a full ground', () => {
    for (const document of [light, dark])
      expect(document.layers.length).toBeGreaterThan(60);
  });

  it('name the hosted planet tile set and a placeholder key', () => {
    for (const document of [light, dark]) {
      const source = document.sources[SOURCE] as { url: string };
      expect(source.url).toContain(PRODUCTION_TILEJSON);
      expect(source.url).toContain(`api_key=${PLACEHOLDER_KEY}`);
    }
  });

  it('load their fonts and sprites from the API, which any origin may read', () => {
    // geolith.app/basemap sends no Access-Control-Allow-Origin, so a page on
    // another origin drew no label from it. The API routes do.
    for (const document of [light, dark])
      expect(document.glyphs).toBe(
        'https://api.geolith.app/v1/fonts/2/{fontstack}/{range}.pbf',
      );
    expect(light.sprite).toBe('https://api.geolith.app/v1/sprites/light');
    expect(dark.sprite).toBe('https://api.geolith.app/v1/sprites/dark');
  });

  it('keep a site-served sprite when the caller names the origin', () => {
    const style = buildStyle(
      { schemaVersion: 1, base: 'light' },
      {
        source: { tilejson: 'https://api.geolith.app/v1/tiles/planet.json' },
        assets: 'https://example.org',
      },
    );
    expect(style.glyphs).toBe(
      'https://example.org/basemap/fonts/{fontstack}/{range}.pbf',
    );
    expect(style.sprite).toBe('https://example.org/basemap/sprites/v4/light');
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
        { schemaVersion: 1, base: 'light', labelNames: 'with-local' },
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
      // Read through a minimal local type: indexing a paint property off
      // MapLibre's layer union and handing it to `expect` instantiates the whole
      // recursive ExpressionSpecification type, which exhausts the type-aware
      // linter's arena (README, "Gates").
      const color = (layer as { paint?: Record<string, unknown> } | undefined)
        ?.paint?.['line-color'];
      expect(color).toBe(
        base === 'dark' ? '#a0a9bd' : LIGHT_THEME.countryLine?.color,
      );
      expect(wcag(String(color), earth)).toBeGreaterThanOrEqual(4);
    });
});
