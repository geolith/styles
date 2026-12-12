import type { ExpressionSpecification, LayerSpecification } from 'maplibre-gl';

/** How much of the point-of-interest furniture a style draws. */
export type PoiDensity = 'none' | 'few' | 'all';

/** How early and how often a name appears. */
export type LabelDensity = 'low' | 'normal' | 'high';

/** How heavy the road casing and fill are drawn. */
export type RoadWeight = 'thin' | 'normal' | 'bold';

/** The density a record holds, and the defaults that change nothing. */
export interface Density {
  readonly pois?: PoiDensity;
  readonly labels?: LabelDensity;
}

/** The zoom a density shifts labels by; `normal` shifts nothing. */
const LABEL_SHIFT: Readonly<Record<LabelDensity, number>> = {
  low: 1,
  normal: 0,
  high: -1,
};

/** The zoom a density hides points of interest until; `all` hides none. */
const POI_SHIFT: Readonly<Record<PoiDensity, number | null>> = {
  none: null,
  few: 2,
  all: 0,
};

/** The multiplier a road weight applies; `normal` leaves the style as it is. */
const ROAD_SCALE: Readonly<Record<RoadWeight, number>> = {
  thin: 0.75,
  normal: 1,
  bold: 1.35,
};

/**
 * The layers with the record's densities applied.
 *
 * `normal` and `all` leave every layer exactly as the house style draws it, so
 * a record with no density compiles to the same document as one that names the
 * defaults.
 */
export function withDensity(
  layers: readonly LayerSpecification[],
  density: Density = {},
): LayerSpecification[] {
  const shift = LABEL_SHIFT[density.labels ?? 'normal'];
  const pois = POI_SHIFT[density.pois ?? 'all'];
  return layers.map((layer) => {
    if (layer.id.startsWith('pois')) {
      if (pois === null)
        return layer.type === 'symbol' || layer.type === 'circle'
          ? { ...layer, layout: { ...layer.layout, visibility: 'none' } }
          : layer;
      if (pois > 0)
        return { ...layer, minzoom: Math.max(layer.minzoom ?? 0, pois) };
      return layer;
    }
    if (shift !== 0 && layer.type === 'symbol')
      return {
        ...layer,
        minzoom: Math.max(0, (layer.minzoom ?? 0) + shift),
      };
    return layer;
  });
}

/** A width expression scaled by `factor`. */
function scaled(
  width: unknown,
  factor: number,
): number | ExpressionSpecification {
  if (typeof width === 'number') return width * factor;
  const expression = width as ExpressionSpecification | undefined;
  if (!Array.isArray(expression)) return 1;
  return ['*', expression, factor] as unknown as ExpressionSpecification;
}

/**
 * The layers with the record's road weight applied to the road lines.
 *
 * Only `roads_*` line layers move, and only their width: a casing keeps its
 * colour, so an unfamiliar weight cannot make a road unreadable against its own
 * casing. `normal` leaves the style as it is.
 */
export function withRoadWeight(
  layers: readonly LayerSpecification[],
  weight: RoadWeight = 'normal',
): LayerSpecification[] {
  const factor = ROAD_SCALE[weight];
  if (factor === 1) return [...layers];
  return layers.map((layer) => {
    if (layer.type !== 'line' || !layer.id.startsWith('roads')) return layer;
    const width = layer.paint?.['line-width'];
    if (width === undefined) return layer;
    return {
      ...layer,
      paint: { ...layer.paint, 'line-width': scaled(width, factor) },
    };
  });
}
