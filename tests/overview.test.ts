// Copyright (c) 2026 geolith
// SPDX-License-Identifier: FSL-1.1-ALv2

import {
  createExpression,
  featureFilter,
  latest,
} from '@maplibre/maplibre-gl-style-spec';
import type { LayerSpecification } from 'maplibre-gl';
import { describe, expect, it } from 'vite-plus/test';

import { BASES, buildLayers, houseRecord } from '../src/index';
import { MINOR_SHIELDS_LAYER, STRAIT_LAYER } from '../src/overview';

// What a z9 view of Brisbane (-27.3, 153.0) showed on 25 December 2026, read
// from the live tiles, and what each repair has to do about it:
//
//  1. Lowood and Fernvale are both towns with min_zoom 8. The key MapLibre sorts
//     by was the min_zoom alone, so the tile order decided and Lowood was lost.
//  2. Moreton Bay holds 11 `kind = strait` lines (Frasers Gutter, Days Gutter,
//     Rous Channel, Dialba Passage ...), none with a min_zoom, all drawn at 9.
//  3. 662 main-road features carry a number at z9; 141 secondary and 44 tertiary
//     roads of the suburbs among them (kind major_road, kind_detail secondary).
//  4. On the white ground a motorway is #ebebeb on #ffffff: 1.2:1.

const layersOf = (base: BaseName): LayerSpecification[] =>
  buildLayers(houseRecord(base));
type BaseName = (typeof BASES)[number];

const drawnBy = (
  layers: readonly LayerSpecification[],
  properties: Record<string, unknown>,
  zoom: number,
): string[] =>
  layers
    .filter((layer) => 'filter' in layer)
    .filter((layer) => {
      const minzoom = layer.minzoom ?? 0;
      if (zoom < minzoom) return false;
      const test = featureFilter(
        (layer as { filter: unknown }).filter as never,
        `layers[${layer.id}].filter` as never,
      );
      return test.filter({ zoom }, { type: 2, properties, id: 1 } as never);
    })
    .map((layer) => layer.id);

const SHIELD_LAYERS = ['roads_shields', MINOR_SHIELDS_LAYER];
const only = (ids: string[], among: string[]) =>
  ids.filter((id) => among.includes(id));

describe('the main roads are numbered first, the smaller ones later', () => {
  const ROADS: readonly [string, Record<string, unknown>, string, number][] = [
    [
      'a motorway',
      { kind: 'highway', kind_detail: 'motorway' },
      'roads_shields',
      9,
    ],
    [
      'a trunk road',
      { kind: 'major_road', kind_detail: 'trunk' },
      'roads_shields',
      9,
    ],
    [
      'a primary road',
      { kind: 'major_road', kind_detail: 'primary' },
      'roads_shields',
      9,
    ],
    [
      'a secondary road',
      { kind: 'major_road', kind_detail: 'secondary' },
      MINOR_SHIELDS_LAYER,
      11,
    ],
    [
      'a tertiary road',
      { kind: 'major_road', kind_detail: 'tertiary' },
      MINOR_SHIELDS_LAYER,
      11,
    ],
  ];
  for (const base of BASES)
    for (const [name, kind, layer, from] of ROADS)
      it(`${base}: ${name} has its number in ${layer}, from zoom ${from}`, () => {
        const layers = layersOf(base);
        const props = { ...kind, shield_text: '10' };
        expect(only(drawnBy(layers, props, 12), SHIELD_LAYERS)).toEqual([
          layer,
        ]);
        expect(only(drawnBy(layers, props, 9), SHIELD_LAYERS)).toEqual(
          from === 9 ? [layer] : [],
        );
        expect(only(drawnBy(layers, props, 10.5), SHIELD_LAYERS)).toEqual(
          from === 9 ? [layer] : [],
        );
      });
});

describe('a strait, a gutter or a passage is named from zoom 11', () => {
  for (const base of BASES) {
    it(`${base}: a strait is drawn by ${STRAIT_LAYER} only, and not at zoom 9 or 10`, () => {
      const layers = layersOf(base);
      const strait = { kind: 'strait', name: 'Frasers Gutter' };
      expect(
        drawnBy(layers, strait, 9).filter((id) => id.startsWith('water_label')),
      ).toEqual([]);
      expect(
        drawnBy(layers, strait, 10).filter((id) =>
          id.startsWith('water_label'),
        ),
      ).toEqual([]);
      expect(
        drawnBy(layers, strait, 11).filter((id) =>
          id.startsWith('water_label'),
        ),
      ).toEqual([STRAIT_LAYER]);
    });
    for (const kind of ['bay', 'sea', 'ocean', 'fjord'])
      it(`${base}: a ${kind} keeps water_label_ocean at zoom 9`, () => {
        const layers = layersOf(base);
        expect(
          drawnBy(layers, { kind, name: 'Moreton' }, 9).filter((id) =>
            id.startsWith('water_label'),
          ),
        ).toEqual(['water_label_ocean']);
      });
  }
  it('lays the strait layer right after the ocean layer', () => {
    const ids = layersOf('light').map((layer) => layer.id);
    expect(ids.indexOf(STRAIT_LAYER)).toBe(
      ids.indexOf('water_label_ocean') + 1,
    );
  });
});

describe('of two towns that touch, the larger is placed first', () => {
  const keyOf = (properties: Record<string, unknown>): number => {
    const layer = layersOf('light').find((one) => one.id === 'places_locality');
    if (layer === undefined) throw new Error('no places_locality layer');
    const parsed = createExpression(
      (layer.layout as Record<string, unknown>)['symbol-sort-key'] as never,
      latest.layout_symbol['symbol-sort-key'] as never,
    );
    if (parsed.result !== 'success') throw new Error('key does not compile');
    return Number(
      parsed.value.evaluate({ zoom: 9 }, {
        type: 'Point',
        properties,
        id: 1,
      } as never),
    );
  };
  // Worked by hand: key = min_zoom - min(0.9, population / 100 000 000).
  it('takes the population off the min_zoom, a hundred-millionth of it', () => {
    expect(keyOf({ min_zoom: 8, population: 0 })).toBeCloseTo(8, 6);
    expect(keyOf({ min_zoom: 8 })).toBeCloseTo(8, 6);
    expect(keyOf({ min_zoom: 8, population: 5000 })).toBeCloseTo(7.99995, 6);
    expect(keyOf({ min_zoom: 8, population: 2000 })).toBeCloseTo(7.99998, 6);
    expect(keyOf({ min_zoom: 8, population: 50000000 })).toBeCloseTo(7.5, 6);
  });
  it('never lets a population beat an earlier min_zoom', () => {
    expect(keyOf({ min_zoom: 8, population: 900000000 })).toBeCloseTo(7.1, 6);
    expect(keyOf({ min_zoom: 7, population: 0 })).toBeLessThan(
      keyOf({ min_zoom: 8, population: 900000000 }),
    );
  });
  it('puts the larger of two towns of one min_zoom first', () => {
    expect(keyOf({ min_zoom: 8, population: 5000 })).toBeLessThan(
      keyOf({ min_zoom: 8, population: 2000 }),
    );
  });
});

describe('the motorway and the main road show on the white ground', () => {
  const colour = (base: BaseName, id: string): string => {
    const layer = layersOf(base).find((one) => one.id === id);
    if (layer === undefined) throw new Error(`no ${id} layer`);
    return (layer.paint as Record<string, string>)['line-color'] ?? '';
  };
  // Contrast with #ffffff worked by hand: #999999 is 2.8:1, #adadad 2.3:1; the
  // Protomaps white #ebebeb was 1.2:1. The motorway is the darker of the two.
  it('draws roads_highway in #999999 and roads_major in #adadad on white', () => {
    expect(colour('white', 'roads_highway')).toBe('#999999');
    expect(colour('white', 'roads_major')).toBe('#adadad');
  });
  it('leaves the other bases as they were', () => {
    expect(colour('light', 'roads_highway')).toBe('#A9B3C2');
    expect(colour('light', 'roads_major')).toBe('#A9B3C2');
    expect(colour('grayscale', 'roads_highway')).toBe('#ebebeb');
    expect(colour('grayscale', 'roads_major')).toBe('#ebebeb');
  });
});
