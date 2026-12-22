import type { ExpressionSpecification, LayerSpecification } from 'maplibre-gl';

import { MIN_LABEL_CONTRAST, channels, contrast, mix } from './contrast';
import type { Theme } from './theme';

/** The ground a name with no halo sits on in a dark base: the house background. */
const DARK_GROUND = '#191B1F';

/** Every `#rrggbb` colour inside an ink, an expression's own colours included. */
function coloursOf(node: unknown, out: string[] = []): string[] {
  if (typeof node === 'string') {
    if (channels(node) !== null) out.push(node);
  } else if (Array.isArray(node)) {
    for (const part of node) coloursOf(part, out);
  } else if (node !== null && typeof node === 'object') {
    for (const part of Object.values(node)) coloursOf(part, out);
  }
  return out;
}

/** The same ink with every colour mixed `amount` of the way to white. */
function towardWhite(node: unknown, amount: number): unknown {
  if (typeof node === 'string')
    return channels(node) === null ? node : mix('#ffffff', node, amount);
  if (Array.isArray(node)) return node.map((part) => towardWhite(part, amount));
  if (node !== null && typeof node === 'object')
    return Object.fromEntries(
      Object.entries(node).map(([key, part]) => [
        key,
        towardWhite(part, amount),
      ]),
    );
  return node;
}

/**
 * Every name's ink lifted until it reads on the ground beside it, for a dark
 * base: its halo when it has one, the background when it has not. The dark
 * flavour's own inks measure 1.5 to 3.8:1 there, hard to read on a dark ground.
 *
 * One lift for the whole style, not one per name: mixing every ink toward white
 * by the same amount keeps their order, so a country name stays brighter than a
 * suburb and a city name brighter than a street (a per-name lift to the same
 * floor flattened them). Colours inside an expression take the same lift.
 */
export function readableLabels(
  layers: readonly LayerSpecification[],
): LayerSpecification[] {
  const read = (layer: LayerSpecification) => {
    if (layer.type !== 'symbol') return null;
    const ink = layer.paint?.['text-color'];
    if (ink === undefined) return null;
    const halo = layer.paint?.['text-halo-color'];
    return {
      ink,
      ground: typeof halo === 'string' ? halo : DARK_GROUND,
    };
  };
  const reads = (layer: LayerSpecification, amount: number): boolean => {
    const one = read(layer);
    if (one === null) return true;
    return coloursOf(towardWhite(one.ink, amount)).every(
      (colour) => (contrast(colour, one.ground) ?? 0) >= MIN_LABEL_CONTRAST,
    );
  };
  let amount = 0;
  while (amount < 1 && !layers.every((layer) => reads(layer, amount)))
    amount = Math.min(1, amount + 1 / 32);
  return layers.map((layer) => {
    const one = read(layer);
    if (one === null) return layer;
    const lifted = towardWhite(one.ink, amount);
    if (JSON.stringify(lifted) === JSON.stringify(one.ink)) return layer;
    return {
      ...layer,
      paint: { ...layer.paint, 'text-color': lifted },
    } as LayerSpecification;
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
