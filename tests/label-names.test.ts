import { createExpression, latest } from '@maplibre/maplibre-gl-style-spec';
import { describe, expect, it } from 'vite-plus/test';

import { buildLayers, validate } from '../src/index';
import type { StyleRecord } from '../src/index';

// A chosen label language draws the chosen name and, under it, the place's local
// name when its script differs ("मुंबई" over "Mumbai"). `labelNames` says whether
// the second line is drawn. The expected strings are written by hand from what
// the tiles carry for each place, then run through MapLibre's own expression
// evaluator: the text a map would actually draw.

/** What the style draws for a place with these tile properties. */
function drawn(
  record: StyleRecord,
  properties: Record<string, string>,
): string {
  const layer = buildLayers(record).find(
    (item) => item.id === 'places_locality',
  );
  if (layer === undefined) throw new Error('no places_locality layer');
  const field = (layer.layout as Record<string, unknown>)['text-field'];
  const parsed = createExpression(
    field as never,
    latest.layout_symbol['text-field'] as never,
  );
  if (parsed.result !== 'success')
    throw new Error('the label does not compile');
  return String(
    parsed.value.evaluate({ zoom: 10 }, {
      type: 'Point',
      properties,
      id: 1,
    } as never),
  );
}

const HINDI: StyleRecord = { schemaVersion: 1, base: 'light', lang: 'hi' };
const MUMBAI = { name: 'Mumbai', 'name:hi': 'मुंबई' };
const ANAND = { name: 'Anand' }; // the tiles carry no Hindi name for it

describe('labelNames', () => {
  it('single draws one name per label, and the local name where the language has none', () => {
    const single = { ...HINDI, labelNames: 'single' } as const;
    expect(drawn(single, MUMBAI)).toBe('मुंबई');
    expect(drawn(single, ANAND)).toBe('Anand');
    // The default is single.
    expect(drawn(HINDI, MUMBAI)).toBe('मुंबई');
    // with-local is what the style drew before the option existed.
    expect(drawn({ ...HINDI, labelNames: 'with-local' }, MUMBAI)).toBe(
      'मुंबई\nMumbai',
    );
  });

  it('accepts single and with-local, and refuses any other value', () => {
    for (const value of ['single', 'with-local'] as const)
      expect(validate({ ...HINDI, labelNames: value }).ok).toBe(true);
    const problems = validate({
      ...HINDI,
      labelNames: 'both',
    } as unknown as StyleRecord).problems;
    expect(problems.some((problem) => problem.check === 'schema')).toBe(true);
  });
});
