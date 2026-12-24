import type {
  ExpressionSpecification,
  FilterSpecification,
  LayerSpecification,
} from 'maplibre-gl';

/**
 * The room a suburb name keeps round it: 2 px at zoom 5, 4 at 8, 8 at 12 and
 * 12 at 15.
 *
 * Protomaps keeps 18 px round a suburb at zoom 12 for a name of 10 px, so a
 * suburb next to another one lost its place and a city drew 20 of its suburbs
 * where the tiles hold 33. At 8 px every suburb of Parramatta's tile that the
 * tiles hold is placed (Rosehill, Harris Park, Granville, Merrylands among
 * them) and no two names touch.
 */
const SUBURB_PADDING = [
  'interpolate',
  ['linear'],
  ['zoom'],
  5,
  2,
  8,
  4,
  12,
  8,
  15,
  12,
] as unknown as ExpressionSpecification;

/** The suburb layer with less room kept round each name. */
export function closerSuburbs(
  layers: readonly LayerSpecification[],
): LayerSpecification[] {
  return layers.map((layer) =>
    layer.id === 'places_subplace' && layer.type === 'symbol'
      ? {
          ...layer,
          layout: { ...layer.layout, 'text-padding': SUBURB_PADDING },
        }
      : layer,
  );
}

/**
 * A spot's name size: 8 at zoom 11 (a suburb's 8), 9.5 at zoom 12 against a
 * town's 12 and a suburb's 9.65, 12 at zoom 14 against a suburb's 14, 16 at
 * zoom 18 against a suburb's 24. In sentence case, never over the suburb name
 * from zoom 11 up, and still large enough to read.
 */
const SPOT_SIZE = [
  'interpolate',
  ['linear'],
  ['zoom'],
  11,
  8,
  12,
  9.5,
  14,
  12,
  18,
  16,
] as unknown as ExpressionSpecification;

/** The ink and the halo of the suburb layer, the colours a spot takes. */
function spotInk(suburb: LayerSpecification): Record<string, unknown> {
  const paint = (suburb.paint ?? {}) as Record<string, unknown>;
  return Object.fromEntries(
    ['text-color', 'text-halo-color', 'text-halo-width']
      .filter((key) => paint[key] !== undefined)
      .map((key) => [key, paint[key]]),
  );
}

/**
 * The id of the layer that draws a named spot of land with nobody living on it.
 */
export const SPOT_LAYER = 'places_locality_spot';

/**
 * The `places_locality` layer split in two, so a suburb outranks a spot of land.
 *
 * MapLibre places symbol layers from the top of the list down, and the first
 * layer to claim a spot on the screen keeps it. Protomaps lists
 * `places_locality` above `places_subplace`. The tiles write `kind = locality`
 * for towns, villages and hamlets, and also for a name OpenStreetMap gives a
 * field, a flat, a farm or a picnic ground (`kind_detail = locality`, no
 * people). In a city those spots (Shorts Corner, Coleman Oval) claimed their
 * place before the suburbs around them (Rosehill, Harris Park, Granville).
 *
 * The spots move to a layer of their own, a copy of `places_locality` in the
 * ink of a suburb and smaller, listed just below `places_subplace` (so after it in
 * the placing order, which runs from the last layer of the list to the first).
 * `places_locality` keeps the towns, the villages, the
 * hamlets and a locality with no detail, in its own place. A spot is still
 * drawn when there is room, which is how a name of the countryside, often the
 * only one there, reaches the map.
 */
export function spotsBelowSuburbs(
  layers: readonly LayerSpecification[],
): LayerSpecification[] {
  const out: LayerSpecification[] = [];
  for (const layer of layers) {
    if (layer.id === 'places_locality' && layer.type === 'symbol') {
      out.push({
        ...layer,
        filter: [
          'all',
          ['==', ['get', 'kind'], 'locality'],
          ['!=', ['get', 'kind_detail'], 'locality'],
        ] as unknown as FilterSpecification,
      });
      continue;
    }
    if (layer.id === 'places_subplace') {
      const source = layers.find((one) => one.id === 'places_locality');
      if (source?.type === 'symbol' && layer.type === 'symbol')
        out.push({
          ...source,
          id: SPOT_LAYER,
          filter: [
            'all',
            ['==', ['get', 'kind'], 'locality'],
            ['==', ['get', 'kind_detail'], 'locality'],
          ] as unknown as FilterSpecification,
          // Quieter than a town and than a suburb: the suburb's own ink and
          // halo (a token of every base, the night look and the dark lift
          // included), in sentence case, never larger than the suburb name.
          // The font stays the town's Regular: the italic set the API serves
          // holds no glyph of Devanagari, Tamil, Telugu, Kannada, Arabic, Thai
          // or Georgian, so a spot named in one of them would vanish.
          layout: { ...source.layout, 'text-size': SPOT_SIZE },
          paint: { ...source.paint, ...spotInk(layer) },
        });
      out.push(layer);
      continue;
    }
    out.push(layer);
  }
  return out;
}
