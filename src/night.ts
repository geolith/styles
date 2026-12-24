import type { Flavor } from '@protomaps/basemaps';
import type { ExpressionSpecification, LayerSpecification } from 'maplibre-gl';

import { scaleWidth } from './density';

/**
 * The night look's ground, one colour per Protomaps flavour key.
 *
 * A dark map that reads at night is not a dark map made darker. The land is a
 * calm slate blue, never black; the roads are *darker* than the land, so the
 * network is a dark channel cut into it; the buildings are a little *lighter*
 * than the land, so they sit under the roads in attention. The classes are
 * kept close in tone (low contrast between grounds) and the text is kept far
 * from them (high contrast for names). `tests/night.test.ts` measures every
 * ratio quoted here against the compiled style.
 *
 * | Class          | Colour    | Against the land |
 * | -------------- | --------- | ---------------- |
 * | land           | `#363f56` | 1.00             |
 * | building roof  | `#474c67` | 1.25             |
 * | ocean          | `#18235f` | 1.39             |
 * | city water     | `#1d2552` | 1.39             |
 * | park           | `#244638` | 1.00             |
 * | minor street   | `#1e2330` | 1.50             |
 * | main road      | `#171a25` | 1.65             |
 * | highway        | `#0f1118` | 1.80             |
 *
 * Water is the one ground that is darker than the land at every zoom, and it
 * never gets louder than the ocean: the ramp from the ocean to the city ends on
 * a navy with less chroma and the same lightness. A park is as light as the
 * land and differs by hue, so a minor street keeps 1.5 against it too.
 */
const LAND = '#363f56';
/** The ocean and every large water: a deep navy, darker than the land, the calmest area of a world view. */
const WATER = '#18235f';
/** Water in a city: the ocean's lightness with less chroma; the water layers blend to it between zoom 6 and 12. */
const CITY_WATER = '#1d2552';
const ROOF = '#474c67';
const PARK = '#244638';
/** Woods: a shade under the park, still 1.4 or more against a minor street. */
const WOOD = '#224333';
const FIELD = '#285c37';
const MINOR = '#1e2330';
const MAJOR = '#171a25';
const HIGHWAY = '#0f1118';
/** The edge of a road: the land colour, so a road is cut cleanly out of whatever it crosses. */
const EDGE = LAND;
/** A tunnel is a road under the ground: lighter than a surface road, still darker than the land. */
const TUNNEL = '#272d3e';

export const NIGHT_FLAVOUR: Flavor = {
  background: WATER,
  earth: LAND,
  park_a: PARK,
  park_b: PARK,
  hospital: '#4a4461',
  industrial: '#30384c',
  school: '#3d4561',
  wood_a: WOOD,
  wood_b: WOOD,
  pedestrian: '#3d445d',
  scrub_a: '#2a4c46',
  scrub_b: '#2a4c46',
  glacier: '#404960',
  sand: '#3e4355',
  beach: '#41455a',
  aerodrome: '#2f364b',
  runway: '#1c202c',
  water: WATER,
  zoo: '#27483f',
  military: '#323850',

  tunnel_other_casing: EDGE,
  tunnel_minor_casing: EDGE,
  tunnel_link_casing: EDGE,
  tunnel_major_casing: EDGE,
  tunnel_highway_casing: EDGE,
  tunnel_other: TUNNEL,
  tunnel_minor: TUNNEL,
  tunnel_link: TUNNEL,
  tunnel_major: TUNNEL,
  tunnel_highway: TUNNEL,

  pier: '#414b66',
  buildings: ROOF,

  minor_service_casing: EDGE,
  minor_casing: EDGE,
  link_casing: EDGE,
  major_casing_late: EDGE,
  highway_casing_late: EDGE,
  other: MINOR,
  minor_service: MINOR,
  minor_a: MINOR,
  minor_b: MINOR,
  link: MAJOR,
  major_casing_early: EDGE,
  major: MAJOR,
  highway_casing_early: EDGE,
  highway: HIGHWAY,

  railway: '#080a10',
  boundaries: '#5d6a94',

  bridges_other_casing: EDGE,
  bridges_minor_casing: EDGE,
  bridges_link_casing: EDGE,
  bridges_major_casing: EDGE,
  bridges_highway_casing: EDGE,
  bridges_other: MINOR,
  bridges_minor: MINOR,
  bridges_link: MAJOR,
  bridges_major: MAJOR,
  bridges_highway: HIGHWAY,

  roads_label_minor: '#e9ecf6',
  roads_label_minor_halo: MINOR,
  roads_label_major: '#f4f6fb',
  roads_label_major_halo: MAJOR,
  ocean_label: '#a3b5f1',
  subplace_label: '#f4f6fb',
  subplace_label_halo: '#1a2030',
  city_label: '#f4f6fb',
  city_label_halo: '#1a2030',
  state_label: '#b4c0e0',
  state_label_halo: '#1a2030',
  country_label: '#d2d9ef',

  address_label: '#c3cbe3',
  address_label_halo: '#1a2030',

  regular: 'Noto Sans Regular',
  bold: 'Noto Sans Medium',
  italic: 'Noto Sans Italic',

  // The class colours of a point of interest, lightened for the dark ground
  // (a name needs 4.5:1 against the land and the roof). The sprite carries the
  // badge; these are the names' colours.
  pois: {
    tangerine: '#f5b36b', // food and drink
    blue: '#ecca62', // shops
    red: '#f9b1b1', // health (the tiles' poi kinds hold none yet)
    pink: '#f7b0cd', // culture
    green: '#9bd988', // parks and nature
    lapis: '#b2c4f8', // transport
    slategray: '#b9c1d6', // civic
    turquoise: '#a2d4ee', // anything else
  },

  landcover: {
    grassland: '#37455a',
    barren: '#3b4054',
    urban_area: '#3b4158',
    farmland: '#37455a',
    glacier: '#404960',
    scrub: '#364456',
    forest: '#324858',
  },
};

/** Ink of the second line of a place name, the one in the place's own script. */
const LOCAL_INK = '#d0dbf8';

/** The ink of every point of interest's halo: darker than the land, so a name stays crisp. */
const POI_HALO = '#171c2b';

/**
 * How much wider the night look draws each road class than the Protomaps
 * widths: roads differ by width first and by tone second, and a street a few
 * pixels wide has to survive the tilt of a 3D view. The first match wins.
 */
const ROAD_GROWTH: readonly (readonly [RegExp, number])[] = [
  [/minor_service/, 1.4],
  [/minor/, 1.5],
  [/major/, 1.6],
  [/highway/, 1.5],
  [/link/, 1.3],
  [/other/, 1.3],
];

/** A road layer's width factor, or `null` for a layer that is not a road class. */
function growthOf(id: string): number | null {
  if (!id.startsWith('roads_')) return null;
  for (const [pattern, factor] of ROAD_GROWTH)
    if (pattern.test(id)) return factor;
  return null;
}

/** Whether `node` is a MapLibre expression array that starts with `head`. */
function isCall(node: unknown, head: string): node is unknown[] {
  return Array.isArray(node) && node[0] === head;
}

/**
 * A text field with the colour of its local-script lines set.
 *
 * The Protomaps place label is a `format` expression: the chosen name, a
 * newline, and the place's own name, whose section carries a `text-font` of its
 * own. That section, and only that one, takes `ink`, so the Devanagari line of
 * "BANER / बाणेर" is a soft blue-white under the white name.
 */
function withLocalInk(node: unknown, ink: string): unknown {
  if (!Array.isArray(node)) return node;
  if (isCall(node, 'format')) {
    return node.map((part, index) => {
      if (
        index > 0 &&
        index % 2 === 0 &&
        typeof part === 'object' &&
        part !== null &&
        !Array.isArray(part) &&
        'text-font' in part
      )
        return { ...part, 'text-color': ink };
      return withLocalInk(part, ink);
    });
  }
  return node.map((part) => withLocalInk(part, ink));
}

/** The colour of water at a zoom: the ocean's navy in a world view, the city's blue close in. */
const waterByZoom: ExpressionSpecification = [
  'interpolate',
  ['linear'],
  ['zoom'],
  6,
  WATER,
  12,
  CITY_WATER,
];

/** A layer with some layout and paint properties replaced. */
function patch(
  layer: LayerSpecification,
  layout: Readonly<Record<string, unknown>>,
  paint: Readonly<Record<string, unknown>> = {},
): LayerSpecification {
  return {
    ...layer,
    layout: { ...layer.layout, ...layout },
    paint: { ...layer.paint, ...paint },
  } as LayerSpecification;
}

/** The width scaled by `factor`, or the width itself where it cannot be rebuilt. */
function grown(width: unknown, factor: number): unknown {
  return scaleWidth(width, factor) ?? width;
}

/**
 * The layers of the night look: the Protomaps layers over {@link NIGHT_FLAVOUR}
 * with the paint and layout a colour alone cannot say.
 *
 * What it changes, and nothing else:
 * - buildings are opaque, so the roof is exactly the colour named, not a blend;
 * - every road class is wider, and its casing grows with it;
 * - place, road and water names are uppercase or spaced the way a night map
 *   writes them, and the local-script line of a place name has its own ink;
 * - a point of interest's name has a dark halo.
 *
 * India's boundary layers are untouched: the theme recolours the country line
 * and nothing in this function reads a boundary layer.
 */
export function nightLayers(
  layers: readonly LayerSpecification[],
): LayerSpecification[] {
  return layers.map(nightLayer);
}

/** One layer of the night look. */
function nightLayer(layer: LayerSpecification): LayerSpecification {
  const factor = growthOf(layer.id);
  if (factor !== null && layer.type === 'line') {
    const paint = layer.paint ?? {};
    const key = 'line-gap-width' in paint ? 'line-gap-width' : 'line-width';
    return {
      ...layer,
      paint: { ...paint, [key]: grown(paint[key], factor) },
    } as LayerSpecification;
  }
  switch (layer.id) {
    case 'buildings':
      return patch(layer, {}, { 'fill-opacity': 1 });
    case 'water':
      return patch(layer, {}, { 'fill-color': waterByZoom });
    case 'water_river':
    case 'water_stream':
      return patch(layer, {}, { 'line-color': waterByZoom });
    case 'landuse_urban_green':
      return patch(layer, {}, { 'fill-color': FIELD, 'fill-opacity': 1 });
    case 'roads_labels_minor':
    case 'roads_labels_major':
      return patch(
        layer,
        {
          'text-transform': 'uppercase',
          'text-letter-spacing': 0.1,
          'text-size': 11,
        },
        { 'text-halo-width': 2 },
      );
    case 'places_subplace':
      return patch(
        withLocalField(layer),
        {
          'text-font': ['Noto Sans Medium'],
          'text-letter-spacing': 0.2,
          'text-max-width': 8,
          'text-size': [
            'interpolate',
            ['exponential', 1.2],
            ['zoom'],
            11,
            9,
            14,
            16,
            18,
            26,
          ] as ExpressionSpecification,
        },
        { 'text-halo-width': 1.6 },
      );
    case 'places_locality_spot':
      // The night look draws a town and a suburb in one ink; a spot takes the
      // paler ink of the local-script line, so it stays the quietest name.
      return patch(
        withLocalField(layer),
        {},
        { 'text-color': LOCAL_INK, 'text-halo-width': 1.4 },
      );
    case 'places_locality':
    case 'places_region':
      return patch(
        withLocalField(layer),
        layer.id === 'places_region' ? { 'text-letter-spacing': 0.14 } : {},
        { 'text-halo-width': 1.4 },
      );
    case 'places_country':
      return patch(
        layer,
        { 'text-letter-spacing': 0.08 },
        { 'text-halo-width': 1.4 },
      );
    case 'water_label_ocean':
      return patch(layer, { 'text-letter-spacing': 0.2 });
    case 'pois':
      return patch(
        layer,
        {
          'text-size': [
            'interpolate',
            ['linear'],
            ['zoom'],
            15,
            11,
            19,
            15,
          ] as ExpressionSpecification,
        },
        { 'text-halo-color': POI_HALO, 'text-halo-width': 1.4 },
      );
    default:
      return layer;
  }
}

/** The layer with the local-script lines of its text field in {@link LOCAL_INK}. */
function withLocalField(layer: LayerSpecification): LayerSpecification {
  if (layer.type !== 'symbol') return layer;
  const field = layer.layout?.['text-field'];
  if (field === undefined) return layer;
  return {
    ...layer,
    layout: { ...layer.layout, 'text-field': withLocalInk(field, LOCAL_INK) },
  } as LayerSpecification;
}
