import type {
  ExpressionSpecification,
  FilterSpecification,
  LayerSpecification,
} from 'maplibre-gl';

import type { BaseName } from './theme';

/**
 * The sort key of the town layer with a tie broken by population.
 *
 * MapLibre places the symbol with the lowest `symbol-sort-key` first. The
 * Protomaps key is the place's `min_zoom`, so two towns with the same
 * `min_zoom` that touch are settled by their order in the tile. At Brisbane's
 * zoom 9 Lowood and Fernvale (both `min_zoom` 8) touched, Fernvale came first
 * in the tile and Lowood was dropped. The key now takes a hundred-millionth of
 * the population off the `min_zoom` (never more than 0.9, so a place of an
 * earlier `min_zoom` still wins), and the larger town is placed first.
 */
const TOWN_SORT_KEY = [
  '-',
  [
    'case',
    ['has', 'sort_key'],
    ['coalesce', ['get', 'sort_key'], ['get', 'min_zoom'], 0],
    ['get', 'min_zoom'],
  ],
  ['min', 0.9, ['/', ['coalesce', ['get', 'population'], 0], 100000000]],
] as unknown as ExpressionSpecification;

/** The town layer, larger towns placed before smaller ones of the same `min_zoom`. */
export function largerTownsFirst(
  layers: readonly LayerSpecification[],
): LayerSpecification[] {
  return layers.map((layer) =>
    layer.id === 'places_locality' && layer.type === 'symbol'
      ? {
          ...layer,
          layout: { ...layer.layout, 'symbol-sort-key': TOWN_SORT_KEY },
        }
      : layer,
  );
}

/** The zoom where the names of straits, passages and channels begin. */
export const STRAIT_LABEL_MINZOOM = 11;

/** The id of the layer that draws strait names. */
export const STRAIT_LAYER = 'water_label_strait';

/**
 * The strait names in a layer of their own, from zoom 11.
 *
 * Protomaps draws `kind = strait` with the bays and seas in
 * `water_label_ocean`, which has no `minzoom` of its own. The tiles write a
 * line for every named channel (Moreton Bay holds 11: Frasers Gutter, Days
 * Gutter, Rous Channel, Dialba Passage ...) and give none a `min_zoom`, so at
 * zoom 9 each one is drawn. Seas and bays keep their layer and their zoom; a
 * strait, a gutter or a passage waits for the zoom where there is room for it.
 */
export function laterStraits(
  layers: readonly LayerSpecification[],
): LayerSpecification[] {
  const out: LayerSpecification[] = [];
  for (const layer of layers) {
    if (layer.id !== 'water_label_ocean' || layer.type !== 'symbol') {
      out.push(layer);
      continue;
    }
    // The Protomaps filter is `["in", "kind", ...kinds]` in the legacy syntax,
    // which cannot be nested in an `all`: the two filters are written out.
    out.push({
      ...layer,
      filter: [
        'in',
        ['get', 'kind'],
        ['literal', ['sea', 'ocean', 'bay', 'fjord']],
      ] as unknown as FilterSpecification,
    });
    out.push({
      ...layer,
      id: STRAIT_LAYER,
      minzoom: Math.max(layer.minzoom ?? 0, STRAIT_LABEL_MINZOOM),
      filter: [
        '==',
        ['get', 'kind'],
        'strait',
      ] as unknown as FilterSpecification,
    });
  }
  return out;
}

/** The kinds of main road whose number is drawn from zoom 9. */
const SHIELD_KINDS = ['trunk', 'primary', 'motorway'];

/** The id of the layer that draws the numbers of the smaller main roads. */
export const MINOR_SHIELDS_LAYER = 'roads_shields_minor';

/**
 * The road numbers of the main roads first, the smaller ones from zoom 11.
 *
 * The tiles number every main road, 662 of them in a view of Brisbane at zoom
 * 9, the secondary and tertiary roads of the suburbs among them. Their numbers
 * covered the view and hid the roads. Motorways, trunk and primary roads keep
 * their numbers; secondary, tertiary and link roads get theirs at zoom 11.
 */
export function mainRoadShieldsFirst(
  layers: readonly LayerSpecification[],
): LayerSpecification[] {
  const out: LayerSpecification[] = [];
  for (const layer of layers) {
    if (layer.id !== 'roads_shields' || layer.type !== 'symbol') {
      out.push(layer);
      continue;
    }
    const main = [
      'any',
      ['==', ['get', 'kind'], 'highway'],
      ['in', ['get', 'kind_detail'], ['literal', SHIELD_KINDS]],
    ];
    out.push({
      ...layer,
      filter: ['all', layer.filter, main] as unknown as FilterSpecification,
    });
    out.push({
      ...layer,
      id: MINOR_SHIELDS_LAYER,
      minzoom: Math.max(layer.minzoom ?? 0, 11),
      filter: [
        'all',
        layer.filter,
        ['!', main],
      ] as unknown as FilterSpecification,
    });
  }
  return out;
}

/**
 * The line of the main roads on the white ground, in the overview only.
 *
 * The Protomaps white flavour draws a motorway and a main road in `#ebebeb`,
 * a line on a `#ffffff` ground with a white casing: 1.2:1, so at zoom 9 the
 * roads vanish and only their numbers are left. Up to zoom 10 a main road
 * takes the flavour's `#adadad`, the ink it draws its minor road names in
 * (2.3:1 on the ground), and a motorway the darker `#999999`, the ink of its
 * major road names (2.8:1). Between zoom 10 and 12 the colour ramps back to
 * the flavour's own, and from zoom 12 up every road is as the flavour draws it:
 * white is a quiet ground, and a road line must not outweigh the names on it.
 * A bridge takes the same ramp as its road, so a motorway has no gap at its
 * flyover; a bridge of a main road starts at zoom 12 and needs none.
 */
const WHITE_OVERVIEW_INK: Readonly<Record<string, string>> = {
  roads_highway: '#999999',
  roads_bridges_highway: '#999999',
  roads_major: '#adadad',
  roads_bridges_major: '#adadad',
};

/** The motorway and main road layers, readable on the white ground. */
export function visibleMainRoads(
  layers: readonly LayerSpecification[],
  base: BaseName,
): LayerSpecification[] {
  if (base !== 'white') return [...layers];
  return layers.map((layer) => {
    const ink = WHITE_OVERVIEW_INK[layer.id];
    const own = (layer.paint as Record<string, unknown> | undefined)?.[
      'line-color'
    ];
    return ink !== undefined && layer.type === 'line' && own !== undefined
      ? {
          ...layer,
          paint: {
            ...layer.paint,
            'line-color': [
              'interpolate',
              ['linear'],
              ['zoom'],
              10,
              ink,
              12,
              own,
            ] as unknown as ExpressionSpecification,
          },
        }
      : layer;
  });
}

/** Every low-zoom repair of this file, in order. */
export function overviewRepairs(
  layers: readonly LayerSpecification[],
  base: BaseName,
): LayerSpecification[] {
  return visibleMainRoads(
    mainRoadShieldsFirst(laterStraits(largerTownsFirst(layers))),
    base,
  );
}
