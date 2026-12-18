import { validateStyleMin } from '@maplibre/maplibre-gl-style-spec';
import { describe, expect, it } from 'vite-plus/test';

import {
  BASES,
  COUNTRY_WIDTH,
  MAX_RECORD_BYTES,
  STYLES,
  buildStyle,
  houseWidthAt,
  styleRecordSchema,
  validate,
  widthAt,
} from '../src/index';
import type { StyleRecord } from '../src/index';

// The independent review (13 Dec 2026) refused the package on three findings.
// Each one has its test here:
//
// C1 — a record could carry a country-line width, so India's border could be
//      published at zero width; and the validator did not enforce every
//      constraint its own exported JSON Schema declared.
// M4 — India's contrast was measured against the land colour only, so a record
//      could put the border over a fill it cannot be seen on.
// H1 — the name and description lengths were declared and not enforced, a
//      flavour key was checked by a regex rather than against the base flavour,
//      and a record had no size limit.

const record = (extra: Record<string, unknown> = {}): StyleRecord =>
  ({ schemaVersion: 1, base: 'light', ...extra }) as StyleRecord;

const checks = (value: unknown): string[] =>
  validate(value).problems.map((problem) => problem.check);

describe('C1: the country line is not a record field', () => {
  it('refuses a width in theme.countryLine', () => {
    const problems = validate(
      record({ theme: { countryLine: { color: '#666666', width: 0 } } }),
    ).problems;
    expect(problems.map((problem) => problem.check)).toContain('schema');
    expect(
      problems.some((problem) =>
        problem.message.includes('country line carries a colour'),
      ),
    ).toBe(true);
  });

  it('refuses a zoom interpolation of zeros', () => {
    expect(
      checks(
        record({
          theme: {
            countryLine: {
              color: '#666666',
              width: ['interpolate', ['linear'], ['zoom'], 0, 0, 10, 0],
            },
          },
        }),
      ),
    ).toContain('schema');
  });

  it('draws the house width whatever colour a record names', () => {
    const style = buildStyle(
      record({ theme: { countryLine: { color: '#444444' } } }),
      { source: { tilejson: 'https://api.geolith.app/v1/tiles/planet.json' } },
    );
    const country = style.layers.find(
      (layer) => layer.id === 'boundaries_country',
    );
    if (country?.type !== 'line') throw new Error('no country line');
    expect(country.paint?.['line-width']).toEqual(COUNTRY_WIDTH);
    expect(country.paint?.['line-opacity']).toBe(undefined);
    for (const zoom of [0, 6, 10])
      expect(widthAt(country.paint?.['line-width'], zoom)).toBe(
        houseWidthAt(zoom),
      );
  });

  it('reads a width of zero as too narrow', () => {
    const style = buildStyle(record(), {
      source: { tilejson: 'https://api.geolith.app/v1/tiles/planet.json' },
    });
    const narrowed = {
      ...style,
      layers: style.layers.map((layer) =>
        layer.id === 'boundaries_country' && layer.type === 'line'
          ? { ...layer, paint: { ...layer.paint, 'line-width': 0 } }
          : layer,
      ),
    };
    const country = narrowed.layers.find(
      (layer) => layer.id === 'boundaries_country',
    );
    if (country?.type !== 'line') throw new Error('no country line');
    expect(widthAt(country.paint?.['line-width'], 6)).toBe(0);
    expect(0).toBeLessThan(houseWidthAt(6));
  });
});

describe('C1: the validator enforces the schema it exports', () => {
  const properties = styleRecordSchema.properties;

  it('refuses every unknown field, at every level', () => {
    expect(checks(record({ source: 'x' }))).toContain('schema');
    expect(checks(record({ theme: { line: '#000000' } }))).toContain('schema');
    expect(checks(record({ density: { roads: 'none' } }))).toContain('schema');
    expect(checks(record({ flavour: { not_a_colour: '#123456' } }))).toContain(
      'schema',
    );
  });

  it('refuses every enum outside its list', () => {
    expect(checks(record({ base: 'sepia' }))).toContain('schema');
    expect(checks(record({ labels: 'french' }))).toContain('schema');
    expect(checks(record({ lang: 'xx' }))).toContain('schema');
    expect(checks(record({ roadWeight: 'heavy' }))).toContain('schema');
    expect(checks(record({ density: { pois: 'some' } }))).toContain('schema');
    expect(checks(record({ density: { labels: 'every' } }))).toContain(
      'schema',
    );
    expect(properties.base.enum).toHaveLength(BASES.length);
    expect(properties.lang.enum).toHaveLength(50);
  });

  it('refuses a colour that is not #rrggbb', () => {
    expect(checks(record({ theme: { halo: 'white' } }))).toContain('schema');
    expect(
      checks(record({ theme: { countryLine: { color: '#fff' } } })),
    ).toContain('schema');
    expect(checks(record({ flavour: { earth: '#fff' } }))).toContain('schema');
  });

  it('accepts a colour of the base flavour', () => {
    expect(checks(record({ flavour: { earth: '#e8e4dc' } }))).not.toContain(
      'schema',
    );
  });

  it('refuses a name and a description past their lengths', () => {
    expect(checks(record({ name: '' }))).toContain('schema');
    expect(checks(record({ name: 'a'.repeat(81) }))).toContain('schema');
    expect(checks(record({ name: 'a'.repeat(80) }))).not.toContain('schema');
    expect(checks(record({ description: 'a'.repeat(281) }))).toContain(
      'schema',
    );
    expect(checks(record({ description: 'a'.repeat(280) }))).not.toContain(
      'schema',
    );
  });

  it('refuses an array where a value is a string', () => {
    // The tag accepted `["bold"]` for a value the type says is a string.
    expect(checks(record({ roadWeight: ['bold'] }))).toContain('schema');
    expect(checks(record({ density: { pois: ['none'] } }))).toContain('schema');
    expect(checks(record({ density: { labels: ['high'] } }))).toContain(
      'schema',
    );
    expect(checks(record({ base: ['light'] }))).toContain('schema');
    expect(checks(record({ labels: ['tile'] }))).toContain('schema');
    expect(checks(record({ lang: ['en'] }))).toContain('schema');
  });

  it('names a record size limit of 8 KB', () => {
    expect(MAX_RECORD_BYTES).toBe(8 * 1024);
  });
});

describe('M4: the border is measured against every ground it can cross', () => {
  it('refuses a country line that vanishes on a landcover colour', () => {
    const problems = validate(
      record({
        theme: { countryLine: { color: '#a0a9bd' } },
        // Real keys of the light flavour: the earth the border crosses, and a
        // landcover just under the line's own grey.
        flavour: { earth: '#a8a8a8', landcover: '#a4a8ae' },
      }),
    ).problems;
    expect(problems.map((problem) => problem.check)).toContain('india');
  });

  it('reads the fills from the compiled style, in their drawn order', () => {
    const style = buildStyle(record(), {
      source: { tilejson: 'https://api.geolith.app/v1/tiles/planet.json' },
    });
    const border = style.layers.findIndex(
      (layer) => layer.id === 'boundaries_country',
    );
    const fills = style.layers
      .slice(0, border)
      .filter((layer) => layer.type === 'fill');
    expect(fills.length).toBeGreaterThan(3);
    expect(fills.map((layer) => layer.id)).toContain('earth');
  });
});

describe('M3: validate returns the style it checked', () => {
  it('serves exactly the document that was measured', () => {
    const result = validate(record(), {
      source: {
        tilejson: 'https://api.geolith.app/v1/tiles/planet.json',
        key: 'gc_pk_publishable',
        keyInUrl: true,
      },
    });
    expect(result.ok).toBe(true);
    expect(result.style).toBeDefined();
    expect(
      validateStyleMin(result.style as never).map((error) => error.message),
    ).toEqual([]);
    expect(JSON.stringify(result.style)).toContain('api_key=gc_pk_publishable');
    expect(result.style).not.toEqual(STYLES.light);
  });

  it('keeps a publishable key out of the document when the header carries it', () => {
    const result = validate(record(), {
      source: {
        tilejson: 'https://api.geolith.app/v1/tiles/planet.json',
        key: 'gc_pk_publishable',
      },
    });
    expect(result.ok).toBe(true);
    expect(JSON.stringify(result.style)).not.toContain('gc_pk_');
    expect(JSON.stringify(result.style)).not.toContain('api_key');
  });
});
