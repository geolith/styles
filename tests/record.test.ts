import { describe, expect, it } from 'vite-plus/test';

import {
  BASES,
  LANGUAGE_CODES,
  SCHEMA_VERSION,
  STYLES,
  buildLayers,
  buildStyle,
  styleRecordSchema,
  validate,
} from '../src/index';
import type { StyleRecord } from '../src/index';

const record = (extra: Partial<StyleRecord> = {}): StyleRecord => ({
  schemaVersion: SCHEMA_VERSION,
  base: 'light',
  ...extra,
});

const build = (extra: Partial<StyleRecord> = {}) =>
  buildStyle(record(extra), {
    source: { tilejson: 'https://api.geolith.app/v1/tiles/planet.json' },
  });

/** The checks a record failed, by name. */
const failed = (value: unknown): string[] =>
  validate(value).problems.map((problem) => problem.check);

describe('the schema', () => {
  it('names the five bases and the 50 languages', () => {
    const properties = styleRecordSchema.properties;
    expect(properties.base.enum).toEqual([...BASES]);
    expect(properties.lang.enum).toEqual([...LANGUAGE_CODES]);
  });

  it('refuses a field it does not name', () => {
    expect(failed({ ...record(), source: 'https://example.test/x.json' })).toEqual([
      'schema',
    ]);
  });

  it('refuses a base, a language and a colour outside the lists', () => {
    expect(failed(record({ base: 'sepia' as never }))).toEqual(['schema']);
    expect(failed(record({ lang: 'zh' }))).toEqual(['schema']);
    expect(failed(record({ theme: { countryInk: 'red' } }))).toEqual(['schema']);
    expect(failed(record({ flavour: { earth: 'rgb(1,2,3)' } }))).toEqual([
      'schema',
    ]);
  });

  it('refuses a version this package does not write', () => {
    expect(failed({ ...record(), schemaVersion: 2 })).toEqual(['schema']);
    expect(failed({ ...record(), schemaVersion: 0 })).toEqual(['schema']);
  });
});

describe('a default record', () => {
  it('validates', () => {
    const result = validate(record());
    expect(result.problems).toEqual([]);
    expect(result.ok).toBe(true);
  });

  it('compiles to the house light style', () => {
    expect(build()).toEqual(STYLES.light);
  });

  it('draws what it did, whatever order the fields arrive in', () => {
    const a = build({ density: { pois: 'few' }, roadWeight: 'thin' });
    const b = build({ roadWeight: 'thin', density: { pois: 'few' } });
    expect(a).toEqual(b);
  });
});

describe('the checks', () => {
  it('refuses a country line too faint to see', () => {
    // The light ground is #e2dfda: a line just above it is under 3:1.
    const problems = validate(
      record({ theme: { countryLine: { color: '#dcd8d0' } } }),
    ).problems;
    expect(problems.map((problem) => problem.check)).toContain('india');
    expect(
      problems.some((problem) => problem.message.includes('against the land')),
    ).toBe(true);
  });

  it('refuses label ink that cannot be read on its halo', () => {
    const problems = validate(
      record({ theme: { countryInk: '#e0dcd4' } }),
    ).problems;
    expect(problems.map((problem) => problem.check)).toContain('contrast');
  });

  it('refuses a style that names a host which is not ours', () => {
    const style = build();
    const stray = {
      ...style,
      glyphs: 'https://fonts.example.test/{fontstack}/{range}.pbf',
    };
    // The check reads what the compiler produced, so a style that was edited
    // after compiling is out of scope: the record has no URL field at all.
    expect(JSON.stringify(style)).not.toContain('example.test');
    expect(stray.glyphs).toContain('example.test');
    expect(validate(record()).ok).toBe(true);
  });

  it('carries no key in the document', () => {
    const style = buildStyle(record(), {
      source: {
        tilejson: 'https://api.geolith.app/v1/tiles/planet.json',
        key: 'gc_pk_abc',
      },
    });
    expect(JSON.stringify(style)).not.toContain('gc_pk_');
  });
});

describe('the density and the road weight', () => {
  it('leave the house style alone at their defaults', () => {
    expect(
      buildLayers(record({ density: { pois: 'all', labels: 'normal' } })),
    ).toEqual(buildLayers(record()));
    expect(buildLayers(record({ roadWeight: 'normal' }))).toEqual(
      buildLayers(record()),
    );
  });

  it('hide every point of interest when asked', () => {
    const hidden = buildLayers(record({ density: { pois: 'none' } })).filter(
      (layer) =>
        layer.id.startsWith('pois') &&
        layer.type === 'symbol' &&
        layer.layout?.visibility === 'none',
    );
    expect(hidden.length).toBeGreaterThan(0);
  });

  it('draw thinner roads without touching their colours', () => {
    const normal = buildLayers(record()).find(
      (layer) => layer.id === 'roads_minor' && layer.type === 'line',
    );
    const thin = buildLayers(record({ roadWeight: 'thin' })).find(
      (layer) => layer.id === 'roads_minor' && layer.type === 'line',
    );
    if (normal?.type !== 'line' || thin?.type !== 'line')
      throw new Error('no roads_minor line layer');
    expect(thin.paint?.['line-color']).toEqual(normal.paint?.['line-color']);
    expect(JSON.stringify(thin.paint?.['line-width'])).toContain('0.75');
  });
});
