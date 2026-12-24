import {
  createExpression,
  featureFilter,
  latest,
  validateStyleMin,
} from '@maplibre/maplibre-gl-style-spec';
import { describe, expect, it } from 'vite-plus/test';

import {
  BASES,
  buildLayers,
  buildStyle,
  dark,
  light,
  night,
} from '../src/index';
import type { BaseName, StyleRecord } from '../src/index';

// The address label reads the `addresses` source-layer geolith's tiles carry
// (geolith PR #28: Overture `addresses/address` and OSM `addr:housenumber`,
// points at z15 only). Protomaps' own label read `buildings`; on these tiles
// that layer holds no address point, so the label would draw nothing. The
// expected values below are written by hand from the tile contract and the
// Protomaps label the package has always drawn, never read back from the code.

const PROBE = {
  tiles: ['https://example.test/tiles/{z}/{x}/{y}.mvt'],
} as const;

const record = (extra: Partial<StyleRecord> = {}): StyleRecord => ({
  schemaVersion: 1,
  base: 'light',
  ...extra,
});

const recordOf = (base: BaseName): StyleRecord => ({
  schemaVersion: 1,
  base,
});

const style = (base: BaseName) => buildStyle(recordOf(base), { source: PROBE });

/** A layer read through a minimal local type: keeps the type-aware linter's arena small. */
interface Seen {
  readonly id: string;
  readonly type?: string;
  readonly source?: string;
  readonly 'source-layer'?: string;
  readonly minzoom?: number;
  readonly filter?: unknown;
  readonly layout?: Record<string, unknown>;
  readonly paint?: Record<string, unknown>;
}

const layersOf = (value: StyleRecord): Seen[] =>
  buildLayers(value) as unknown as Seen[];

const addressLabelOf = (value: StyleRecord): Seen => {
  const layer = layersOf(value).find((item) => item.id === 'address_label');
  if (layer === undefined) throw new Error('no address_label layer');
  return layer;
};

/** What the layer draws for a feature carrying these tile properties. */
function drawn(
  value: StyleRecord,
  properties: Record<string, string>,
): unknown {
  const layer = addressLabelOf(value);
  const parsed = createExpression(
    layer.layout?.['text-field'] as never,
    latest.layout_symbol['text-field'] as never,
  );
  if (parsed.result !== 'success')
    throw new Error('the address label does not compile');
  return parsed.value.evaluate({ zoom: 18 }, {
    type: 'Point',
    properties,
    id: 1,
  } as never);
}

describe('every style draws an address label from the addresses layer', () => {
  for (const base of BASES)
    it(base, () => {
      const layer = addressLabelOf(recordOf(base));
      expect(layer.type).toBe('symbol');
      expect(layer.source).toBe('geolith');
      expect(layer['source-layer']).toBe('addresses');
      expect(layer.minzoom).toBe(17);
    });

  it('the three house documents carry it too', () => {
    for (const document of [light, dark, night]) {
      const layer = document.layers.find(
        (item) => item.id === 'address_label',
      ) as Seen | undefined;
      expect(layer?.['source-layer']).toBe('addresses');
      expect(layer?.minzoom).toBe(17);
    }
  });

  it('keeps the address points only', () => {
    const layer = addressLabelOf(recordOf('light'));
    const filter = featureFilter(layer.filter as never, 'layers.filter');
    const tile = { zoom: 18 } as never;
    const canonical = { z: 18, x: 0, y: 0 } as never;
    const address = {
      type: 1,
      properties: { kind: 'address', addr_housenumber: '221B' },
      geometry: [[0, 0]],
    } as never;
    const building = {
      type: 1,
      properties: { kind: 'building' },
      geometry: [[0, 0]],
    } as never;
    expect(filter.filter(tile, address, canonical)).toBe(true);
    expect(filter.filter(tile, building, canonical)).toBe(false);
  });

  it('reads the house number when asked for English labels too', () => {
    const layer = addressLabelOf(record({ labels: 'english' }));
    expect(layer['source-layer']).toBe('addresses');
    expect(layer.minzoom).toBe(17);
    expect(layer.layout?.['text-field']).toEqual(['get', 'addr_housenumber']);
  });
});

describe('the house number is the label text', () => {
  it('draws the tile’s addr_housenumber, and nothing when it is absent', () => {
    expect(
      drawn(record(), { addr_housenumber: '221B', addr_street: 'Baker St' }),
    ).toBe('221B');
    expect(drawn(record(), { addr_housenumber: '12A' })).toBe('12A');
    expect(drawn(record(), { addr_street: 'Baker St' })).toBe(null);
  });
});

describe('the label stays under the names and above the buildings', () => {
  // Every name a house number must never push away: the places, the road
  // names and shields, the water names. MapLibre places the last layer of the
  // list first, so a label listed above the address label keeps its spot.
  const PLACES = [
    'places_subplace',
    'places_region',
    'places_locality',
    'places_country',
    'roads_labels_minor',
    'roads_labels_major',
    'roads_shields',
    'water_label_ocean',
    'water_label_lakes',
    'water_waterway_label',
  ];
  // The plain Protomaps flavours (white, grayscale, black) carry no point of
  // interest layer; the three house grounds carry it above the address label.
  const UNDER: Readonly<Record<BaseName, readonly string[]>> = {
    light: ['pois', ...PLACES],
    dark: ['pois', ...PLACES],
    white: PLACES,
    grayscale: PLACES,
    black: PLACES,
    night: ['pois', ...PLACES],
  };
  for (const base of BASES)
    it(base, () => {
      const ids = layersOf(recordOf(base)).map((layer) => layer.id);
      const at = ids.indexOf('address_label');
      expect(at).toBeGreaterThan(ids.indexOf('buildings'));
      for (const name of UNDER[base])
        expect({ base, name, below: at < ids.indexOf(name) }).toEqual({
          base,
          name,
          below: true,
        });
    });
});

describe('the label keeps the house tokens, not new colours', () => {
  /**
   * The house-number ink and halo, written out by hand per base. A dark ground
   * lifts every name's ink toward white until it reads (`readableLabels`), so
   * for `dark` and `black` the hand-written ink is the floor: the drawn ink is
   * this one or a lighter one, never a darker one.
   */
  const TOKENS: readonly [BaseName, string, string, boolean][] = [
    ['light', '#5c5c5c', '#ffffff', false],
    ['dark', '#c9cdd6', '#1f1f1f', true],
    ['white', '#5c5c5c', '#ffffff', false],
    ['grayscale', '#474747', '#e0e0e0', false],
    ['black', '#999999', '#141414', true],
    ['night', '#c3cbe3', '#1a2030', false],
  ];
  const lightness = (hex: string): number =>
    [1, 3, 5].reduce(
      (sum, i) => sum + Number.parseInt(hex.slice(i, i + 2), 16),
      0,
    );
  for (const [base, ink, halo, lifted] of TOKENS)
    it(`${base}: ink and halo are the house’s address tokens`, () => {
      const layer = addressLabelOf(recordOf(base));
      const drawn = String(layer.paint?.['text-color']);
      if (lifted)
        expect(lightness(drawn)).toBeGreaterThanOrEqual(lightness(ink));
      else expect(drawn).toBe(ink);
      expect(layer.paint?.['text-halo-color']).toBe(halo);
    });

  it('font stack, size and halo width are the Protomaps address label’s', () => {
    for (const base of BASES) {
      const layer = addressLabelOf(recordOf(base));
      expect(layer.layout?.['text-font']).toEqual(['Noto Sans Italic']);
      expect(layer.layout?.['text-size']).toBe(12);
      expect(layer.paint?.['text-halo-width']).toBe(1);
    }
  });

  it('keeps the house ink when a record flavour names another address ink', () => {
    const layer = addressLabelOf(
      record({
        flavour: { address_label: '#123456', address_label_halo: '#654321' },
      }),
    );
    expect(layer.paint?.['text-color']).toBe('#5c5c5c');
    expect(layer.paint?.['text-halo-color']).toBe('#654321');
  });
});

describe('every theme draws a house number 4.5:1 or better on its land and its roof', () => {
  // The land and the roof fill of every base, written by hand from the house
  // themes. The WCAG 2 definition is worked here, not imported from the code
  // under test, so a change that broke either would change the answer.
  const GROUNDS: readonly [BaseName, string, string][] = [
    ['light', '#F2F1EE', '#ECE6DA'],
    ['dark', '#1B1D21', '#4C4E52'],
    ['white', '#ffffff', '#efefef'],
    ['grayscale', '#cccccc', '#e0e0e0'],
    ['black', '#141414', '#0a0a0a'],
    ['night', '#363f56', '#474c67'],
  ];
  const luminance = (hex: string): number => {
    const [r = 0, g = 0, b = 0] = [1, 3, 5].map((i) => {
      const v = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
      return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const wcag = (a: string, b: string): number => {
    const [hi = 0, lo = 0] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  };
  for (const [base, land, roof] of GROUNDS)
    it(base, () => {
      const document = style(base);
      const fill = (id: string) => {
        const layer = document.layers.find((item) => item.id === id);
        return layer?.type === 'fill' ? layer.paint?.['fill-color'] : undefined;
      };
      expect(fill('earth')).toBe(land);
      expect(fill('buildings')).toBe(roof);
      const ink = addressLabelOf(recordOf(base)).paint?.['text-color'];
      expect(typeof ink).toBe('string');
      expect(wcag(String(ink), land)).toBeGreaterThanOrEqual(4.5);
      expect(wcag(String(ink), roof)).toBeGreaterThanOrEqual(4.5);
    });
});

describe('collision stays MapLibre’s default', () => {
  it('lets a crowded block thin out rather than letting numbers pile up', () => {
    const layout = addressLabelOf(recordOf('light')).layout ?? {};
    expect(layout['text-allow-overlap']).toBeUndefined();
    expect(layout['text-ignore-placement']).toBeUndefined();
    expect(layout['symbol-placement']).toBe('point');
  });

  it('follows the record’s label density like every other name', () => {
    const at = (labels: 'low' | 'normal' | 'high') =>
      addressLabelOf(record({ density: { labels } })).minzoom;
    expect(at('low')).toBe(18);
    expect(at('normal')).toBe(17);
    expect(at('high')).toBe(16);
  });
});

describe('every base is a valid MapLibre style with the address label', () => {
  for (const base of BASES)
    it(base, () => {
      expect(
        validateStyleMin(style(base) as never).map((error) => error.message),
      ).toEqual([]);
    });
});
