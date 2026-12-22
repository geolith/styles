import { validateStyleMin } from '@maplibre/maplibre-gl-style-spec';
import type { LayerSpecification, StyleSpecification } from 'maplibre-gl';

import { MIN_LABEL_CONTRAST, contrast } from './contrast';
import { flavourFor } from './flavours';
import {
  colourValues,
  composite,
  opacityRange,
  parseColour,
  ratio,
  toHex,
  type Rgba,
} from './paint-colours';
import { INDIA_BOX } from './india';
import { LANGUAGE_CODES } from './language';
import type { BaseName, StyleRecord } from './record';
import { BASES, SCHEMA_VERSION } from './record';
import { buildStyle, houseRecord, themeFor } from './style';
import { PRODUCTION_TILEJSON, type TileSourceOptions } from './source';

/** What a check found. */
export interface Problem {
  /** The check that refused: `schema`, `india`, `contrast`, `hosts`, `size`, `keys`. */
  readonly check: string;
  readonly message: string;
}

/** The result of a validation: what is wrong, and the style it checked. */
export interface Validation {
  readonly ok: boolean;
  readonly problems: readonly Problem[];
  /**
   * The compiled style this run checked — the exact document to serve. A caller
   * compiles once: what it stores is what was measured.
   */
  readonly style?: StyleSpecification;
}

/** The hosts a published style may name: geolith's own API and site. */
export const ALLOWED_HOSTS: readonly string[] = [
  'https://api.geolith.app',
  'https://geolith.app',
];

/**
 * The UTF-8 size of a string. `TextEncoder` is in browsers, Workers and Node
 * alike; `Buffer` is Node's alone, and `validate` runs in the console's page.
 */
function byteLength(text: string): number {
  return new TextEncoder().encode(text).length;
}

/** The largest a compiled style may be. */
export const MAX_STYLE_BYTES = 200 * 1024;

/** The largest a record may be: it is a few dozen values, not a style document. */
export const MAX_RECORD_BYTES = 8 * 1024;

/** The contrast a label needs against its halo. */
export { MIN_LABEL_CONTRAST } from './contrast';

/** The contrast a country line needs against every ground it can cross. */
export const MIN_COUNTRY_LINE_CONTRAST = 3;

/**
 * The ratio at which water is not the land colour.
 *
 * A floor, not a design rule: the house light ground measures 1.166 (the
 * Protomaps water `#80deea` on earth `#e2dfda`), because water reads as water
 * by hue — cyan against cream — not by luminance. What this catches is the
 * record that makes water the land colour, which draws no coastline at all.
 */
export const MIN_WATER_CONTRAST = 1.1;

/** The country line's house width at one zoom. */
export function houseWidthAt(zoom: number): number {
  const stops: [number, number][] = [
    [0, 0.8],
    [6, 1.2],
    [10, 1.8],
  ];
  for (let index = 1; index < stops.length; index += 1) {
    const [leftZoom, leftValue] = stops[index - 1] ?? [0, 0];
    const [rightZoom, rightValue] = stops[index] ?? [0, 0];
    if (zoom <= rightZoom) {
      const span = rightZoom - leftZoom;
      const fraction = span === 0 ? 0 : (zoom - leftZoom) / span;
      return leftValue + fraction * (rightValue - leftValue);
    }
  }
  return stops[stops.length - 1]?.[1] ?? 0;
}

/**
 * A width expression at one zoom, or `null` when it cannot be read.
 *
 * The house ramp is a linear `interpolate` on the zoom, and a record cannot
 * name a width at all — but the check reads the compiled paint, so it must be
 * able to read a number and a linear interpolation, and refuse anything else
 * rather than assume it is wide enough.
 */
export function widthAt(width: unknown, zoom: number): number | null {
  if (typeof width === 'number') return width;
  if (!Array.isArray(width)) return null;
  const [operator, curve, input, ...rest] = width as unknown[];
  // Only a linear interpolation on the zoom is read: an exponential curve is a
  // shape this package never compiles, and refusing it is safer than assuming
  // its width.
  if (operator !== 'interpolate') return null;
  if (JSON.stringify(input) !== JSON.stringify(['zoom'])) return null;
  if (!Array.isArray(curve) || curve[0] !== 'linear') return null;
  const stops: [number, number][] = [];
  for (let index = 0; index + 1 < rest.length; index += 2) {
    const stop = rest[index];
    const value = rest[index + 1];
    if (typeof stop !== 'number' || typeof value !== 'number') return null;
    stops.push([stop, value]);
  }
  if (stops.length < 2) return null;
  for (let index = 1; index < stops.length; index += 1) {
    const [leftZoom, leftValue] = stops[index - 1] ?? [0, 0];
    const [rightZoom, rightValue] = stops[index] ?? [0, 0];
    if (zoom <= rightZoom) {
      const span = rightZoom - leftZoom;
      const fraction = span === 0 ? 0 : (zoom - leftZoom) / span;
      return leftValue + fraction * (rightValue - leftValue);
    }
  }
  return stops[stops.length - 1]?.[1] ?? null;
}

const HEX = /^#[0-9a-fA-F]{6}$/;

/** Whether `value` is a plain object. */
function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * The record against its own schema, and against its size.
 *
 * This is {@link styleRecordSchema} written out, and the test
 * `tests/security.test.ts` walks the schema's own constraints to prove no
 * constraint is believed but unenforced: an unknown field, an enum outside its
 * list, a colour that is not `#rrggbb`, a name long enough to be a document —
 * each is refused here or the test fails.
 */
export function checkSchema(record: unknown): Problem[] {
  const problems: Problem[] = [];
  const refuse = (message: string) =>
    problems.push({ check: 'schema', message });
  if (!isObject(record)) {
    refuse('the record is not an object');
    return problems;
  }
  const size = byteLength(JSON.stringify(record));
  if (size > MAX_RECORD_BYTES)
    refuse(
      `the record is ${Math.round(size / 1024)} KB (limit ${MAX_RECORD_BYTES / 1024} KB)`,
    );
  const known = new Set([
    'schemaVersion',
    'base',
    'flavour',
    'theme',
    'lang',
    'labels',
    'labelNames',
    'density',
    'roadWeight',
    'buildings',
    'name',
    'description',
  ]);
  for (const key of Object.keys(record))
    if (!known.has(key)) refuse(`unknown field "${key}"`);
  const version = record['schemaVersion'];
  if (typeof version !== 'number' || !Number.isInteger(version))
    refuse('schemaVersion must be an integer');
  else if (version < 1 || version > SCHEMA_VERSION)
    refuse(`schemaVersion must be 1 to ${SCHEMA_VERSION}`);
  const base = record['base'];
  if (!BASES.includes(base as BaseName))
    refuse(`base must be one of ${BASES.join(', ')}`);
  const lang = record['lang'];
  if (
    typeof lang !== 'undefined' &&
    (typeof lang !== 'string' || !LANGUAGE_CODES.includes(lang))
  )
    refuse(
      `lang must be one of the 50 codes the tiles carry, not "${typeof lang === 'string' ? lang : typeof lang}"`,
    );
  const labels = record['labels'];
  if (labels !== undefined && labels !== 'tile' && labels !== 'english')
    refuse('labels must be "tile" or "english"');
  const labelNames = record['labelNames'];
  if (
    labelNames !== undefined &&
    labelNames !== 'single' &&
    labelNames !== 'with-local'
  )
    refuse('labelNames must be "single" or "with-local"');
  const weight = record['roadWeight'];
  if (
    typeof weight !== 'undefined' &&
    (typeof weight !== 'string' || !['thin', 'normal', 'bold'].includes(weight))
  )
    refuse('roadWeight must be thin, normal or bold');
  const buildings = record['buildings'];
  if (buildings !== undefined && buildings !== 'flat' && buildings !== '3d')
    refuse('buildings must be "flat" or "3d"');
  const name = record['name'];
  if (name !== undefined && typeof name !== 'string')
    refuse('name must be text');
  else if (typeof name === 'string' && (name.length < 1 || name.length > 80))
    refuse('name must be 1 to 80 characters');
  const description = record['description'];
  if (description !== undefined && typeof description !== 'string')
    refuse('description must be text');
  else if (typeof description === 'string' && description.length > 280)
    refuse('description must be at most 280 characters');

  const flavour = record['flavour'];
  if (flavour !== undefined) {
    if (!isObject(flavour)) refuse('flavour must be an object of colours');
    else {
      const keys = new Set(
        Object.keys(
          flavourFor(
            BASES.includes(base as BaseName) ? (base as BaseName) : 'light',
          ),
        ),
      );
      for (const [key, value] of Object.entries(flavour)) {
        if (!keys.has(key))
          refuse(`flavour key "${key}" is not a colour of the base flavour`);
        if (typeof value !== 'string' || !HEX.test(value))
          refuse(`flavour.${key} must be a #rrggbb colour`);
      }
    }
  }

  const theme = record['theme'];
  if (theme !== undefined) {
    if (!isObject(theme)) refuse('theme must be an object');
    else {
      for (const key of Object.keys(theme))
        if (!['countryInk', 'oceanInk', 'halo', 'countryLine'].includes(key))
          refuse(`unknown theme field "${key}"`);
      for (const key of ['countryInk', 'oceanInk', 'halo']) {
        const value = theme[key];
        if (
          value !== undefined &&
          (typeof value !== 'string' || !HEX.test(value))
        )
          refuse(`theme.${key} must be a #rrggbb colour`);
      }
      const line = theme['countryLine'];
      if (line !== undefined && line !== null) {
        if (!isObject(line))
          refuse('theme.countryLine must be an object or null');
        else {
          // A record names a colour. The width and the opacity are the house
          // ramp's, so a field that tries to set one is refused, not ignored.
          for (const key of Object.keys(line))
            if (key !== 'color')
              refuse(
                `theme.countryLine.${key} is not a record field: the country line carries a colour`,
              );
          if (typeof line['color'] !== 'string' || !HEX.test(line['color']))
            refuse('theme.countryLine.color must be a #rrggbb colour');
        }
      }
    }
  }

  const density = record['density'];
  if (density !== undefined) {
    if (!isObject(density)) refuse('density must be an object');
    else {
      for (const key of Object.keys(density))
        if (!['pois', 'labels'].includes(key))
          refuse(`unknown density field "${key}"`);
      const pois = density['pois'];
      if (
        typeof pois !== 'undefined' &&
        (typeof pois !== 'string' || !['none', 'few', 'all'].includes(pois))
      )
        refuse('density.pois must be none, few or all');
      const labelDensity = density['labels'];
      if (
        typeof labelDensity !== 'undefined' &&
        (typeof labelDensity !== 'string' ||
          !['low', 'normal', 'high'].includes(labelDensity))
      )
        refuse('density.labels must be low, normal or high');
    }
  }
  return problems;
}

/** Whether a boundary line layer carries the India filter. */
function carriesIndiaFilter(layer: LayerSpecification): boolean {
  const filter = JSON.stringify(
    layer.type === 'line' ? (layer.filter ?? null) : null,
  );
  return (
    filter.includes(JSON.stringify(['within', INDIA_BOX])) &&
    filter.includes('"disputed"') &&
    filter.includes('"disputed_by"') &&
    filter.includes('"claimed_by"')
  );
}

/** The border properties that decide whether India's line is legible. */
const BORDER_PROPERTIES = [
  'line-width',
  'line-opacity',
  'line-blur',
  'line-gap-width',
  'line-offset',
  'line-dasharray',
  'line-translate',
  'line-translate-anchor',
  'line-pattern',
  'line-gradient',
  'line-cap',
  'line-join',
  'line-miter-limit',
  'line-round-limit',
  'line-sort-key',
] as const;

/** The border layout properties that decide whether it is drawn at all. */
const BORDER_LAYOUT = ['visibility'] as const;

/** The largest set of grounds a check will composite before refusing. */
const MAX_GROUNDS = 64;

/**
 * The ground colours under the border: every fill below it, composited over
 * the stack beneath, layer by layer.
 *
 * A fill that picks its colour with `match`, `case` or `interpolate` has more
 * than one colour, and one that paints at 70% has no single colour at all — it
 * is its colour over the layer beneath. So each fill in turn multiplies the
 * grounds it may sit on, and the check compares the line against **all** of
 * them. A paint whose colours cannot be enumerated returns `null`, which
 * refuses the record: a check that cannot see a colour must not pass it.
 */
function groundsUnderBorder(
  layers: readonly LayerSpecification[],
  borderIndex: number,
): Rgba[] | null {
  // The ground the stack starts on: the background layer, or white.
  let background: Rgba = { r: 255, g: 255, b: 255, a: 1 };
  const grounds: Rgba[] = [];
  const add = (color: Rgba) => {
    const hex = toHex(color);
    if (!grounds.some((one) => toHex(one) === hex)) grounds.push(color);
  };
  for (const layer of layers.slice(0, borderIndex)) {
    if (layer.type === 'background') {
      const colors = colourValues(layer.paint?.['background-color']);
      if (colors === null) return null;
      if (colors[0] !== undefined) {
        background = { ...colors[0], a: 1 };
        add(background);
      }
      continue;
    }
    if (layer.type !== 'fill') continue;
    const paint = layer.paint ?? {};
    const colors = colourValues(paint['fill-color']);
    const outline = colourValues(paint['fill-outline-color']);
    if (colors === null || outline === null) return null;
    const opacity = opacityRange(paint['fill-opacity']);
    if (opacity === null) return null;
    const top = Math.min(1, Math.max(0, opacity));
    for (const color of [...colors, ...outline]) {
      const full = { ...color, a: 1 };
      // Opaque, the fill is its own colour wherever it sits.
      add(full);
      // At less than full opacity it is its colour over what is beneath: the
      // two ends of that blend, and the middle of it, are all in the set.
      for (const alpha of [top, top / 2])
        add(composite(full, background, alpha));
    }
  }
  if (grounds.length === 0) add(background);
  // A stack with more grounds than this is one this check will not claim to
  // have verified.
  return grounds.length > MAX_GROUNDS ? null : grounds;
}

/**
 * The record's India rules, read off the compiled style.
 *
 * Every line layer on the `boundaries` source-layer must carry the claim
 * filter; the country line must be the house line — same width, opacity, dash,
 * blur, offset, zoom range and filter, compared property by property against a
 * reference compiled from the base with no user input — and its colour must
 * stand at the house minimum against **every** ground it can cross. Nothing
 * that could cover it may be drawn above it. A record that fails any of these
 * is refused: the rule is legal and cartographic, not aesthetic.
 */
export function checkIndia(
  style: StyleSpecification,
  record: StyleRecord,
): Problem[] {
  const problems: Problem[] = [];
  const layers = style.layers;
  const boundaryLines = layers.filter(
    (layer) => layer.type === 'line' && layer['source-layer'] === 'boundaries',
  );
  if (boundaryLines.length === 0)
    problems.push({
      check: 'india',
      message: 'the style draws no boundary line at all',
    });
  for (const layer of boundaryLines)
    if (!carriesIndiaFilter(layer))
      problems.push({
        check: 'india',
        message: `boundary layer "${layer.id}" does not hide another claimant's line inside India`,
      });
  const borderIndex = layers.findIndex(
    (layer) => layer.id === 'boundaries_country',
  );
  const country =
    borderIndex === -1
      ? undefined
      : (layers[borderIndex] as LayerSpecification);
  if (country === undefined || country.type !== 'line') {
    problems.push({
      check: 'india',
      message: 'the style draws no country line',
    });
    return problems;
  }
  const paint = country.paint ?? {};
  const opacity = paint['line-opacity'];
  if (opacity !== undefined && opacity !== 1)
    problems.push({
      check: 'india',
      message: 'the country line is not drawn at full opacity',
    });
  for (const zoom of [0, 6, 10]) {
    const width = widthAt(paint['line-width'], zoom);
    const house = houseWidthAt(zoom);
    if (width === null)
      problems.push({
        check: 'india',
        message: `the country line's width cannot be read at zoom ${zoom}`,
      });
    else if (width < house - 1e-6)
      problems.push({
        check: 'india',
        message: `the country line is ${width.toFixed(2)} px at zoom ${zoom} (the house ramp is ${house.toFixed(2)} px)`,
      });
  }
  // The reference: the same base, compiled with no user input at all. Every
  // property that decides legibility must match it exactly, so a field added
  // later cannot open a new path to a thin or invisible border.
  const reference = buildStyle(houseRecord(record.base), {
    source: { tilejson: PRODUCTION_TILEJSON },
  });
  const houseCountry = reference.layers.find(
    (layer) => layer.id === 'boundaries_country',
  );
  if (houseCountry?.type !== 'line') {
    problems.push({
      check: 'india',
      message: 'the house reference has no country line',
    });
    return problems;
  }
  const housePaint = houseCountry.paint ?? {};
  // `line-cap`, `line-join` and the sort key live in `layout`, not `paint`; a
  // record cannot set either, so the comparison reads them where they are.
  const minePaint = paint as Record<string, unknown>;
  const housePaintAll = housePaint as unknown as Record<string, unknown>;
  const mineLayout = (country.layout ?? {}) as Record<string, unknown>;
  const houseLayout = (houseCountry.layout ?? {}) as Record<string, unknown>;
  for (const property of BORDER_PROPERTIES) {
    const mine = JSON.stringify(minePaint[property] ?? mineLayout[property]);
    const house = JSON.stringify(
      housePaintAll[property] ?? houseLayout[property],
    );
    if (mine !== house)
      problems.push({
        check: 'india',
        message: `the country line's ${property} is ${mine}, not the house ${house}`,
      });
  }
  for (const property of BORDER_LAYOUT) {
    const mine = JSON.stringify(country.layout?.[property]);
    const house = JSON.stringify(houseCountry.layout?.[property]);
    if (mine !== house)
      problems.push({
        check: 'india',
        message: `the country line's ${property} is ${mine}, not the house ${house}`,
      });
  }
  if (
    country.source !== houseCountry.source ||
    country['source-layer'] !== houseCountry['source-layer']
  )
    problems.push({
      check: 'india',
      message: 'the country line does not read the house source',
    });
  if (JSON.stringify(country.filter) !== JSON.stringify(houseCountry.filter))
    problems.push({
      check: 'india',
      message: "the country line's filter is not the house filter",
    });
  if (
    country.minzoom !== houseCountry.minzoom ||
    country.maxzoom !== houseCountry.maxzoom
  )
    problems.push({
      check: 'india',
      message: "the country line's zoom range is not the house range",
    });
  // Nothing that could cover the line may be drawn above it: a fill, a
  // background or a raster over India would hide it whatever its width.
  for (const layer of layers.slice(borderIndex + 1))
    if (
      layer.type === 'fill' ||
      layer.type === 'background' ||
      layer.type === 'raster' ||
      layer.type === 'fill-extrusion' ||
      layer.type === 'hillshade' ||
      layer.type === 'heatmap' ||
      layer.type === 'color-relief'
    )
      problems.push({
        check: 'india',
        message: `layer "${layer.id}" is drawn above India's border and could cover it`,
      });
  const color = paint['line-color'];
  const line = typeof color === 'string' ? parseColour(color) : null;
  if (line !== null && line.a < 1)
    problems.push({
      check: 'india',
      message: 'the country line is translucent',
    });
  else if (line === null)
    problems.push({
      check: 'india',
      message: 'the country line has no readable colour',
    });
  else {
    const grounds = groundsUnderBorder(layers, borderIndex);
    if (grounds === null)
      problems.push({
        check: 'india',
        message:
          'a fill under the border paints a colour this check cannot enumerate, so the border cannot be verified',
      });
    else
      for (const ground of grounds) {
        const value = ratio({ ...line, a: 1 }, ground);
        if (value < MIN_COUNTRY_LINE_CONTRAST)
          problems.push({
            check: 'india',
            message: `the country line is ${value.toFixed(2)}:1 against a ground under it (${toHex(ground)}, needs ${MIN_COUNTRY_LINE_CONTRAST}:1)`,
          });
      }
  }
  return problems;
}

/** The label and water contrasts of a compiled style. */
export function checkContrast(style: StyleSpecification): Problem[] {
  const problems: Problem[] = [];
  const label = style.layers.find(
    (layer) => layer.type === 'symbol' && layer.id === 'labels_country_en',
  );
  if (label?.type === 'symbol') {
    const paint = label.paint ?? {};
    const ink = paint['text-color'];
    const halo = paint['text-halo-color'];
    if (typeof ink !== 'string' || typeof halo !== 'string')
      problems.push({
        check: 'contrast',
        message: 'the English country label has no ink or no halo',
      });
    else {
      const ratio = contrast(ink, halo);
      if (ratio === null || ratio < MIN_LABEL_CONTRAST)
        problems.push({
          check: 'contrast',
          message: `label ink is ${ratio === null ? 'not a colour' : `${ratio.toFixed(2)}:1`} against its halo (needs ${MIN_LABEL_CONTRAST}:1)`,
        });
    }
  }
  const water = style.layers.find(
    (layer) => layer.type === 'fill' && layer.id === 'water',
  );
  const earth = style.layers.find(
    (layer) => layer.type === 'fill' && layer.id === 'earth',
  );
  const waterColor =
    water?.type === 'fill' ? water.paint?.['fill-color'] : undefined;
  const earthColor =
    earth?.type === 'fill' ? earth.paint?.['fill-color'] : undefined;
  if (typeof waterColor === 'string' && typeof earthColor === 'string') {
    const ratio = contrast(waterColor, earthColor);
    if (ratio === null || ratio < MIN_WATER_CONTRAST)
      problems.push({
        check: 'contrast',
        message: `water is ${ratio === null ? 'not a colour' : `${ratio.toFixed(2)}:1`} against the land (needs ${MIN_WATER_CONTRAST}:1 to read)`,
      });
  }
  return problems;
}

/** Every URL a compiled style names. */
function urlsOf(style: StyleSpecification): string[] {
  const urls: string[] = [];
  if (typeof style.glyphs === 'string') urls.push(style.glyphs);
  if (typeof style.sprite === 'string') urls.push(style.sprite);
  for (const source of Object.values(style.sources)) {
    const record = source as { url?: string; tiles?: string[] };
    if (typeof record.url === 'string') urls.push(record.url);
    for (const tile of record.tiles ?? []) urls.push(tile);
  }
  return urls;
}

/**
 * A record, compiled and checked.
 *
 * The checks run in the order a published style needs them: the record's own
 * schema and size, the compile, the MapLibre style spec, India, the contrasts,
 * the hosts, the style's size, and that no key reached the document. A caller
 * shows nothing and publishes nothing until this answers `ok`, and it serves
 * the `style` this returned — not a second compile.
 *
 * `options.source` binds the tiles the caller will serve; `assets`, `glyphs` and
 * `sprite` are the hosts a preview names, which the hosts check then accepts.
 */
export function validate(
  record: unknown,
  options: {
    readonly source?: TileSourceOptions;
    readonly assets?: string;
    readonly glyphs?: string;
    readonly sprite?: string;
  } = {},
): Validation {
  const problems: Problem[] = [...checkSchema(record)];
  if (problems.length > 0) return { ok: false, problems };
  const value = record as StyleRecord;
  const allowedHosts = [
    ...ALLOWED_HOSTS,
    ...(options.assets === undefined ? [] : [options.assets]),
  ];
  let style: StyleSpecification;
  try {
    style = buildStyle(value, {
      source: options.source ?? { tilejson: PRODUCTION_TILEJSON },
      ...(options.assets === undefined ? {} : { assets: options.assets }),
      ...(options.glyphs === undefined ? {} : { glyphs: options.glyphs }),
      ...(options.sprite === undefined ? {} : { sprite: options.sprite }),
    });
  } catch (error) {
    return {
      ok: false,
      problems: [
        {
          check: 'compile',
          message: `the record does not compile: ${(error as Error).message}`,
        },
      ],
    };
  }
  for (const error of validateStyleMin(style as never))
    problems.push({ check: 'style', message: error.message });
  // The theme's own two inks, for a record that asks for them and draws no
  // English labels: the check is the same definition either way.
  const theme = themeFor(value);
  const ink = contrast(theme.countryInk, theme.halo);
  if (ink !== null && ink < MIN_LABEL_CONTRAST)
    problems.push({
      check: 'contrast',
      message: `the theme's country ink is ${ink.toFixed(2)}:1 against its halo (needs ${MIN_LABEL_CONTRAST}:1)`,
    });
  problems.push(...checkIndia(style, value), ...checkContrast(style));
  for (const url of urlsOf(style)) {
    const allowed = allowedHosts.some((host) =>
      url.startsWith(`${host.replace(/\/$/, '')}/`),
    );
    if (!allowed)
      problems.push({
        check: 'hosts',
        message: `"${url}" is not a geolith host (a style may only name ${allowedHosts.join(' or ')})`,
      });
  }
  const size = byteLength(JSON.stringify(style));
  if (size > MAX_STYLE_BYTES)
    problems.push({
      check: 'size',
      message: `the style is ${Math.round(size / 1024)} KB (limit ${MAX_STYLE_BYTES / 1024} KB)`,
    });
  // A publishable key rides in a URL by design, so only the one the caller
  // asked for is allowed; a secret key is never in a document at all.
  const text = JSON.stringify(style)
    .split(options.source?.key ?? '\u0000')
    .join('');
  for (const prefix of ['gc_pk_', 'gc_sk_'])
    if (text.includes(prefix))
      problems.push({
        check: 'keys',
        message: `the style carries a key (${prefix}…)`,
      });
  return problems.length === 0
    ? { ok: true, problems, style }
    : { ok: false, problems, style };
}
