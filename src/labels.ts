import type { ExpressionSpecification, LayerSpecification } from 'maplibre-gl';

import { MIN_LABEL_CONTRAST, contrast, mix } from './contrast';
import type { Theme } from './theme';

/** The ground a name with no halo sits on in a dark base: the house background. */
const DARK_GROUND = '#191B1F';

/** `ink` mixed toward white until it reads at `min` over `ground`. */
function lift(ink: string, ground: string, min: number): string {
  let best = ink;
  for (let step = 1; step <= 32; step += 1) {
    if ((contrast(best, ground) ?? 0) >= min) break;
    best = mix('#ffffff', ink, step / 32);
  }
  return best;
}

/**
 * Every name's ink lifted until it reads on the ground beside it, for a dark
 * base: its halo when it has one, the background when it has not. The dark
 * flavour's own inks measure 1.5 to 3.8:1 there, hard to read on a dark ground.
 * An ink given as an expression (a point of interest's category colours) is
 * left as it is.
 */
export function readableLabels(
  layers: readonly LayerSpecification[],
): LayerSpecification[] {
  return layers.map((layer) => {
    if (layer.type !== 'symbol') return layer;
    const ink = layer.paint?.['text-color'];
    if (typeof ink !== 'string') return layer;
    const halo = layer.paint?.['text-halo-color'];
    const ground = typeof halo === 'string' ? halo : DARK_GROUND;
    const lifted = lift(ink, ground, MIN_LABEL_CONTRAST);
    if (lifted === ink) return layer;
    return { ...layer, paint: { ...layer.paint, 'text-color': lifted } };
  });
}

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

/** Whether a text-field is the Protomaps two-line label: a name, a "\n", the local name. */
function isTwoLine(field: unknown): boolean {
  return field !== undefined && JSON.stringify(field).includes('"\\n"');
}

/**
 * Draws one name per label, for `labelNames: 'single'`.
 *
 * The Protomaps style draws a place's name in the chosen language and, under
 * it, the place's local name when its script differs. Where the chosen language
 * has no name it draws an empty first line over the local name. This keeps the
 * chosen language's name, and the local name where there is none, so a label is
 * never empty and never two lines.
 */
export function singleNames(
  all: LayerSpecification[],
  lang: string,
): LayerSpecification[] {
  return all.map((layer): LayerSpecification => {
    if (layer.type !== 'symbol') return layer;
    if (!isTwoLine(layer.layout?.['text-field'])) return layer;
    return {
      ...layer,
      layout: {
        ...layer.layout,
        'text-field': ['coalesce', ['get', `name:${lang}`], ['get', 'name']],
      },
    } as LayerSpecification;
  });
}
