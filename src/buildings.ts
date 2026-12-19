import type {
  ExpressionSpecification,
  FillExtrusionLayerSpecification,
  FillLayerSpecification,
  LayerSpecification,
} from 'maplibre-gl';

/** What a building with no `height` rises to, in metres: the renderer's default. */
const DEFAULT_HEIGHT = 8;

/**
 * The house buildings drawn in three dimensions.
 *
 * The flat `buildings` fill layer becomes a `fill-extrusion` layer in the same
 * place in the stack, so it stays below the country line: the tile's own
 * `height` (metres) lifts it and `min_height` grounds it, in the colour the
 * flat layer drew. A building the tiles give no height is 8 m high. Every
 * other layer is left as it was.
 */
export function buildings3d(
  layers: readonly LayerSpecification[],
): LayerSpecification[] {
  return layers.map((layer) =>
    layer.type === 'fill' && layer['source-layer'] === 'buildings'
      ? extruded(layer)
      : layer,
  );
}

/** One flat buildings layer, as the same layer in three dimensions. */
function extruded(
  layer: FillLayerSpecification,
): FillExtrusionLayerSpecification {
  return {
    id: layer.id,
    type: 'fill-extrusion',
    source: layer.source,
    'source-layer': layer['source-layer'],
    ...(layer.filter === undefined ? {} : { filter: layer.filter }),
    ...(layer.minzoom === undefined ? {} : { minzoom: layer.minzoom }),
    ...(layer.maxzoom === undefined ? {} : { maxzoom: layer.maxzoom }),
    ...(layer.metadata === undefined ? {} : { metadata: layer.metadata }),
    paint: {
      'fill-extrusion-color': layer.paint?.['fill-color'] ?? '#888888',
      'fill-extrusion-height': [
        'coalesce',
        ['get', 'height'],
        DEFAULT_HEIGHT,
      ] as ExpressionSpecification,
      'fill-extrusion-base': [
        'coalesce',
        ['get', 'min_height'],
        0,
      ] as ExpressionSpecification,
      'fill-extrusion-opacity': 1,
      'fill-extrusion-vertical-gradient': true,
    },
  };
}
