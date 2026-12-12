import { validateStyleMin } from '@maplibre/maplibre-gl-style-spec';
import type { LayerSpecification, StyleSpecification } from 'maplibre-gl';

import { contrast } from './contrast';
import { INDIA_BOX } from './india';
import { LANGUAGE_CODES } from './language';
import type { BaseName, StyleRecord } from './record';
import { BASES, SCHEMA_VERSION } from './record';
import { buildStyle, flavourOf, themeFor } from './style';
import { PRODUCTION_TILEJSON } from './source';

/** What a check found. `refused` is the one a caller may never override. */
export interface Problem {
  readonly check: string;
  readonly message: string;
}

/** The result of a validation: what is wrong, and what the record compiles to. */
export interface Validation {
  readonly ok: boolean;
  readonly problems: readonly Problem[];
  /** The compiled style, when the record compiled at all. */
  readonly style?: StyleSpecification;
}

/** The hosts a published style may name: geolith's own API and site. */
export const ALLOWED_HOSTS: readonly string[] = [
  'https://api.geolith.app',
  'https://geolith.app',
];

/** The largest a compiled style may be. */
export const MAX_STYLE_BYTES = 200 * 1024;

/** The contrast a label needs against its halo. */
export const MIN_LABEL_CONTRAST = 4.5;

/** The contrast a country line needs against the land. */
export const MIN_COUNTRY_LINE_CONTRAST = 3;

/** The ratio at which water is visibly not land. */
export const MIN_WATER_CONTRAST = 1.2;

const HEX = /^#[0-9a-fA-F]{6}$/;

/** Whether `value` is a plain object. */
function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * The record against its own schema: the fields, the enums, the colours.
 *
 * This is the schema of {@link styleRecordSchema}, written out. A field the
 * schema does not name is refused, not dropped, so a caller never believes it
 * saved something it did not.
 */
export function checkSchema(record: unknown): Problem[] {
  const problems: Problem[] = [];
  const refuse = (message: string) =>
    problems.push({ check: 'schema', message });
  if (!isObject(record)) {
    refuse('the record is not an object');
    return problems;
  }
  const known = new Set([
    'schemaVersion',
    'base',
    'flavour',
    'theme',
    'lang',
    'labels',
    'density',
    'roadWeight',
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
  if (!BASES.includes(record['base'] as BaseName))
    refuse(`base must be one of ${BASES.join(', ')}`);
  const lang = record['lang'];
  if (lang !== undefined && !LANGUAGE_CODES.includes(lang))
    refuse(`lang must be one of the 50 codes the tiles carry, not "${String(lang)}"`);
  const labels = record['labels'];
  if (labels !== undefined && labels !== 'tile' && labels !== 'english')
    refuse('labels must be "tile" or "english"');
  const weight = record['roadWeight'];
  if (weight !== undefined && !['thin', 'normal', 'bold'].includes(String(weight)))
    refuse('roadWeight must be thin, normal or bold');

  const flavour = record['flavour'];
  if (flavour !== undefined) {
    if (!isObject(flavour)) refuse('flavour must be an object of colours');
    else
      for (const [key, value] of Object.entries(flavour)) {
        if (!/^[a-z][a-z0-9_]*$/.test(key))
          refuse(`flavour key "${key}" is not a flavour key`);
        if (typeof value !== 'string' || !HEX.test(value))
          refuse(`flavour.${key} must be a #rrggbb colour`);
      }
  }

  const theme = record['theme'];
  if (theme !== undefined) {
    if (!isObject(theme)) refuse('theme must be an object');
    else {
      for (const key of Object.keys(theme))
        if (!['countryInk', 'oceanInk', 'halo', 'countryLine'].includes(key))
          refuse(`unknown theme field "${key}"`);
      for (const key of ['countryInk', 'oceanInk', 'halo'])
        if (theme[key] !== undefined && (typeof theme[key] !== 'string' || !HEX.test(theme[key])))
          refuse(`theme.${key} must be a #rrggbb colour`);
      const line = theme['countryLine'];
      if (line !== undefined && line !== null) {
        if (!isObject(line)) refuse('theme.countryLine must be an object or null');
        else if (typeof line['color'] !== 'string' || !HEX.test(line['color']))
          refuse('theme.countryLine.color must be a #rrggbb colour');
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
      if (density['pois'] !== undefined && !['none', 'few', 'all'].includes(String(density['pois'])))
        refuse('density.pois must be none, few or all');
      if (density['labels'] !== undefined && !['low', 'normal', 'high'].includes(String(density['labels'])))
        refuse('density.labels must be low, normal or high');
    }
  }

  for (const key of ['name', 'description'])
    if (record[key] !== undefined && typeof record[key] !== 'string')
      refuse(`${key} must be text`);
  return problems;
}

/** The three colours a contrast check needs from a compiled style. */
interface Colours {
  readonly line: string;
  readonly land: string;
  readonly water: string;
  readonly ink: string;
  readonly halo: string;
}

function coloursOf(record: StyleRecord): Colours {
  const flavour = flavourOf(record);
  const theme = themeFor(record);
  const unknown = flavour as unknown as Record<string, string>;
  return {
    line: theme.countryLine?.color ?? unknown['boundaries'] ?? '#000000',
    land: unknown['earth'] ?? '#ffffff',
    water: unknown['water'] ?? '#000000',
    ink: theme.countryInk,
    halo: theme.halo,
  };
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

/**
 * The record's India rules, on the compiled layers.
 *
 * Every line layer on the `boundaries` source-layer must carry the claim
 * filter, the country line must be drawn (a colour, full opacity and a width)
 * and it must stand out from the land. A record that fails any of these is
 * refused: there is no override, because the rule is legal, not aesthetic.
 */
export function checkIndia(
  layers: readonly LayerSpecification[],
  colours: Colours,
): Problem[] {
  const problems: Problem[] = [];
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
  const country = layers.find((layer) => layer.id === 'boundaries_country');
  if (country === undefined || country.type !== 'line')
    problems.push({
      check: 'india',
      message: 'the style draws no country line',
    });
  else {
    const paint = country.paint ?? {};
    const opacity = paint['line-opacity'];
    if (typeof opacity === 'number' && opacity < 1)
      problems.push({
        check: 'india',
        message: 'the country line is not drawn at full opacity',
      });
    if (paint['line-width'] === undefined)
      problems.push({
        check: 'india',
        message: 'the country line has no width',
      });
    const ratio = contrast(colours.line, colours.land);
    if (ratio === null || ratio < MIN_COUNTRY_LINE_CONTRAST)
      problems.push({
        check: 'india',
        message: `the country line is ${ratio === null ? 'not a colour' : `${ratio.toFixed(2)}:1`} against the land (needs ${MIN_COUNTRY_LINE_CONTRAST}:1)`,
      });
  }
  return problems;
}

/** The label and water contrasts of a record. */
export function checkContrast(colours: Colours): Problem[] {
  const problems: Problem[] = [];
  const ink = contrast(colours.ink, colours.halo);
  if (ink === null || ink < MIN_LABEL_CONTRAST)
    problems.push({
      check: 'contrast',
      message: `label ink is ${ink === null ? 'not a colour' : `${ink.toFixed(2)}:1`} against its halo (needs ${MIN_LABEL_CONTRAST}:1)`,
    });
  const water = contrast(colours.water, colours.land);
  if (water === null || water < MIN_WATER_CONTRAST)
    problems.push({
      check: 'contrast',
      message: `water is ${water === null ? 'not a colour' : `${water.toFixed(2)}:1`} against the land (needs ${MIN_WATER_CONTRAST}:1 to read)`,
    });
  return problems;
}

/** Every URL a compiled style names, in the order it names them. */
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
 * The checks run in the order a published style needs them: the schema, the
 * compile, the MapLibre style spec, India, the contrasts, the hosts, the size,
 * and that no key reached the document. A caller shows nothing and publishes
 * nothing until this answers `ok`.
 *
 * `options` compiles the same record against a caller's own assets (a console
 * preview names the origin it is served from); the check is then run on those
 * hosts instead of the published ones.
 */
export function validate(
  record: unknown,
  options: { readonly assets?: string } = {},
): Validation {
  const problems: Problem[] = [...checkSchema(record)];
  if (problems.length > 0) return { ok: false, problems };
  const value = record as StyleRecord;
  let style: StyleSpecification;
  try {
    style = buildStyle(value, {
      source: { tilejson: PRODUCTION_TILEJSON },
      ...(options.assets === undefined ? {} : { assets: options.assets }),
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
  const colours = coloursOf(value);
  problems.push(...checkIndia(style.layers, colours));
  problems.push(...checkContrast(colours));
  for (const url of urlsOf(style)) {
    const allowed = [
      ...ALLOWED_HOSTS,
      ...(options.assets === undefined ? [] : [options.assets]),
    ].some((host) => url.startsWith(`${host.replace(/\/$/, '')}/`));
    if (!allowed)
      problems.push({
        check: 'hosts',
        message: `"${url}" is not a geolith host (a style may only name ${ALLOWED_HOSTS.join(' or ')})`,
      });
  }
  const size = Buffer.byteLength(JSON.stringify(style), 'utf8');
  if (size > MAX_STYLE_BYTES)
    problems.push({
      check: 'size',
      message: `the style is ${Math.round(size / 1024)} KB (limit ${MAX_STYLE_BYTES / 1024} KB)`,
    });
  const text = JSON.stringify(style);
  for (const prefix of ['gc_pk_', 'gc_sk_'])
    if (text.includes(prefix))
      problems.push({
        check: 'keys',
        message: `the style carries a key (${prefix}…)`,
      });
  return { ok: problems.length === 0, problems, style };
}
