import type { LayerSpecification } from 'maplibre-gl';

/**
 * The source-layer geolith's tiles keep address points in.
 *
 * Protomaps carries an address inside the `buildings` layer (`kind=address`);
 * geolith's tiles moved every address point out of `buildings` into a layer of
 * their own (geolith PR #28), read from Overture `addresses/address` and from
 * OSM `addr:housenumber`, at zoom 15 only. A style that kept reading
 * `buildings` draws no house number at all on these tiles.
 */
export const ADDRESS_LAYER = 'addresses';

/**
 * The zoom where house numbers begin.
 *
 * The tiles carry the address points at z15 only and MapLibre overzooms them;
 * the numbers appear from 17, the street-level zoom, so a city view stays
 * clean. Protomaps' own layer started at 18.
 */
export const ADDRESS_LABEL_MINZOOM = 17;

/**
 * The house address label: Protomaps' `address_label` layer pointed at the
 * `addresses` source-layer and started at zoom 17.
 *
 * One definition for every base. The layer keeps its place in the stack
 * (above the buildings, below the water, road, point-of-interest and place
 * labels, so a house number never displaces a name), its font stack, size and
 * halo, its colour tokens (`address_label` and `address_label_halo` of the
 * base's flavour) and its house-number read. Collision is MapLibre's default,
 * so a crowded block thins out to fewer numbers rather than piling up.
 */
export function addressLabels(
  layers: readonly LayerSpecification[],
): LayerSpecification[] {
  return layers.map((layer) =>
    layer.type === 'symbol' && layer.id === 'address_label'
      ? {
          ...layer,
          'source-layer': ADDRESS_LAYER,
          minzoom: ADDRESS_LABEL_MINZOOM,
        }
      : layer,
  );
}
