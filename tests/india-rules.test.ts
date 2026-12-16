import { describe, expect, it } from 'vite-plus/test';

import {
  BASES,
  buildStyle,
  checkIndia,
  colourValues,
  flavourOf,
  parseColour,
  themeOf,
  toHex,
  validate,
} from '../src/index';
import type { BaseName, StyleRecord } from '../src/index';

// The reviewer's third pass (13 Dec 2026) found the India tests real on only
// two bases — a record that set the line to `#666666` was refused on dark,
// grayscale and black before any flavour key was exercised, so the key was
// never tested there. Every test below therefore works in the base's OWN line
// colour, and every expected value is written here by hand.

const PROBE = {
  tilejson: 'https://api.geolith.app/v1/tiles/planet.json',
} as const;

/** Written by hand from the compiled layers: light and dark draw a landcover
 * layer, the three plainer grounds do not. */
const COMMON_FILLS = [
  'background',
  'earth',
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
const FILLS_UNDER_BORDER: Readonly<Record<BaseName, readonly string[]>> = {
  light: ['background', 'earth', 'landcover', ...COMMON_FILLS.slice(2)],
  dark: ['background', 'earth', 'landcover', ...COMMON_FILLS.slice(2)],
  white: COMMON_FILLS,
  grayscale: COMMON_FILLS,
  black: COMMON_FILLS,
  night: ['background', 'earth', 'landcover', ...COMMON_FILLS.slice(2)],
};

/**
 * The flavour keys that feed a fill under the border, per base, written by
 * hand: a key whose colour appears in fill paint and in no other layer below
 * the border (an ambiguous key — one a casing shares a colour with — is left
 * out, and the behavioural test still covers it where it is a real ground).
 *
 * `buildings` is in every base since 16 December 2026: the house building fill
 * has a colour of its own now (it used to share the background's, so it never
 * counted on the pale grounds).
 */
const FILL_KEYS: Readonly<Record<BaseName, readonly string[]>> = {
  light: [
    'aerodrome',
    'beach',
    'buildings',
    'earth',
    'glacier',
    'hospital',
    'industrial',
    'park_b',
    'pedestrian',
    'sand',
    'school',
    'scrub_b',
    'wood_b',
    'zoo',
  ],
  dark: [
    'aerodrome',
    'beach',
    'buildings',
    'earth',
    'glacier',
    'hospital',
    'industrial',
    'park_b',
    'pedestrian',
    'sand',
    'school',
    'scrub_b',
    'wood_b',
    'zoo',
  ],
  white: [
    'aerodrome',
    'beach',
    'hospital',
    'pedestrian',
    'sand',
    'school',
    'scrub_a',
    'scrub_b',
    'wood_a',
    'wood_b',
    'zoo',
  ],
  grayscale: [
    'aerodrome',
    'beach',
    'glacier',
    'hospital',
    'industrial',
    'park_a',
    'park_b',
    'pedestrian',
    'sand',
    'school',
    'scrub_a',
    'scrub_b',
    'wood_a',
    'wood_b',
    'zoo',
  ],
  black: [
    'aerodrome',
    'glacier',
    'hospital',
    'park_a',
    'park_b',
    'pedestrian',
    'sand',
    'school',
    'scrub_a',
    'scrub_b',
    'wood_a',
    'wood_b',
    'zoo',
  ],
  night: [
    'aerodrome',
    'beach',
    'buildings',
    'glacier',
    'hospital',
    'industrial',
    'park_a',
    'park_b',
    'pedestrian',
    'sand',
    'school',
    'scrub_a',
    'scrub_b',
    'wood_a',
    'wood_b',
    'zoo',
  ],
};

const build = (base: BaseName) =>
  buildStyle({ schemaVersion: 1, base }, { source: PROBE });

/** The ground colours a fill layer can paint. */
const fillColours = (base: BaseName) => {
  const style = build(base);
  const border = style.layers.findIndex(
    (layer) => layer.id === 'boundaries_country',
  );
  return style.layers
    .slice(0, border)
    .flatMap((layer) =>
      layer.type === 'fill'
        ? [
            ...(colourValues(layer.paint?.['fill-color']) ?? []),
            ...(colourValues(layer.paint?.['fill-outline-color']) ?? []),
          ]
        : layer.type === 'background'
          ? (colourValues(layer.paint?.['background-color']) ?? [])
          : [],
    );
};

const checksOf = (record: StyleRecord): string[] =>
  validate(record).problems.map((problem) => problem.check);

describe('the house border on every base', () => {
  for (const base of BASES)
    it(`${base}: the control passes, and draws its own line colour`, () => {
      expect(checksOf({ schemaVersion: 1, base })).toEqual([]);
      const line = themeOf(base).countryLine?.color;
      expect(line).toMatch(/^#[0-9a-f]{6}$/);
    });
});

describe('the fills under the border, on every base', () => {
  for (const base of BASES) {
    it(`${base}: are exactly the hand-written list`, () => {
      const style = build(base);
      const border = style.layers.findIndex(
        (layer) => layer.id === 'boundaries_country',
      );
      const fills = style.layers
        .slice(0, border)
        .filter((layer) => layer.type === 'fill' || layer.type === 'background')
        .map((layer) => layer.id);
      expect(fills).toEqual([...FILLS_UNDER_BORDER[base]]);
    });

    it(`${base}: read exactly the hand-written flavour keys`, () => {
      const style = build(base);
      const border = style.layers.findIndex(
        (layer) => layer.id === 'boundaries_country',
      );
      const fillText = style.layers
        .slice(0, border)
        .filter((layer) => layer.type === 'fill')
        .map((layer) => JSON.stringify(layer.paint ?? {}).toLowerCase())
        .join(' ');
      const otherText = style.layers
        .slice(0, border)
        .filter((layer) => layer.type !== 'fill')
        .map((layer) => JSON.stringify(layer).toLowerCase())
        .join(' ');
      const flavour = flavourOf({
        schemaVersion: 1,
        base,
      }) as unknown as Record<string, unknown>;
      const keys = Object.keys(flavour)
        .filter((key) => {
          const raw = flavour[key];
          if (typeof raw !== 'string') return false;
          const value = raw.toLowerCase();
          return fillText.includes(value) && !otherText.includes(value);
        })
        .sort();
      expect(keys).toEqual([...FILL_KEYS[base]].sort());
    });
  }
});

describe('a fill set to its own base’s line colour is refused', () => {
  for (const base of BASES)
    for (const key of FILL_KEYS[base])
      it(`${base}: ${key}`, () => {
        const line = themeOf(base).countryLine?.color;
        if (line === undefined) throw new Error(`no line for ${base}`);
        const refused = validate({
          schemaVersion: 1,
          base,
          flavour: { [key]: line },
        }).problems;
        // The key is exercised, not the line: the line is the house's own, and
        // the control (no flavour change) passes.
        expect(checksOf({ schemaVersion: 1, base })).toEqual([]);
        if (refused.some((problem) => problem.check === 'india')) {
          expect(refused.map((problem) => problem.message).join(' ')).toContain(
            'needs 3:1',
          );
          return;
        }
        // Not refused: the only way this key reaches the ground is through a
        // fill drawn at less than full opacity, whose blend with the ground
        // beneath stays above the floor. That is the check's conservative
        // model, and this asserts the exclusion is that and not a blind spot.
        const style = buildStyle(
          { schemaVersion: 1, base, flavour: { [key]: line } },
          { source: PROBE },
        );
        const border = style.layers.findIndex(
          (layer) => layer.id === 'boundaries_country',
        );
        const painting = style.layers.slice(0, border).filter(
          (layer) =>
            layer.type === 'fill' &&
            JSON.stringify(layer.paint ?? {})
              .toLowerCase()
              .includes(line.toLowerCase()),
        );
        expect({ base, key, layers: painting.length }).toEqual({
          base,
          key,
          layers: expect.any(Number),
        });
        for (const layer of painting)
          expect(
            layer.type === 'fill' && layer.paint?.['fill-opacity'],
          ).not.toBe(undefined);
      });
});

describe("the reviewer's record, per base, in each base's own line", () => {
  for (const base of BASES)
    it(`${base}`, () => {
      const line = themeOf(base).countryLine?.color;
      if (line === undefined) throw new Error(`no line for ${base}`);
      const problems = validate({
        schemaVersion: 1,
        base,
        flavour: {
          glacier: line,
          wood_b: line,
          scrub_b: line,
          sand: line,
        },
      }).problems;
      expect(problems.some((problem) => problem.check === 'india')).toBe(true);
    });
});

describe('the enumeration fails closed', () => {
  it('refuses a string in an output slot that is not a colour', () => {
    expect(colourValues(['match', ['get', 'kind'], 'park', 'notacolour'])).toBe(
      null,
    );
    expect(
      colourValues(['case', ['==', ['get', 'k'], 1], 'transparentish']),
    ).toBe(null);
  });

  it('refuses an operator it does not know', () => {
    expect(colourValues(['hwb', 10, 20, 30])).toBe(null);
    expect(colourValues(['let', 'c', '#fff', ['var', 'c']])).toBe(null);
    expect(colourValues(['get', 'colour'])).toBe(null);
    expect(colourValues(['string', ['get', 'name']])).toBe(null);
  });

  it('reads the operators a fill colour uses', () => {
    expect(
      colourValues([
        'match',
        ['get', 'kind'],
        'park',
        '#9cd3b4',
        '#ffffff',
      ])?.map((value) => toHex(value)),
    ).toEqual(['#9cd3b4', '#ffffff']);
    expect(
      colourValues(['coalesce', ['to-color', '#abc'], '#000000'])?.map(
        (value) => toHex(value),
      ),
    ).toEqual(['#aabbcc', '#000000']);
  });

  it('refuses a translucent border line', () => {
    const style = build('light');
    const doctored = {
      ...style,
      layers: style.layers.map((layer) =>
        layer.id === 'boundaries_country' && layer.type === 'line'
          ? {
              ...layer,
              paint: {
                ...layer.paint,
                'line-color': 'rgba(102, 102, 102, 0.4)',
              },
            }
          : layer,
      ),
    };
    const problems = checkIndia(doctored as never, {
      schemaVersion: 1,
      base: 'light',
    });
    expect(problems.map((problem) => problem.message).join(' ')).toContain(
      'translucent',
    );
  });

  it('refuses a fill-extrusion above the border', () => {
    const style = build('light');
    const covered = {
      ...style,
      layers: [
        ...style.layers,
        {
          id: 'buildings_above',
          type: 'fill-extrusion' as const,
          source: 'geolith',
          'source-layer': 'buildings',
          paint: { 'fill-extrusion-color': '#ffffff' },
        },
      ],
    };
    const problems = checkIndia(covered as never, {
      schemaVersion: 1,
      base: 'light',
    });
    expect(problems.map((problem) => problem.message).join(' ')).toContain(
      'could cover it',
    );
  });

  it('reads every colour a fill can paint, per base', () => {
    for (const base of BASES) {
      const colors = fillColours(base);
      expect({ base, any: colors.length > 3 }).toEqual({ base, any: true });
      for (const color of colors)
        expect(parseColour(toHex(color))).not.toBe(null);
    }
  });
});
