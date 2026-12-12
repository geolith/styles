import type {
  ExpressionSpecification,
  FeatureCollection,
  FilterSpecification,
  LayerSpecification,
  Point,
} from 'maplibre-gl';

import { LAKE_LABEL_MINZOOM } from './labels';
import type { Theme } from './theme';

/**
 * English labels at every zoom: the name in `name:en`, else nothing a reader
 * cannot read.
 *
 * The planet tiles carry a local name and the 50 language names, and the style
 * can read any of them; what it cannot do is invent an English name the tile
 * does not hold. Where the tiles lack one, a caller supplies the points — a
 * country's label at Natural Earth's label point, an ocean's at its own points
 * — and this module draws them in the tile's place. The data is the caller's
 * (a site's catalogue), the rules are here.
 */
export const LABEL_SOURCE = 'labels-en';

/** The first character outside Latin-1: `name` below it is readable as it is. */
const FIRST_NON_LATIN = 'Ͱ';

/** One point the English label layers draw from. */
export interface LabelPoint {
  readonly kind: 'country' | 'ocean';
  readonly name: string;
  readonly rank: number;
  readonly coordinates: readonly [number, number];
}

/** The English label points as a GeoJSON source. */
export function labelData(
  points: readonly LabelPoint[],
): FeatureCollection<Point, Omit<LabelPoint, 'coordinates'>> {
  return {
    type: 'FeatureCollection',
    features: points.map(({ kind, name, rank, coordinates }) => ({
      type: 'Feature' as const,
      properties: { kind, name, rank },
      geometry: { type: 'Point' as const, coordinates: [...coordinates] },
    })),
  };
}

/**
 * The Protomaps style filters with the legacy `[op, property, value]` form,
 * which MapLibre cannot mix with an expression: the same test, as one.
 */
function asExpression(
  filter: FilterSpecification | undefined,
): ExpressionSpecification | null | undefined {
  if (filter === undefined) return undefined;
  const [op, key, ...rest] = filter as unknown as [
    string,
    unknown,
    ...unknown[],
  ];
  if (typeof key !== 'string') return filter as unknown as ExpressionSpecification;
  if (op === '==' && rest.length === 1)
    return ['==', ['get', key], rest[0]] as unknown as ExpressionSpecification;
  if (op === 'in')
    return ['in', ['get', key], ['literal', rest]] as unknown as ExpressionSpecification;
  return null;
}

/** A name the reader can read: the tile's English name, or a Latin-1 name. */
const READABLE: ExpressionSpecification = [
  'any',
  ['has', 'name:en'],
  ['<', ['to-string', ['get', 'name']], FIRST_NON_LATIN],
];

/**
 * The tile layers with the English rule applied: the tile's own country and
 * ocean names hidden (the label points draw them instead), water names waiting
 * for zoom 4, and a place drawn only when its name is English or Latin.
 */
export function englishOnly(
  layers: readonly LayerSpecification[],
): LayerSpecification[] {
  return layers.map((layer): LayerSpecification => {
    if (layer.type !== 'symbol') return layer;
    if (layer.id === 'places_country' || layer.id === 'water_label_ocean')
      return { ...layer, layout: { ...layer.layout, visibility: 'none' } };
    if (layer.id === 'water_label_lakes' || layer.id === 'water_waterway_label')
      return {
        ...layer,
        minzoom: Math.max(layer.minzoom ?? 0, LAKE_LABEL_MINZOOM),
      };
    if (layer['source-layer'] === 'places') {
      const own = asExpression(layer.filter);
      if (own === null) return layer;
      return {
        ...layer,
        filter: (own === undefined
          ? READABLE
          : ['all', own, READABLE]) as FilterSpecification,
      };
    }
    return layer;
  });
}

/** The English country and ocean label layers, drawn above the tiles. */
export function englishLabelLayers(theme: Theme): LayerSpecification[] {
  return [
    {
      id: 'labels_ocean_en',
      type: 'symbol',
      source: LABEL_SOURCE,
      filter: ['==', ['get', 'kind'], 'ocean'],
      layout: {
        'text-field': ['get', 'name'],
        'text-font': ['Noto Sans Italic'],
        'text-size': ['interpolate', ['linear'], ['zoom'], 0, 10, 4, 13],
        'text-letter-spacing': 0.1,
        'text-max-width': 6,
      },
      paint: {
        'text-color': theme.oceanInk,
      },
    },
    {
      id: 'labels_country_en',
      type: 'symbol',
      source: LABEL_SOURCE,
      filter: ['==', ['get', 'kind'], 'country'],
      maxzoom: 7,
      layout: {
        'text-field': ['get', 'name'],
        'text-font': ['Noto Sans Medium'],
        'text-size': ['interpolate', ['linear'], ['zoom'], 0, 10, 3, 12, 6, 15],
        'text-max-width': 7,
        'symbol-sort-key': ['get', 'rank'],
      },
      paint: {
        'text-color': theme.countryInk,
        'text-halo-color': theme.halo,
        'text-halo-width': 1.2,
      },
    },
  ];
}
