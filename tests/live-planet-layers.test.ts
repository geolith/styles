import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vite-plus/test';

import { BASES, buildStyle, houseRecord } from '../src/index';
import type { BaseName, StyleRecord } from '../src/index';

// The fixture records the source-layers the live planet tiles actually served on
// 2026-12-27 (18 tiles from z0 to z15, read from the API), not the layer names
// a style would like to exist. A default style must read only layers those
// tiles carry; a source-layer no live tile has would draw nothing on our own
// map. `tilejson_vector_layers` is kept beside it because the published
// TileJSON declared only 10 names that day (stale metadata, missing
// `addresses` and `natural`): the test checks the observed tiles, and the
// report names the gap.

interface Fixture {
  readonly checked: string;
  readonly layers: readonly string[];
  readonly tilejson_vector_layers: readonly string[];
  readonly tiles_sampled: readonly string[];
}

const fixture = JSON.parse(
  readFileSync(
    new URL('./fixtures/live-planet-layers-2026-12-27.json', import.meta.url),
    'utf8',
  ),
) as Fixture;

const LIVE = new Set(fixture.layers);
const PROBE = {
  tiles: ['https://example.test/tiles/{z}/{x}/{y}.mvt'],
} as const;

interface Seen {
  readonly 'source-layer'?: string;
}

/** Every source-layer the style reads from the tile source, sorted and unique. */
function sourceLayers(record: StyleRecord): string[] {
  const style = buildStyle(record, { source: PROBE });
  const names = new Set<string>();
  for (const layer of style.layers as readonly Seen[])
    if (typeof layer['source-layer'] === 'string')
      names.add(layer['source-layer']);
  return [...names].sort();
}

describe('every source layer a default style reads exists in the live planet layers', () => {
  it('the fixture is dated and holds the measured live layers', () => {
    expect(fixture.checked).toBe('2026-12-27');
    expect(fixture.layers).toHaveLength(12);
    expect(fixture.tiles_sampled.length).toBeGreaterThan(0);
  });

  for (const base of BASES)
    it(`${base}, the default record`, () => {
      const read = sourceLayers({ schemaVersion: 1, base: base as BaseName });
      expect(read.filter((name) => !LIVE.has(name))).toEqual([]);
    });

  for (const base of BASES)
    it(`${base}, the house record`, () => {
      const read = sourceLayers(houseRecord(base as BaseName));
      expect(read.filter((name) => !LIVE.has(name))).toEqual([]);
    });

  it('the TileJSON metadata omits live tile layers (kept as evidence, not excused)', () => {
    const declared = new Set(fixture.tilejson_vector_layers);
    expect(fixture.layers.filter((name) => !declared.has(name))).toEqual([
      'addresses',
      'natural',
    ]);
  });
});
