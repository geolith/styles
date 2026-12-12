import { layers, namedFlavor } from '@protomaps/basemaps';
import { featureFilter } from '@maplibre/maplibre-gl-style-spec';
import type { LayerSpecification } from 'maplibre-gl';
import { describe, expect, it } from 'vite-plus/test';

import { INDIA_BBOX, SOURCE, soiBoundaries } from '../src/index';

// India is always drawn as the Survey of India map (owner rule, 29 Nov 2026).
// The live planet tiles still carry claim lines inside India as `kind=region`
// lines marked `disputed` or `disputed_by`. The expected answers below are
// worked from where each place is, not from the filter: Tawang (Arunachal
// Pradesh) is at 27.59 N 91.86 E, Kalapani at 30.22 N 80.99 E, east Aksai Chin
// near 35.2 N 80.2 E, the Kashmir valley at 34.08 N 74.80 E, and 100 E 27.6 N
// (Myanmar and China) and 60 E 30 N (Iran) are outside India's box.
const PLACES = {
  tawang: [91.86, 27.59],
  kalapani: [80.99, 30.22],
  eastAksaiChin: [80.2, 35.2],
  kashmir: [74.8, 34.08],
  outsideEast: [100, 27.6],
  outsideWest: [60, 30],
} as const;

const ZOOM = 6;

/** The tile the point is in, and the point in that tile's 8192 grid. */
function at([lon, lat]: readonly number[]) {
  const n = 2 ** ZOOM;
  const x = (((lon ?? 0) + 180) / 360) * n;
  const y =
    ((1 - Math.asinh(Math.tan(((lat ?? 0) * Math.PI) / 180)) / Math.PI) / 2) *
    n;
  return {
    canonical: { z: ZOOM, x: Math.floor(x), y: Math.floor(y) },
    point: {
      x: Math.round((x % 1) * 8192),
      y: Math.round((y % 1) * 8192),
    },
  };
}

const flavor = namedFlavor('light');
const style = soiBoundaries(
  layers(SOURCE, flavor, { lang: 'en' }) as unknown as LayerSpecification[],
);
const byId = (id: string): LayerSpecification => {
  const layer = style.find((l) => l.id === id);
  if (layer === undefined) throw new Error(`no layer ${id}`);
  return layer;
};

/** Whether the layer draws a boundary feature with these properties at this place. */
function drawn(
  id: string,
  properties: Record<string, unknown>,
  place: readonly number[],
): boolean {
  const layer = byId(id);
  const { canonical, point } = at(place);
  const filter = featureFilter(
    (layer as { filter?: never }).filter,
    'layers[0].filter',
  );
  return filter.filter(
    { zoom: ZOOM } as never,
    { type: 1, properties, geometry: [[point]] } as never,
    canonical as never,
  );
}

const COUNTRY = { kind: 'country', kind_detail: 2 };
const REGION = { kind: 'region', kind_detail: 4 };

describe('India box', () => {
  it('is India from 67.9 E to 97.5 E and 6.4 N to 37.6 N', () => {
    expect([...INDIA_BBOX]).toEqual([67.9, 6.4, 97.5, 37.6]);
  });
});

describe('a claim or control line inside India is not drawn', () => {
  it.each([
    { name: 'Tawang', place: PLACES.tawang },
    { name: 'Kalapani', place: PLACES.kalapani },
    { name: 'east Aksai Chin', place: PLACES.eastAksaiChin },
    { name: 'the Kashmir valley', place: PLACES.kashmir },
  ])('$name: disputed, disputed_by and claimed_by lines', ({ place }) => {
    for (const mark of [
      { disputed: true },
      { disputed_by: 'CN' },
      { claimed_by: 'PK' },
    ]) {
      expect(drawn('boundaries', { ...REGION, ...mark }, place)).toBe(false);
      expect(drawn('boundaries_country', { ...COUNTRY, ...mark }, place)).toBe(
        false,
      );
    }
  });
});

describe('India as the Survey of India map is still drawn', () => {
  it.each([
    { name: 'Tawang', place: PLACES.tawang },
    { name: 'Kalapani', place: PLACES.kalapani },
    { name: 'east Aksai Chin', place: PLACES.eastAksaiChin },
    { name: 'the Kashmir valley', place: PLACES.kashmir },
  ])('$name: the plain country line and the plain state line', ({ place }) => {
    expect(drawn('boundaries_country', COUNTRY, place)).toBe(true);
    expect(drawn('boundaries', REGION, place)).toBe(true);
  });
});

describe('outside India the style is as it was', () => {
  it.each([
    { name: 'east of India', place: PLACES.outsideEast },
    { name: 'west of India', place: PLACES.outsideWest },
  ])('$name: a disputed line is drawn', ({ place }) => {
    expect(
      drawn('boundaries_country', { ...COUNTRY, disputed: true }, place),
    ).toBe(true);
    expect(drawn('boundaries', { ...REGION, disputed_by: 'CN' }, place)).toBe(
      true,
    );
  });
});

describe('a claim line marked false is not a claim line', () => {
  it('draws a line with disputed false inside India', () => {
    expect(
      drawn('boundaries', { ...REGION, disputed: false }, PLACES.tawang),
    ).toBe(true);
  });
});

describe('the filter keeps the style own test', () => {
  it('draws a state line in the state layer only, a country line in the country layer only', () => {
    const place = PLACES.outsideEast;
    expect(drawn('boundaries_country', REGION, place)).toBe(false);
    expect(drawn('boundaries', COUNTRY, place)).toBe(false);
  });

  it('leaves every layer that is not a boundary line as it was', () => {
    const before = layers(SOURCE, flavor, {
      lang: 'en',
    }) as unknown as LayerSpecification[];
    for (const layer of before.filter(
      (l) => !(l.type === 'line' && l['source-layer'] === 'boundaries'),
    ))
      expect(byId(layer.id)).toEqual(layer);
  });
});
