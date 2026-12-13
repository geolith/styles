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

/**
 * A width, scaled by `factor`, as an expression the spec accepts.
 *
 * A zoom expression may only be the input of a top-level `interpolate` or
 * `step`, so a width cannot be multiplied:
 * `['*', ['interpolate', …['zoom']…], f]` is exactly what
 * `@maplibre/maplibre-gl-style-spec` refuses, with one zoom-expression error
 * per stop. The curve is rebuilt instead, with the same stops and every output
 * scaled — the same drawing at a different weight.
 *
 * `null` answers for a width the scale cannot rebuild (a `case`, a
 * `categorical` reading the zoom, a string). The caller keeps the house width
 * for that layer: a lighter road is a preference, and a style that does not
 * validate is not a style.
 */
export function scaleWidth(
  width: unknown,
  factor: number,
): number | ExpressionSpecification | null {
  if (typeof width === 'number') return width * factor;
  if (!Array.isArray(width)) return null;
  const [operator] = width;
  if (operator !== 'interpolate' && operator !== 'step') return null;
  // interpolate: [interpolate, curve, input, stop, output, stop, output, …]
  //              outputs begin at index 4.
  // step:        [step, input, base, stop, output, stop, output, …]
  //              the base is index 2, outputs begin at index 4.
  const scaled = [...width] as unknown[];
  const scaleAt = (index: number): boolean => {
    const value = scaled[index];
    if (typeof value === 'number') {
      scaled[index] = value * factor;
      return true;
    }
    return false;
  };
  if (operator === 'step' && !scaleAt(2)) return null;
  for (let index = 4; index < scaled.length; index += 2)
    if (!scaleAt(index)) return null;
  if (scaled.length < 6) return null;
  return scaled as unknown as ExpressionSpecification;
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
    const next = scaleWidth(width, factor);
    if (next === null) return layer;
    return { ...layer, paint: { ...layer.paint, 'line-width': next } };
  });
}
