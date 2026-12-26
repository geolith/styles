import type { LayerSpecification } from 'maplibre-gl';

import type { Theme } from './theme';

/**
 * The separate source-layer geolith's newer tiles keep address points in
 * (geolith PR #28): Overture `addresses/address` and OSM `addr:housenumber`,
 * points at zoom 15 only, read from zoom 17 by the `addresses: true` option.
 */
export const ADDRESS_LAYER = 'addresses';

/**
 * The zoom where the `addresses` layer's house numbers begin.
 *
 * Those tiles carry the address points at z15 only and MapLibre overzooms
 * them; the numbers appear from 17, the street-level zoom, so a city view
 * stays clean. Protomaps' own layer started at 18.
 */
export const ADDRESS_LABEL_MINZOOM = 17;

/**
 * The source-layer the default style reads house numbers from: the Protomaps
 * `buildings` layer (`kind = address`, `addr_housenumber`), one of the live
 * planet tiles' source-layers.
 */
const BUILDINGS_LAYER = 'buildings';

/** The zoom where the `buildings` house numbers begin (0.4.0's and Protomaps' own). */
const BUILDINGS_MINZOOM = 18;

/**
 * The house address label: Protomaps' `address_label` layer drawn in the
 * theme's house-number ink (`theme.addressInk`).
 *
 * One definition for every base. By default it reads `buildings` from zoom 18,
 * exactly as the Protomaps style and this package's 0.4.0 did. With
 * `addresses: true` it reads the separate `addresses` source-layer from zoom
 * 17; that mode needs tiles that carry the layer (geolith planet tiles built
 * after PR #28) — a tile without it draws no house number at all. Never both:
 * the one layer changes which source-layer it reads, so numbers are not
 * doubled in either mode.
 *
 * The layer keeps its place in the stack (above the buildings, below the
 * water, road, point-of-interest and place labels, so a house number never
 * displaces a name), its font stack, size and halo (`address_label_halo` of
 * the base's flavour) and its house-number read. Collision is MapLibre's
 * default, so a crowded block thins out to fewer numbers rather than piling
 * up.
 */
export function addressLabels(
  layers: readonly LayerSpecification[],
  theme: Theme,
  addresses = false,
): LayerSpecification[] {
  return layers.map((layer) =>
    layer.type === 'symbol' && layer.id === 'address_label'
      ? {
          ...layer,
          'source-layer': addresses ? ADDRESS_LAYER : BUILDINGS_LAYER,
          minzoom: addresses ? ADDRESS_LABEL_MINZOOM : BUILDINGS_MINZOOM,
          paint: { ...layer.paint, 'text-color': theme.addressInk },
        }
      : layer,
  );
}
