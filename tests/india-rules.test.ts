import { describe, expect, it } from 'vite-plus/test';

import {
  BASES,
  buildStyle,
  checkIndia,
  colourValues,
  flavourOf,
  toHex,
  validate,
} from '../src/index';
import type { StyleRecord } from '../src/index';

// The independent re-review (13 Dec 2026) found the India rule still open: a
// fill that picks its colour with `match`/`case`, or paints at less than full
// opacity, was never checked, so a record could put the border over a glacier,
// a forest or a protected area in a colour that vanishes. The rule is legal —
// India's boundary is always legible — so these tests hand-write what the
// check must catch, and each expected value is independent of the code under
// test (a colour written here, a list written here, a property named here).

const PROBE = {
  tilejson: 'https://api.geolith.app/v1/tiles/planet.json',
} as const;

const build = (extra: Partial<StyleRecord> = {}) =>
  buildStyle({ schemaVersion: 1, base: 'light', ...extra }, { source: PROBE });

/** The fills the house ground draws under the border, in draw order. */
const FILLS_UNDER_BORDER = [
  'background',
  'earth',
  'landcover',
  'landuse_park',
  'landuse_urban_green',
  'landuse_hospital',
  'landuse_industrial',
  'landuse_school',
  'landuse_beach',
  'landuse_zoo',
  'landuse_aerodrome',
  'landuse_runway',
  'water',
  'landuse_pedestrian',
  'landuse_pier',
  'buildings',
];

/**
 * The flavour keys a fill under the border reads, written by hand from the
 * Protomaps landcover and landuse layers: the four the review named
 * (`glacier`, `wood_b`, `scrub_b`, `sand`) and the rest of the ground.
 */
const KEYS_IN_FILLS = [
  'background',
  'earth',
  'glacier',
  'sand',
  'park_b',
  'wood_b',
  'scrub_b',
  'water',
  'buildings',
  'beach',
  'zoo',
  'school',
  'hospital',
  'industrial',
  'aerodrome',
  'pier',
  'pedestrian',
  'runway',
];

const problemsOf = (
  extra: Partial<StyleRecord>,
  base: StyleRecord['base'] = 'light',
) => {
  const record = { schemaVersion: 1, base, ...extra } as StyleRecord;
  return validate(record).problems;
};

describe("the fills under India's border are the house fills", () => {
  it('draws exactly these layers, in this order', () => {
    const style = build();
    const border = style.layers.findIndex(
      (layer) => layer.id === 'boundaries_country',
    );
    const fills = style.layers
      .slice(0, border)
      .filter((layer) => layer.type === 'fill' || layer.type === 'background')
      .map((layer) => layer.id);
    // A fill added to the base without being added here fails this test, which
    // is the point: the ground under India's border is a list, not a guess.
    expect(fills).toEqual(FILLS_UNDER_BORDER);
  });

  it('reads these flavour keys, every one of them', () => {
    const style = build();
    const border = style.layers.findIndex(
      (layer) => layer.id === 'boundaries_country',
    );
    for (const key of KEYS_IN_FILLS) {
      const colors = houseColourOf(key);
      const seen = style.layers
        .slice(0, border)
        .filter((layer) => layer.type === 'fill')
        .some((layer) =>
          JSON.stringify(layer.paint ?? {})
            .toLowerCase()
            .includes(colors.toLowerCase()),
        );
      expect({ key, seen }).toEqual({ key, seen: true });
    }
  });
});

/** The light flavour's colour for one key. */
function houseColourOf(key: string): string {
  const flavour = flavourOf({
    schemaVersion: 1,
    base: 'light',
  }) as unknown as Record<string, string>;
  const value = flavour[key];
  if (value === undefined) throw new Error(`no flavour key ${key}`);
  return value;
}

describe('a fill in the border colour is refused', () => {
  for (const key of KEYS_IN_FILLS)
    it(`${key}, on every base`, () => {
      for (const base of BASES) {
        const problems = problemsOf(
          {
            flavour: { [key]: '#666666' },
            theme: { countryLine: { color: '#666666' } },
          },
          base,
        );
        expect({
          key,
          base,
          refused: problems.some((p) => p.check === 'india'),
        }).toEqual({ key, base, refused: true });
      }
    });
});

describe("the reviewer's record", () => {
  it('is refused on all five bases', () => {
    // The record that passed before this fix: the border over glaciers,
    // forests and protected areas, in its own colour.
    const record = {
      schemaVersion: 1,
      flavour: {
        glacier: '#666666',
        wood_b: '#666666',
        scrub_b: '#666666',
        sand: '#666666',
      },
    } as const;
    for (const base of BASES) {
      const problems = problemsOf(
        { ...record, theme: { countryLine: { color: '#666666' } } },
        base,
      );
      expect({
        base,
        refused: problems.some((p) => p.check === 'india'),
      }).toEqual({ base, refused: true });
    }
  });
});

describe('a colour just either side of the floor', () => {
  // #8f8f8f on white is 3.23:1; #979797 is 2.92:1. Both written here, not
  // measured by the check.
  const flat = (line: string) => {
    const style = build();
    const filled = {
      ...style,
      layers: style.layers.map((layer) =>
        layer.type === 'fill' || layer.type === 'background'
          ? {
              ...layer,
              paint: {
                ...(layer.paint ?? {}),
                ...(layer.type === 'fill'
                  ? {
                      'fill-color': '#ffffff',
                      'fill-outline-color': '#ffffff',
                      'fill-opacity': 1,
                    }
                  : { 'background-color': '#ffffff' }),
              },
            }
          : layer,
      ),
    };
    const withLine = {
      ...filled,
      layers: filled.layers.map((layer) =>
        layer.id === 'boundaries_country' && layer.type === 'line'
          ? { ...layer, paint: { ...layer.paint, 'line-color': line } }
          : layer,
      ),
    };
    return checkIndia(withLine as never, { schemaVersion: 1, base: 'light' });
  };

  it('passes at 3.23:1', () => {
    expect(flat('#8f8f8f')).toEqual([]);
  });

  it('refuses at 2.92:1', () => {
    const problems = flat('#979797');
    expect(problems.length).toBeGreaterThan(0);
    expect(problems[0]?.message).toContain('needs 3:1');
  });
});

describe('a fill colour written in another notation', () => {
  it('reads rgba() and a named colour, and both are checked', () => {
    const values = colourValues([
      'match',
      ['get', 'kind'],
      'park',
      'rgba(1, 2, 3, 1)',
      'wood',
      'rebeccapurple',
      '#abc',
    ]);
    expect(values?.map((value) => toHex(value))).toEqual([
      '#010203',
      '#663399',
      '#aabbcc',
    ]);
  });

  it('reads the landcover layer as it is written', () => {
    const style = build();
    const landcover = style.layers.find((layer) => layer.id === 'landcover');
    const colors = colourValues(
      landcover?.type === 'fill' ? landcover.paint?.['fill-color'] : undefined,
    );
    // The match's eight outputs, as the layer writes them.
    expect(colors?.map((value) => toHex(value))).toEqual([
      '#d2efcf',
      '#fff3d7',
      '#e6e6e6',
      '#d8efd2',
      '#ffffff',
      '#eaefd2',
      '#c4e7d2',
    ]);
  });

  it('refuses a paint it cannot read', () => {
    const style = build();
    const doctored = {
      ...style,
      layers: style.layers.map((layer) =>
        layer.id === 'earth' && layer.type === 'fill'
          ? {
              ...layer,
              paint: { ...layer.paint, 'fill-color': ['get', 'colour'] },
            }
          : layer,
      ),
    };
    const problems = checkIndia(doctored as never, {
      schemaVersion: 1,
      base: 'light',
    });
    expect(problems.map((problem) => problem.message).join(' ')).toContain(
      'cannot enumerate',
    );
  });
});

describe("India's border is the house border, property by property", () => {
  const base = build();
  const doctored = (
    change: (layer: Record<string, unknown>) => Record<string, unknown>,
  ) => ({
    ...base,
    layers: base.layers.map((layer) =>
      layer.id === 'boundaries_country'
        ? (change(layer as unknown as Record<string, unknown>) as never)
        : layer,
    ),
  });

  it('passes unaltered', () => {
    expect(checkIndia(base, { schemaVersion: 1, base: 'light' })).toEqual([]);
  });

  it('refuses a thinner line', () => {
    const problems = checkIndia(
      doctored((layer) => ({
        ...layer,
        paint: { ...(layer['paint'] as object), 'line-width': 0.2 },
      })),
      { schemaVersion: 1, base: 'light' },
    );
    expect(problems.map((problem) => problem.message).join(' ')).toContain(
      'line-width',
    );
  });

  it('refuses a blurred line', () => {
    const problems = checkIndia(
      doctored((layer) => ({
        ...layer,
        paint: { ...(layer['paint'] as object), 'line-blur': 4 },
      })),
      { schemaVersion: 1, base: 'light' },
    );
    expect(problems.map((problem) => problem.message).join(' ')).toContain(
      'line-blur',
    );
  });

  it('refuses a dashed line', () => {
    const problems = checkIndia(
      doctored((layer) => ({
        ...layer,
        paint: { ...(layer['paint'] as object), 'line-dasharray': [2, 2] },
      })),
      { schemaVersion: 1, base: 'light' },
    );
    expect(problems.map((problem) => problem.message).join(' ')).toContain(
      'line-dasharray',
    );
  });

  it('refuses a line hidden by a fill drawn above it', () => {
    const style = build();
    const covers = {
      ...style,
      layers: [
        ...style.layers,
        {
          id: 'covers_india',
          type: 'fill' as const,
          source: 'geolith',
          'source-layer': 'earth',
          paint: { 'fill-color': '#ffffff' },
        },
      ],
    };
    const problems = checkIndia(covers as never, {
      schemaVersion: 1,
      base: 'light',
    });
    expect(problems.map((problem) => problem.message).join(' ')).toContain(
      'could cover it',
    );
  });
});
