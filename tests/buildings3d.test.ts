import { validateStyleMin } from '@maplibre/maplibre-gl-style-spec';
import { describe, expect, it } from 'vite-plus/test';

import {
  BASES,
  SCHEMA_VERSION,
  buildLayers,
  buildStyle,
  styleRecordSchema,
  validate,
} from '../src/index';
import type { StyleRecord } from '../src/index';

const record = (
  base: StyleRecord['base'],
  extra: Partial<StyleRecord> = {},
): StyleRecord => ({
  schemaVersion: SCHEMA_VERSION,
  base,
  ...extra,
});

const build = (base: StyleRecord['base'], extra: Partial<StyleRecord> = {}) =>
  buildStyle(record(base, extra), {
    source: { tilejson: 'https://api.geolith.app/v1/tiles/planet.json' },
  });

describe('3d buildings', () => {
  it('are opt in: no record keeps the flat house buildings', () => {
    for (const base of BASES) {
      const layers = buildLayers(record(base));
      expect(layers.some((layer) => layer.type === 'fill-extrusion')).toBe(
        false,
      );
      const flat = layers.find((layer) => layer.id === 'buildings');
      expect(flat?.type).toBe('fill');
    }
  });

  for (const base of BASES)
    it(`${base} draws the buildings as fill-extrusion in the house colour, below the country line`, () => {
      const flat = buildLayers(record(base));
      const three = buildLayers(record(base, { buildings: '3d' }));
      expect(three.length).toBe(flat.length);
      const at = three.findIndex((layer) => layer.id === 'buildings');
      const extrusion = three[at];
      if (extrusion?.type !== 'fill-extrusion')
        throw new Error('no fill-extrusion buildings layer');
      const plain = flat[at];
      if (plain?.type !== 'fill') throw new Error('no flat buildings layer');
      expect(extrusion['source-layer']).toBe('buildings');
      expect(extrusion.filter).toEqual(plain.filter);
      expect(extrusion.paint?.['fill-extrusion-color']).toEqual(
        plain.paint?.['fill-color'],
      );
      expect(extrusion.paint?.['fill-extrusion-height']).toEqual([
        'coalesce',
        ['get', 'height'],
        8,
      ]);
      expect(extrusion.paint?.['fill-extrusion-base']).toEqual([
        'coalesce',
        ['get', 'min_height'],
        0,
      ]);
      expect(
        three.filter(
          (layer) =>
            layer.type === 'fill' && layer['source-layer'] === 'buildings',
        ),
      ).toEqual([]);
      const border = three.findIndex(
        (layer) => layer.id === 'boundaries_country',
      );
      expect(at).toBeGreaterThan(-1);
      expect(at).toBeLessThan(border);
      for (const layer of three.slice(border + 1))
        expect(layer.type).not.toBe('fill-extrusion');
      expect(three.filter((_, index) => index !== at)).toEqual(
        flat.filter((_, index) => index !== at),
      );
    });

  it('validates on every base', () => {
    for (const base of BASES) {
      const result = validate(record(base, { buildings: '3d' }));
      expect(result.problems).toEqual([]);
      expect(result.ok).toBe(true);
      expect(
        validateStyleMin(build(base, { buildings: '3d' }) as never).map(
          (error) => error.message,
        ),
      ).toEqual([]);
    }
  });

  it('names the field and refuses a value outside it', () => {
    expect(styleRecordSchema.properties.buildings.enum).toEqual(['flat', '3d']);
    expect(
      validate({ ...record('light'), buildings: 'tall' }).problems.map(
        (problem) => problem.check,
      ),
    ).toContain('schema');
  });
});
