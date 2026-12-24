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
import type { BaseName, StyleRecord } from '../src/index';

// MapLibre places the symbol layers from the top of the list down, and the
// first layer to claim a spot on the screen keeps it. Protomaps draws
// `places_locality` above `places_subplace`, so a name of kind `locality` claims
// its spot before any suburb does.
//
// The tiles give every spot of land without people a kind of `locality` too,
// with `kind_detail = locality`: an OpenStreetMap name for a field, a flat, a
// farm, a picnic ground. A z12 tile of Parramatta carries these, written down
// from a live tile on 25 December 2026:
//
//   Shorts Corner   kind=locality      kind_detail=locality
//   Parramatta      kind=locality      kind_detail=town
//   Rosehill        kind=neighbourhood kind_detail=suburb
//   Harris Park     kind=macrohood     (no kind_detail)
//
// and a z12 tile of the Vidarbha countryside carries
//
//   a village       kind=locality      kind_detail=village
//   a hamlet        kind=locality      kind_detail=hamlet
//
// The expectation, written by hand: a suburb is placed before a spot, a spot is
// still drawn (the countryside has little else), and a town, a village and a
// hamlet are placed as before, above the suburbs.

const SPOT = { kind: 'locality', kind_detail: 'locality' };
const TOWN = { kind: 'locality', kind_detail: 'town' };
const VILLAGE = { kind: 'locality', kind_detail: 'village' };
const HAMLET = { kind: 'locality', kind_detail: 'hamlet' };
const BARE_LOCALITY = { kind: 'locality' };
const SUBURB = { kind: 'neighbourhood', kind_detail: 'suburb' };
const MACROHOOD = { kind: 'macrohood' };

const record = (
  base: BaseName,
  extra: Partial<StyleRecord> = {},
): StyleRecord => ({ ...houseRecord(base), ...extra }) as StyleRecord;

/** The ids of the place layers whose filter accepts a feature, in list order. */
function drawnBy(
  layers: readonly LayerSpecification[],
  properties: Record<string, string>,
): string[] {
  return layers
    .filter(
      (layer) =>
        layer.type === 'symbol' &&
        layer['source-layer'] === 'places' &&
        layer.layout?.visibility !== 'none',
    )
    .filter((layer) => {
      const test = featureFilter(
        ('filter' in layer ? layer.filter : undefined) as never,
        `layers[${layer.id}].filter` as never,
      );
      return test.filter(
        { zoom: 12 },
        { type: 1, properties: { name: 'X', 'name:en': 'X', ...properties } },
      );
    })
    .map((layer) => layer.id);
}

/** What the style's `text-padding` of a layer is at a zoom, by MapLibre's own evaluator. */
function paddingAt(
  layers: readonly LayerSpecification[],
  id: string,
  zoom: number,
): number {
  const layer = layers.find((one) => one.id === id);
  if (layer === undefined) throw new Error(`no ${id} layer`);
  const padding = (layer.layout as Record<string, unknown>)['text-padding'];
  const parsed = createExpression(
    padding as never,
    latest.layout_symbol['text-padding'] as never,
  );
  if (parsed.result !== 'success') throw new Error('padding does not compile');
  return Number(
    parsed.value.evaluate({ zoom }, {
      type: 'Point',
      properties: {},
      id: 1,
    } as never),
  );
}

const indexOf = (layers: readonly LayerSpecification[], id: string): number =>
  layers.findIndex((layer) => layer.id === id);

describe('a spot of land with a name is placed after the suburbs', () => {
  for (const base of BASES)
    for (const labels of ['tile', 'english'] as const)
      describe(`${base}, ${labels} labels`, () => {
        const layers = buildLayers(record(base, { labels }));
        const subplace = indexOf(layers, 'places_subplace');

        it('draws a suburb in the suburb layer, which has no spot ahead of it', () => {
          for (const suburb of [SUBURB, MACROHOOD])
            expect(drawnBy(layers, suburb)).toEqual(['places_subplace']);
        });

        it('draws a spot in a layer below the suburb layer', () => {
          const [layer, ...others] = drawnBy(layers, SPOT);
          expect(others).toEqual([]);
          expect(layer).toBeDefined();
          expect(indexOf(layers, String(layer))).toBeGreaterThanOrEqual(0);
          expect(indexOf(layers, String(layer))).toBeLessThan(subplace);
        });

        it('keeps a town, a village, a hamlet and a bare locality above the suburbs', () => {
          for (const place of [TOWN, VILLAGE, HAMLET, BARE_LOCALITY])
            expect(drawnBy(layers, place)).toEqual(['places_locality']);
          expect(indexOf(layers, 'places_locality')).toBeGreaterThan(subplace);
        });
      });

  // Measured on a live tile of Parramatta at zoom 12 on 25 December 2026: the
  // tile holds 33 suburb names; with 18 px kept round each name MapLibre placed
  // 20 and dropped Rosehill, Harris Park, Granville and Merrylands; with 8 px it
  // placed all 33, and with 4 or 2 px no more suburbs than that.
  for (const base of BASES)
    it(`${base} keeps 8 px or less round a suburb name at zoom 12, and the old room below zoom 8`, () => {
      const layers = buildLayers(houseRecord(base));
      expect(paddingAt(layers, 'places_subplace', 12)).toBeLessThanOrEqual(8);
      expect(paddingAt(layers, 'places_subplace', 5)).toBe(2);
      expect(paddingAt(layers, 'places_subplace', 8)).toBe(4);
    });

  it('puts nothing but the spot layer between the ground and the suburbs', () => {
    const light = buildLayers(houseRecord('light'));
    const ids = light.map((layer) => layer.id);
    const subplace = ids.indexOf('places_subplace');
    expect(ids.slice(subplace - 1, subplace + 1)).toEqual([
      'places_locality_spot',
      'places_subplace',
    ]);
  });
});
