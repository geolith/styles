import type { ExpressionSpecification, LayerSpecification } from 'maplibre-gl';

/** India's bounding box as the polygon `within` reads. */
export type IndiaBox = {
  readonly type: 'Polygon';
  readonly coordinates: readonly (readonly (readonly number[])[])[];
};

/**
 * India's bounding box, west, south, east, north.
 *
 * geolith always draws India as the Survey of India (SOI) map: the planet
 * tiles carry India's SOI outline as their plain country line, so a style adds
 * no boundary of its own. An older archive also carries claim and control
 * lines inside India (state-level `kind=region` lines marked `disputed` or
 * `disputed_by`, such as the line south of Aksai Chin and lines in Arunachal
 * Pradesh). Any boundary line so marked inside this box is not drawn. The box
 * also hides a few disputed lines of India's neighbours that lie inside it,
 * which is accepted.
 */
export const INDIA_BBOX = [67.9, 6.4, 97.5, 37.6] as const;

const [WEST, SOUTH, EAST, NORTH] = INDIA_BBOX;

/** {@link INDIA_BBOX} as the polygon `within` reads. */
export const INDIA_BOX: IndiaBox = {
  type: 'Polygon',
  coordinates: [
    [
      [WEST, SOUTH],
      [EAST, SOUTH],
      [EAST, NORTH],
      [WEST, NORTH],
      [WEST, SOUTH],
    ],
  ],
};

/** A boundary line marked as a claim: `disputed`, `disputed_by` or `claimed_by`. */
export const CLAIM_MARKED: ExpressionSpecification = [
  'any',
  ['==', ['get', 'disputed'], true],
  ['has', 'disputed_by'],
  ['has', 'claimed_by'],
];

/** A boundary line a claimant other than India draws inside {@link INDIA_BOX}. */
const OTHER_CLAIM: ExpressionSpecification = [
  '!',
  ['all', ['within', INDIA_BOX], CLAIM_MARKED],
];

/**
 * The Protomaps style filters with the legacy `[op, property, value]` form,
 * which MapLibre cannot mix with the `within` expression: the same test, as an
 * expression.
 */
function asExpression(filter: unknown): ExpressionSpecification {
  if (
    Array.isArray(filter) &&
    filter.length === 3 &&
    typeof filter[1] === 'string' &&
    ['==', '!=', '<', '<=', '>', '>='].includes(String(filter[0]))
  )
    return [
      filter[0],
      ['get', filter[1]],
      filter[2],
    ] as ExpressionSpecification;
  return filter as ExpressionSpecification;
}

/**
 * The style's boundary layers, without another claimant's line inside India.
 *
 * Every `line` layer of the `boundaries` source-layer keeps its own filter and
 * gains this one, so a line drawn outside the box is unchanged and only the
 * marked lines inside it stop being drawn.
 */
export function soiBoundaries(
  layers: readonly LayerSpecification[],
): LayerSpecification[] {
  return layers.map((layer) => {
    if (layer.type !== 'line' || layer['source-layer'] !== 'boundaries')
      return layer;
    return {
      ...layer,
      filter: [
        'all',
        ...(layer.filter === undefined ? [] : [asExpression(layer.filter)]),
        OTHER_CLAIM,
      ],
    };
  });
}
