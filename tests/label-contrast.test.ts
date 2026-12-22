// Copyright (c) 2026 geolith
// SPDX-License-Identifier: FSL-1.1-ALv2

import { describe, expect, it } from 'vite-plus/test';

import type { LayerSpecification } from 'maplibre-gl';

import {
  MIN_LABEL_CONTRAST,
  buildLayers,
  channels,
  contrast,
  houseRecord,
  luminance,
} from '../src/index';

// The ground a label with no halo sits on: the house dark style's background.
const GROUND = '#191B1F';

const layers = buildLayers(houseRecord('dark'));

/** Every `#rrggbb` colour inside an ink, an expression's own colours included. */
function coloursOf(node: unknown, out: string[] = []): string[] {
  if (typeof node === 'string') {
    if (channels(node) !== null) out.push(node);
  } else if (Array.isArray(node)) {
    for (const part of node) coloursOf(part, out);
  } else if (node !== null && typeof node === 'object') {
    for (const part of Object.values(node)) coloursOf(part, out);
  }
  return out;
}

const inkOf = (layer: LayerSpecification): string[] =>
  layer.type === 'symbol' && layer.paint?.['text-color'] !== undefined
    ? coloursOf(layer.paint['text-color'])
    : [];

describe('the dark labels', () => {
  // A name is read against what is behind it: its halo when it has one, the
  // ground when it has not. Every colour of every ink must reach 4.5:1.
  it('read at 4.5 to 1 on the ground beside them', () => {
    const failures: string[] = [];
    for (const layer of layers) {
      if (layer.type !== 'symbol') continue;
      if (layer.paint?.['text-color'] === undefined) continue;
      const halo = layer.paint?.['text-halo-color'];
      const ground = typeof halo === 'string' ? halo : GROUND;
      for (const colour of inkOf(layer)) {
        const ratio = contrast(colour, ground) ?? 0;
        if (ratio < MIN_LABEL_CONTRAST)
          failures.push(
            `${layer.id}: ${colour} on ${ground} is ${ratio.toFixed(2)}:1`,
          );
      }
    }
    expect(failures).toEqual([]);
  });

  // The order a reader expects: a country and a city lead a suburb and a
  // street. One lift for the whole style keeps it; a lift per name to the same
  // floor flattened it (the suburb came out brighter than the country).
  it('keep the order: country and city over suburb and street', () => {
    const ink = (id: string): number => {
      const layer = layers.find((one) => one.id === id);
      expect(layer).toBeDefined();
      const [first] = inkOf(layer as LayerSpecification);
      return luminance(first ?? '#000000') ?? 0;
    };
    expect(ink('places_country')).toBeGreaterThan(ink('places_subplace'));
    expect(ink('places_locality')).toBeGreaterThan(ink('roads_labels_minor'));
  });
});
