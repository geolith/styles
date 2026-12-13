// Labels are English by default: every symbol layer's text reads `name:en`
// before the tile's own `name`. The planet tiles carry the five oceans in
// Slovak only (a tile probe on 8 Dec 2026: water/ocean features have `name` and
// no `name:en`), so the ocean layer maps those five to English first.
//
// Moved from the console's own style package when that package was replaced by
// this one, so the rule stays tested where the code now lives.
import { describe, expect, it } from 'vite-plus/test';

import { buildLayers } from '../src/index';

const json = (value: unknown) => JSON.stringify(value);

/** Every `coalesce` in an expression whose arguments read the tile name. */
function nameCoalesces(node: unknown, out: unknown[][] = []): unknown[][] {
  if (!Array.isArray(node)) return out;
  if (node[0] === 'coalesce' && json(node).includes('["get","name"]'))
    out.push(node);
  for (const child of node) nameCoalesces(child, out);
  return out;
}

describe('English labels', () => {
  for (const base of ['light', 'dark'] as const) {
    const layers = buildLayers(
      { schemaVersion: 1, base },
      { oceans: 'english' },
    ).filter((layer) => layer.type === 'symbol');

    it(`every symbol layer reads name:en before name (${base})`, () => {
      // House numbers and street addresses have no English form.
      for (const layer of layers.filter(
        (item) => item.id !== 'address_label',
      )) {
        const field = (layer.layout as Record<string, unknown>)['text-field'];
        // The label's own line: a coalesce that reads name:en reads it first.
        // (Protomaps may add the tile's local name as a smaller second line;
        // that coalesce has no name:en and is not the label's text.)
        if (nameCoalesces(field).length === 0) continue; // no name text (arrows, shields)
        const own = nameCoalesces(field).filter((item) =>
          json(item).includes('"name:en"'),
        );
        expect({ layer: layer.id, coalesces: own.length > 0 }).toEqual({
          layer: layer.id,
          coalesces: true,
        });
        for (const coalesce of own)
          expect({ layer: layer.id, first: json(coalesce[1]) }).toEqual({
            layer: layer.id,
            first: '["get","name:en"]',
          });
      }
    });

    it(`the five oceans read in English (${base})`, () => {
      const ocean = layers.find((item) => item.id === 'water_label_ocean');
      const layout = (ocean?.layout ?? {}) as Record<string, unknown>;
      const field = json(layout['text-field']);
      for (const [slovak, english] of [
        ['Indický oceán', 'Indian Ocean'],
        ['Tichý oceán', 'Pacific Ocean'],
        ['Atlantický oceán', 'Atlantic Ocean'],
        ['Severný ľadový oceán', 'Arctic Ocean'],
        ['Južný oceán', 'Southern Ocean'],
      ])
        expect(field).toContain(`"${slovak}","${english}"`);
    });
  }
});
