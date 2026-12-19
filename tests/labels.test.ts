import { describe, expect, it } from 'vite-plus/test';

import { INDIA_BOX, buildLayers, buildStyle, tileSource } from '../src/index';
import type { BuildOptions, StyleRecord } from '../src/index';

// The rules a style draws its names with: the five ocean names the tiles carry
// in Slovak, India's boundary filter, and the credential a source asks with.
// Split from style.test.ts because the type-aware linter's arena overflows on
// one very large test file (README, "Gates").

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
      transformRequest?.(
        'https://api.example.test/v1/tiles/planet/0/0/0.mvt',
        'Tile',
      ),
    ).toEqual({
      url: 'https://api.example.test/v1/tiles/planet/0/0/0.mvt',
      headers: { Authorization: 'Bearer gc_sk_secret' },
    });
    expect(
      transformRequest?.('https://geolith.app/basemap/fonts/x/0.pbf', 'Glyphs'),
    ).toBe(undefined);
  });
});
