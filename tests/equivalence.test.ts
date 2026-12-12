import { readFileSync } from 'node:fs';
import type { LayerSpecification } from 'maplibre-gl';
import { describe, expect, it } from 'vite-plus/test';

import { buildLayers } from '../src/style';
import type { BuildOptions, StyleRecord } from '../src/index';

// The bar this package was created to meet: a style it builds is the style the
// sites shipped before it. The files in `tests/fixtures/golden` are those
// styles' own layers, written by the sites' code on 13 December 2026, before
// the package replaced it. They are independent expected values: nothing in
// this repo produced them, so a change here that alters a layer shows up as a
// diff, not as agreement with itself.
//
// The viewer draws its light boundaries in its own brand colours, after the
// style is built, so its light theme asks for no country line here.
const SITES: readonly {
  readonly name: string;
  readonly record: (base: 'light' | 'dark') => StyleRecord;
  readonly options: (base: 'light' | 'dark') => Omit<BuildOptions, 'source'>;
}[] = [
  {
    name: 'console',
    record: (base) => ({ schemaVersion: 1, base }),
    options: () => ({ oceans: 'english', lakes: 'regional' }),
  },
  {
    name: 'viewer',
    record: (base) => ({
      schemaVersion: 1,
      base,
      theme:
        base === 'dark' ? { countryLine: { color: '#a0a9bd' } } : { countryLine: null },
    }),
    options: () => ({ oceans: 'tile', lakes: 'tile' }),
  },
  {
    name: 'marketing-en',
    record: (base) => ({ schemaVersion: 1, base, labels: 'english' }),
    options: () => ({ oceans: 'tile', lakes: 'tile' }),
  },
  {
    name: 'marketing-ta',
    record: (base) => ({ schemaVersion: 1, base, lang: 'ta' }),
    options: () => ({ oceans: 'tile', lakes: 'tile' }),
  },
];

interface Golden {
  readonly base: 'light' | 'dark';
  readonly lang: string;
  readonly glyphs: string;
  readonly sprite: string;
  readonly layers: LayerSpecification[];
}

const golden = (name: string): Golden =>
  JSON.parse(
    readFileSync(
      new URL(`./fixtures/golden/${name}.json`, import.meta.url),
      'utf8',
    ),
  ) as Golden;

describe('a built style is the style the sites shipped', () => {
  for (const site of SITES)
    for (const base of ['light', 'dark'] as const)
      it(`${site.name}, ${base}`, () => {
        const expected = golden(`${site.name}-${base}`);
        expect(expected.base).toBe(base);
        expect(
          buildLayers(site.record(base), site.options(base)),
        ).toEqual(expected.layers);
      });
});

describe('the goldens describe what they claim', () => {
  it('carry the layers of a full ground', () => {
    const expected = golden('console-light');
    expect(expected.layers.length).toBeGreaterThan(60);
    expect(expected.glyphs).toBe(
      'https://geolith.app/basemap/fonts/{fontstack}/{range}.pbf',
    );
  });

  it('differ between the sites, which is why each one is kept', () => {
    const consoleLayers = golden('console-light').layers.length;
    const viewerLayers = golden('viewer-light').layers.length;
    const englishLayers = golden('marketing-en-light').layers.length;
    expect(viewerLayers).not.toBe(consoleLayers);
    expect(englishLayers).not.toBe(consoleLayers);
  });
});
