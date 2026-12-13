// At a world view (zoom 1–3: the globe's opening) a reader looks for
// countries: lake and reservoir names (Lake Taymyr, Vilyuy Reservoir) printed
// above them read as noise. Lakes start at zoom 4; countries keep zoom 0.
//
// Moved from the console's own style package when that package was replaced by
// this one: the behaviour the console asked for is the `lakes: 'regional'`
// option, and the console's test belongs with the code that now owns it.
import type { LayerSpecification } from 'maplibre-gl';
import { describe, expect, it } from 'vite-plus/test';

import { buildLayers } from '../src/index';
import type { BaseName } from '../src/index';

/** Whether a layer draws at `zoom` (MapLibre: minzoom inclusive, maxzoom exclusive). */
const drawsAt = (layer: LayerSpecification, zoom: number): boolean =>
  (layer.minzoom ?? 0) <= zoom && zoom < (layer.maxzoom ?? 24);

const byId = (base: BaseName, id: string): LayerSpecification => {
  const layer = buildLayers(
    { schemaVersion: 1, base },
    { lakes: 'regional', oceans: 'english' },
  ).find((item) => item.id === id);
  if (layer === undefined) throw new Error(`no layer ${id}`);
  return layer;
};

describe('labels at a world view', () => {
  for (const base of ['light', 'dark'] as const) {
    it(`${base}: lake names start at zoom 4`, () => {
      const lakes = byId(base, 'water_label_lakes');
      for (const zoom of [1, 2, 3, 3.9])
        expect({ zoom, drawn: drawsAt(lakes, zoom) }).toEqual({
          zoom,
          drawn: false,
        });
      expect(drawsAt(lakes, 4)).toBe(true);
    });

    it(`${base}: country and ocean names show at zoom 1–3`, () => {
      for (const id of ['places_country', 'water_label_ocean'])
        for (const zoom of [1, 2, 3])
          expect({ id, zoom, drawn: drawsAt(byId(base, id), zoom) }).toEqual({
            id,
            zoom,
            drawn: true,
          });
    });
  }
});
