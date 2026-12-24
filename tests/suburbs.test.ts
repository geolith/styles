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
import { SPOT_LAYER } from '../src/places';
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

  // A spot of land with nobody on it is the quietest name: weaker than a town
  // and than a suburb at zoom 12. The ink a base draws a town and a suburb in
  // is that base's own token (written here by hand from the Protomaps flavour
  // of each base; a dark ground lifts every ink toward white, so `dark` and
  // `black` hold the lifted values). The spot takes the suburb's ink, or in the
  // night look, where a town and a suburb share one ink, the paler ink of its
  // second line. Sizes at zoom 12: a town 12, a spot 9.5, a suburb 9.65 (the
  // night look 10.92, `night.ts`'s own suburb size).
  const INKS: readonly [BaseName, string, string, string][] = [
    ['light', '#5c5c5c', '#8f8f8f', '#8f8f8f'],
    ['dark', '#b8b8b8', '#a3a3a3', '#a3a3a3'],
    ['white', '#5c5c5c', '#8f8f8f', '#8f8f8f'],
    ['grayscale', '#474747', '#7a7a7a', '#7a7a7a'],
    ['black', '#bcbcbc', '#949494', '#949494'],
    ['night', '#f4f6fb', '#f4f6fb', '#d0dbf8'],
  ];
  const paintOf = (layers: readonly LayerSpecification[], id: string) =>
    (layers.find((one) => one.id === id)?.paint ?? {}) as Record<
      string,
      string
    >;
  const sizeAt = (
    layers: readonly LayerSpecification[],
    id: string,
    zoom = 12,
  ) => {
    const layer = layers.find((one) => one.id === id);
    if (layer === undefined) throw new Error(`no ${id} layer`);
    const parsed = createExpression(
      (layer.layout as Record<string, unknown>)['text-size'] as never,
      latest.layout_symbol['text-size'] as never,
    );
    if (parsed.result !== 'success') throw new Error('size does not compile');
    return Number(
      parsed.value.evaluate({ zoom }, {
        type: 'Point',
        properties: { population_rank: 3 },
        id: 1,
      } as never),
    );
  };
  for (const [base, town, suburb, spot] of INKS)
    it(`${base}: at zoom 12 a spot is weaker than a town and no louder than a suburb`, () => {
      const layers = buildLayers(houseRecord(base));
      expect(paintOf(layers, 'places_locality')['text-color']).toBe(town);
      expect(paintOf(layers, 'places_subplace')['text-color']).toBe(suburb);
      expect(paintOf(layers, SPOT_LAYER)['text-color']).toBe(spot);
      expect(spot).not.toBe(town);
      expect(sizeAt(layers, SPOT_LAYER)).toBe(9.5);
      expect(sizeAt(layers, SPOT_LAYER)).toBeLessThan(
        sizeAt(layers, 'places_subplace'),
      );
      expect(sizeAt(layers, SPOT_LAYER)).toBeLessThan(
        sizeAt(layers, 'places_locality'),
      );
    });

  // The spot's size by hand: linear from 8 at zoom 11 to 9.5 at 12, 12 at 14
  // and 16 at 18. The suburb's size is the Protomaps ramp (exponential base
  // 1.2: 8 at zoom 11, 14 at 14, 24 at 18) worked out by hand at each zoom.
  const RAMP: readonly [number, number, number][] = [
    [11, 8, 8],
    [11.5, 8.75, 8.787],
    [12, 9.5, 9.648],
    [13, 10.75, 11.626],
    [14, 12, 14],
    [16, 14, 18.098],
    [18, 16, 24],
  ];
  for (const base of ['light', 'dark', 'white', 'grayscale', 'black'] as const)
    for (const [zoom, spot, suburb] of RAMP)
      it(`${base}: at zoom ${zoom} a spot is ${spot} and a suburb ${suburb}, so the spot is never larger`, () => {
        const layers = buildLayers(houseRecord(base));
        expect(sizeAt(layers, SPOT_LAYER, zoom)).toBeCloseTo(spot, 2);
        expect(sizeAt(layers, 'places_subplace', zoom)).toBeCloseTo(suburb, 2);
        expect(sizeAt(layers, SPOT_LAYER, zoom)).toBeLessThanOrEqual(
          sizeAt(layers, 'places_subplace', zoom),
        );
      });

  it('night: a spot is never larger than a suburb at the same zooms', () => {
    const layers = buildLayers(houseRecord('night'));
    for (const [zoom] of RAMP)
      expect(sizeAt(layers, SPOT_LAYER, zoom)).toBeLessThanOrEqual(
        sizeAt(layers, 'places_subplace', zoom),
      );
  });

  // Glyph counts the hosted font API served on 25 December 2026, counted by
  // hand from its .pbf files (ranges 2304-2559, 2816-3327, 1536-1791,
  // 3584-3839, 4256-4351): Noto Sans Regular holds 224 Devanagari, 163 Tamil,
  // 187 Telugu and Kannada, 255 Arabic, 170 Thai and 248 Georgian glyphs; Noto
  // Sans Italic holds none of them. A name in those scripts drawn in a font
  // without them vanishes, so the town, suburb and spot layers use only fonts
  // measured to carry them.
  const FONTS_WITH_THE_SCRIPTS = ['Noto Sans Regular', 'Noto Sans Medium'];
  const fontsOf = (layers: readonly LayerSpecification[], id: string) => {
    const layer = layers.find((one) => one.id === id);
    if (layer === undefined) throw new Error(`no ${id} layer`);
    const font = (layer.layout as Record<string, unknown>)['text-font'];
    return [...JSON.stringify(font).matchAll(/Noto Sans [A-Za-z ]+/g)].map(
      (found) => found[0],
    );
  };
  for (const base of BASES)
    for (const labels of ['tile', 'english'] as const)
      it(`${base}, ${labels} labels: the town, suburb and spot layers use only fonts that carry Indic, Arabic, Thai and Georgian`, () => {
        const layers = buildLayers(record(base, { labels }));
        for (const id of ['places_locality', 'places_subplace', SPOT_LAYER]) {
          const fonts = fontsOf(layers, id);
          expect(fonts.length).toBeGreaterThan(0);
          for (const font of fonts)
            expect({
              id,
              font,
              ok: FONTS_WITH_THE_SCRIPTS.includes(font),
            }).toEqual({
              id,
              font,
              ok: true,
            });
        }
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
