import { namedFlavor } from '@protomaps/basemaps';
import { validateStyleMin } from '@maplibre/maplibre-gl-style-spec';
import { describe, expect, it } from 'vite-plus/test';

import {
  NIGHT_FLAVOUR,
  buildLayers,
  buildStyle,
  dark,
  night,
  validate,
} from '../src/index';
import type { StyleRecord } from '../src/index';

// The night look, measured. Every ratio below is worked from the WCAG 2
// definition on hex colours written here by hand, and every threshold is the
// owner's requirement (4.5:1 for text, 7:1 for a water name, a minor street
// about 1.5:1 against the land, water 1.25:1 or more), never a value read back
// from the code that draws it.

const LAND = '#363f56';
const ROOF = '#474c67';
const PARK = '#244638';
const WOOD = '#224333';
const FIELD = '#285c37';
/** The ocean, and the water of a city: the same lightness, less chroma. */
const WATER = '#18235f';
const CITY_WATER = '#1d2552';

/** WCAG 2 relative luminance of a #rrggbb colour, worked from the definition. */
function luminance(hex: string): number {
  const [r = 0, g = 0, bl = 0] = [1, 3, 5].map((i) => {
    const v = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
}

/** The spread of a #rrggbb colour's channels, a plain measure of how colourful it is. */
function spread(hex: string): number {
  const channels = [1, 3, 5].map((i) =>
    Number.parseInt(hex.slice(i, i + 2), 16),
  );
  return Math.max(...channels) - Math.min(...channels);
}

/** WCAG 2 contrast of two #rrggbb colours. */
function wcag(a: string, b: string): number {
  const [hi = 0, lo = 0] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const record: StyleRecord = {
  schemaVersion: 1,
  base: 'night',
  labelNames: 'with-local',
};
const layers = buildLayers(record);
const layer = (id: string) => layers.find((item) => item.id === id);

/** A paint or layout value, read as `unknown`: keeps the type-aware linter's arena small. */
const paintOf = (id: string, key: string): unknown =>
  (layer(id) as { paint?: Record<string, unknown> } | undefined)?.paint?.[key];
const layoutOf = (id: string, key: string): unknown =>
  (layer(id) as { layout?: Record<string, unknown> } | undefined)?.layout?.[
    key
  ];

/** The output of an interpolation at a stop it names; the stops are read, not computed. */
function atStop(expression: unknown, zoom: number): number {
  if (!Array.isArray(expression)) throw new Error('not an expression');
  const stops = expression.slice(3);
  for (let index = 0; index + 1 < stops.length; index += 2)
    if (stops[index] === zoom) return Number(stops[index + 1]);
  throw new Error(`no stop at zoom ${zoom}`);
}

describe('the night flavour holds a colour for every key the dark flavour has', () => {
  const darkFlavour = namedFlavor('dark') as unknown as Record<string, unknown>;
  const nightFlavour = NIGHT_FLAVOUR as unknown as Record<string, unknown>;

  it('has every key', () => {
    for (const key of Object.keys(darkFlavour))
      expect(nightFlavour).toHaveProperty(key);
  });

  it('inherits no colour from the dark look', () => {
    for (const [key, value] of Object.entries(darkFlavour)) {
      if (typeof value === 'string')
        expect(nightFlavour[key], key).not.toBe(value);
      else
        for (const [name, inner] of Object.entries(
          value as Record<string, string>,
        ))
          expect(
            (nightFlavour[key] as Record<string, string>)[name],
            `${key}.${name}`,
          ).not.toBe(inner);
    }
  });

  it('leaves no layer of the dark style with the dark colour', () => {
    const props = [
      'background-color',
      'fill-color',
      'line-color',
      'text-color',
      'text-halo-color',
    ];
    for (const dim of dark.layers) {
      const mine = night.layers.find((item) => item.id === dim.id);
      expect(mine, dim.id).toBeDefined();
      for (const prop of props) {
        const before = (dim as { paint?: Record<string, unknown> }).paint?.[
          prop
        ];
        if (before === undefined) continue;
        const after = (mine as { paint?: Record<string, unknown> }).paint?.[
          prop
        ];
        expect(JSON.stringify(after), `${dim.id}.${prop}`).not.toBe(
          JSON.stringify(before),
        );
      }
    }
  });

  it('draws the layers of the dark style, in the dark order, and no others', () => {
    expect(night.layers.map((item) => item.id)).toEqual(
      dark.layers.map((item) => item.id),
    );
  });
});

describe('the ground', () => {
  it('is a slate blue, never black, and the roads are darker than it', () => {
    expect(NIGHT_FLAVOUR.earth).toBe(LAND);
    for (const road of [
      'minor_a',
      'minor_service',
      'major',
      'highway',
      'link',
    ] as const)
      expect(wcag(NIGHT_FLAVOUR[road], LAND), road).toBeGreaterThan(1.4);
    // Darker, not lighter: the road's channel is below the land's tone.
    for (const road of ['minor_a', 'major', 'highway'] as const)
      expect(Number.parseInt(NIGHT_FLAVOUR[road].slice(1, 3), 16)).toBeLessThan(
        Number.parseInt(LAND.slice(1, 3), 16),
      );
  });

  it('draws the ocean as a deep navy darker than the land, and the water of a city no louder', () => {
    expect(NIGHT_FLAVOUR.water).toBe(WATER);
    expect(NIGHT_FLAVOUR.background).toBe(WATER);
    // Darker than the land at every zoom, and 1.25:1 or more against it so water still reads.
    for (const water of [WATER, CITY_WATER]) {
      expect(luminance(water)).toBeLessThan(luminance(LAND));
      expect(wcag(water, LAND), water).toBeGreaterThanOrEqual(1.25);
    }
    // The city's water is the ocean's value, not brighter and with less chroma
    // (the earlier city blue, #1a2a78, was 1.22:1 and 23 channel steps louder).
    expect(luminance(CITY_WATER)).toBeLessThanOrEqual(luminance(WATER));
    expect(wcag(CITY_WATER, WATER)).toBeLessThan(1.05);
    expect(spread(CITY_WATER)).toBeLessThan(spread(WATER));
  });

  it('blends from the ocean to the city water between zoom 6 and 12, on the fill and the lines', () => {
    const ramp = [
      'interpolate',
      ['linear'],
      ['zoom'],
      6,
      WATER,
      12,
      CITY_WATER,
    ];
    expect(paintOf('water', 'fill-color')).toEqual(ramp);
    expect(paintOf('water_river', 'line-color')).toEqual(ramp);
    expect(paintOf('water_stream', 'line-color')).toEqual(ramp);
  });

  it('keeps the two most saturated grounds, water and the sports field, under the names', () => {
    // A name's ink is far brighter than either: the ratio is the margin by which
    // the name, not the ground, is what the eye lands on.
    for (const ground of [WATER, CITY_WATER, FIELD])
      expect(wcag('#f4f6fb', ground)).toBeGreaterThanOrEqual(7);
    expect(wcag(FIELD, LAND)).toBeLessThan(1.5);
  });

  it('puts the buildings a little above the land, opaque, so the roof is the colour named', () => {
    expect(NIGHT_FLAVOUR.buildings).toBe(ROOF);
    const ratio = wcag(ROOF, LAND);
    expect(ratio).toBeGreaterThan(1.1);
    expect(ratio).toBeLessThan(1.35);
    expect(paintOf('buildings', 'fill-opacity')).toBe(1);
  });
});

describe('the road network reads against the land and against the roofs', () => {
  it('against the land a minor street is about 1.5:1, a main road about 1.65, a highway about 1.8', () => {
    for (const road of ['minor_a', 'minor_service', 'other'] as const) {
      expect(wcag(NIGHT_FLAVOUR[road], LAND), road).toBeGreaterThanOrEqual(
        1.45,
      );
      expect(wcag(NIGHT_FLAVOUR[road], LAND), road).toBeLessThanOrEqual(1.55);
    }
    for (const road of ['major', 'link'] as const) {
      expect(wcag(NIGHT_FLAVOUR[road], LAND), road).toBeGreaterThanOrEqual(1.6);
      expect(wcag(NIGHT_FLAVOUR[road], LAND), road).toBeLessThanOrEqual(1.7);
    }
    expect(wcag(NIGHT_FLAVOUR.highway, LAND)).toBeGreaterThanOrEqual(1.75);
    expect(wcag(NIGHT_FLAVOUR.highway, LAND)).toBeLessThanOrEqual(1.85);
  });

  it('a minor street inside a park or a wood is 1.4:1 or more against it', () => {
    for (const ground of [PARK, WOOD])
      for (const road of ['minor_a', 'minor_service', 'other'] as const)
        expect(
          wcag(NIGHT_FLAVOUR[road], ground),
          `${road} on ${ground}`,
        ).toBeGreaterThanOrEqual(1.4);
    expect(NIGHT_FLAVOUR.park_a).toBe(PARK);
    expect(NIGHT_FLAVOUR.wood_a).toBe(WOOD);
  });

  it('a tunnel is lighter than a surface street and darker than the land', () => {
    const tunnel = NIGHT_FLAVOUR.tunnel_minor;
    expect(luminance(tunnel)).toBeGreaterThan(luminance(NIGHT_FLAVOUR.minor_a));
    expect(luminance(tunnel)).toBeLessThan(luminance(LAND));
  });

  it('against a roof a minor street is 1.85:1 or more, a main road 2.0, a highway 2.2: the roads stay the strongest line', () => {
    // Worked by hand: 1.87, 2.06 and 2.24.
    for (const road of ['other', 'minor_a', 'minor_service'] as const)
      expect(wcag(NIGHT_FLAVOUR[road], ROOF), road).toBeGreaterThanOrEqual(
        1.85,
      );
    for (const road of ['major', 'link'] as const)
      expect(wcag(NIGHT_FLAVOUR[road], ROOF), road).toBeGreaterThanOrEqual(2.0);
    expect(wcag(NIGHT_FLAVOUR.highway, ROOF)).toBeGreaterThanOrEqual(2.2);
  });

  it('classes differ by width first: at zoom 15 a minor street is 3 px, a main road 4.8, a highway 7.5', () => {
    expect(atStop(paintOf('roads_minor', 'line-width'), 15)).toBeCloseTo(3, 5);
    expect(atStop(paintOf('roads_major', 'line-width'), 15)).toBeCloseTo(
      4.8,
      5,
    );
    expect(atStop(paintOf('roads_highway', 'line-width'), 15)).toBeCloseTo(
      7.5,
      5,
    );
  });

  it('the edge grows with the road: the casing gap is the road width, in the land colour', () => {
    expect(
      atStop(paintOf('roads_minor_casing', 'line-gap-width'), 15),
    ).toBeCloseTo(3, 5);
    expect(paintOf('roads_minor_casing', 'line-color')).toBe(LAND);
  });
});

describe('every label is 4.5:1 or better against every ground it sits on', () => {
  const GROUND = {
    land: LAND,
    roof: ROOF,
    park: PARK,
    field: FIELD,
    water: WATER,
    city: CITY_WATER,
  };

  /** Label layer, the grounds around it, besides its own halo. */
  const CLASSES: readonly [string, readonly (keyof typeof GROUND)[]][] = [
    ['roads_labels_minor', ['land', 'roof', 'park']],
    ['roads_labels_major', ['land', 'roof', 'park']],
    ['places_subplace', ['land', 'roof', 'park', 'field']],
    ['places_locality', ['land', 'roof', 'park']],
    ['places_region', ['land', 'roof', 'park']],
    ['places_country', ['land', 'park']],
    ['earth_label_islands', ['land']],
    ['address_label', ['land', 'roof']],
    ['water_label_ocean', ['water']],
    ['water_label_lakes', ['water', 'city']],
    ['water_waterway_label', ['water', 'city', 'land']],
  ];

  for (const [id, grounds] of CLASSES)
    it(id, () => {
      const ink = paintOf(id, 'text-color');
      const halo = paintOf(id, 'text-halo-color');
      expect(typeof ink).toBe('string');
      expect(typeof halo).toBe('string');
      expect(
        wcag(String(ink), String(halo)),
        `${id} against its halo`,
      ).toBeGreaterThanOrEqual(4.5);
      for (const ground of grounds)
        expect(
          wcag(String(ink), GROUND[ground]),
          `${id} on ${ground}`,
        ).toBeGreaterThanOrEqual(4.5);
    });

  it('a water name is 7:1 or better on the water it sits on, 4.5:1 on the land beside a river', () => {
    for (const id of [
      'water_label_ocean',
      'water_label_lakes',
      'water_waterway_label',
    ])
      for (const ground of [WATER, CITY_WATER])
        expect(
          wcag(String(paintOf(id, 'text-color')), ground),
          `${id} on ${ground}`,
        ).toBeGreaterThanOrEqual(7);
    expect(
      wcag(String(paintOf('water_waterway_label', 'text-color')), LAND),
    ).toBeGreaterThanOrEqual(4.5);
  });

  it('the shield number is on the sprite shield, which is #000000', () => {
    expect(
      wcag(String(paintOf('roads_shields', 'text-color')), '#000000'),
    ).toBeGreaterThanOrEqual(4.5);
  });

  it('the local-script line of a place name is on the same grounds', () => {
    const text = JSON.stringify(layoutOf('places_subplace', 'text-field'));
    expect(text).toContain('"text-color":"#d0dbf8"');
    for (const ground of [LAND, ROOF, PARK, FIELD])
      expect(wcag('#d0dbf8', ground)).toBeGreaterThanOrEqual(4.5);
  });

  it('every point-of-interest class name is on the land, the roof, the park and its halo', () => {
    const halo = String(paintOf('pois', 'text-halo-color'));
    for (const [name, colour] of Object.entries(NIGHT_FLAVOUR.pois ?? {})) {
      for (const ground of [halo, LAND, ROOF, PARK])
        expect(
          wcag(colour, ground),
          `${name} on ${ground}`,
        ).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe('the night look writes names the way a night map does', () => {
  it('road names are uppercase and spaced', () => {
    for (const id of ['roads_labels_minor', 'roads_labels_major']) {
      expect(layoutOf(id, 'text-transform')).toBe('uppercase');
      expect(
        Number(layoutOf(id, 'text-letter-spacing')),
      ).toBeGreaterThanOrEqual(0.08);
    }
  });

  it('neighbourhood names are uppercase, wide-spaced and heavier than the road names', () => {
    expect(layoutOf('places_subplace', 'text-transform')).toBe('uppercase');
    expect(
      Number(layoutOf('places_subplace', 'text-letter-spacing')),
    ).toBeGreaterThanOrEqual(0.15);
    expect(layoutOf('places_subplace', 'text-font')).toEqual([
      'Noto Sans Medium',
    ]);
  });

  it('a river name is italic', () => {
    expect(layoutOf('water_waterway_label', 'text-font')).toEqual([
      'Noto Sans Italic',
    ]);
  });
});

describe('the night base as a record', () => {
  it('validates, with every option', () => {
    for (const extra of [
      {},
      { labels: 'english' },
      { lang: 'hi' },
      { roadWeight: 'bold' },
    ] as const)
      expect(
        validate({ schemaVersion: 1, base: 'night', ...extra }).problems,
      ).toEqual([]);
  });

  it('is a valid MapLibre style and draws the dark sprite sheet', () => {
    const style = buildStyle(record, {
      source: { tiles: ['https://example.test/tiles/{z}/{x}/{y}.mvt'] },
    });
    expect(
      validateStyleMin(style as never).map((error) => error.message),
    ).toEqual([]);
    expect(style.sprite).toContain('/dark');
    expect(night.sprite).toBe('https://api.geolith.app/v1/sprites/dark');
  });

  it('draws India exactly as the dark look does: the same filters, widths and dashes', () => {
    const lines = (style: typeof dark) =>
      style.layers
        .filter((item) => item.id.startsWith('boundaries'))
        .map((item) => {
          const { paint, filter } = item as {
            paint?: Record<string, unknown>;
            filter?: unknown;
          };
          return JSON.stringify({
            id: item.id,
            filter,
            width: paint?.['line-width'],
            dash: paint?.['line-dasharray'],
          });
        });
    expect(lines(night)).toEqual(lines(dark));
  });
});
