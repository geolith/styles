import type {
  ExpressionSpecification,
  LayerSpecification,
} from 'maplibre-gl';

import type { Theme } from './theme';

/**
 * The country line in the theme's colour, a little heavier than the flavour
 * draws it. `theme.countryLine` with no `width` keeps the flavour's own ramp.
 */
export function countryLine(
  layers: readonly LayerSpecification[],
  theme: Theme,
): LayerSpecification[] {
  const line = theme.countryLine;
  if (line === null) return [...layers];
  return layers.map((layer) =>
    layer.id === 'boundaries_country' && layer.type === 'line'
      ? {
          ...layer,
          paint: {
            ...layer.paint,
            'line-color': line.color,
            ...(line.width === undefined ? {} : { 'line-width': line.width }),
          },
        }
      : layer,
  );
}

/**
 * The five oceans in English.
 *
 * The planet tiles carry one name per water feature, and these five arrived in
 * Slovak from the source data (a style cannot ask for a name the tile does not
 * hold). The water label's own expression stays the fallback for every other
 * feature.
 */
export const OCEAN_NAMES_EN: Readonly<Record<string, string>> = {
  'Južný oceán': 'Southern Ocean',
  'Atlantický oceán': 'Atlantic Ocean',
  'Tichý oceán': 'Pacific Ocean',
  'Indický oceán': 'Indian Ocean',
  'Severný ľadový oceán': 'Arctic Ocean',
};

/** The ocean label reads English for the five oceans, the tile's own name else. */
export function englishOceans(
  layers: readonly LayerSpecification[],
): LayerSpecification[] {
  const pairs = Object.entries(OCEAN_NAMES_EN).flatMap(([from, to]) => [
    from,
    to,
  ]);
  return layers.map((layer) => {
    if (layer.id !== 'water_label_ocean' || layer.type !== 'symbol')
      return layer;
    const field = layer.layout?.['text-field'];
    if (field === undefined) return layer;
    return {
      ...layer,
      layout: {
        ...layer.layout,
        'text-field': [
          'match',
          ['get', 'name'],
          ...pairs,
          field,
        ] as unknown as ExpressionSpecification,
      },
    };
  });
}

/**
 * Zoom where lake, reservoir and river names begin.
 *
 * Fixed by the world view: at zoom 1–3 (a globe's opening) Lake Taymyr and the
 * Vilyuy Reservoir otherwise print above the country names a reader looks for;
 * at 4 a region fills the screen.
 */
export const LAKE_LABEL_MINZOOM = 4;

const WATER_LABELS = ['water_label_lakes', 'water_waterway_label'];

/** Water names wait for a regional view. */
export function laterWaterLabels(
  layers: readonly LayerSpecification[],
  minzoom: number = LAKE_LABEL_MINZOOM,
): LayerSpecification[] {
  return layers.map((layer) =>
    layer.type === 'symbol' && WATER_LABELS.includes(layer.id)
      ? { ...layer, minzoom: Math.max(layer.minzoom ?? 0, minzoom) }
      : layer,
  );
}
