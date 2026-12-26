import { layers } from '@protomaps/basemaps';
import type { Flavor } from '@protomaps/basemaps';
import type { LayerSpecification, StyleSpecification } from 'maplibre-gl';

import { buildings3d } from './buildings';
import { addressLabels } from './addresses';
import { withDensity, withRoadWeight } from './density';
import { flavourFor } from './flavours';
import { nightLayers } from './night';
import {
  LABEL_SOURCE,
  englishLabelLayers,
  englishOnly,
  labelData,
} from './english';
import type { LabelPoint } from './english';
import { registerLanguagePairs } from './language';
import {
  countryLine,
  englishOceans,
  laterWaterLabels,
  readableLabels,
  singleNames,
} from './labels';
import type { BaseName, StyleRecord } from './record';
import { DEFAULT_RECORD, SCHEMA_VERSION } from './record';
import {
  API_ORIGIN,
  PRODUCTION_TILEJSON,
  PLACEHOLDER_KEY,
  SOURCE,
  tileSource,
} from './source';
import type { TileSourceOptions } from './source';
import { COUNTRY_WIDTH, HOUSE_FLAVOUR, HOUSE_LIGHT, themeOf } from './theme';
import type { Theme } from './theme';
import { soiBoundaries } from './india';
import { overviewRepairs } from './overview';
import { closerSuburbs, spotsBelowSuburbs } from './places';
import { withFallbacks, withoutPositionedGlyphs } from './tile-fallbacks';
import type { FontOptions } from './tile-fallbacks';

/** Where the tiles come from, and the few things a page supplies itself. */
export interface BuildOptions {
  /** The tiles, and the credential they are asked with. */
  readonly source: TileSourceOptions;
  /** The origin that serves `/basemap/fonts` and `/basemap/sprites`. */
  readonly assets?: string;
  /** The sprite and glyph URLs, when they are not under {@link assets}. */
  readonly sprite?: string;
  readonly glyphs?: string;
  /** The points an `english` record draws its country and ocean names from. */
  readonly points?: readonly LabelPoint[];
  /** The credit line on the source; `''` for a map that lists its own. */
  readonly attribution?: string;
  /** How the Devanagari font stack is resolved. */
  readonly fonts?: FontOptions;
  /**
   * House numbers: `true` reads the separate `addresses` source-layer from
   * zoom 17 (geolith PR #28: Overture `addresses/address` and OSM
   * `addr:housenumber` points at zoom 15 only). Tiles without that layer draw
   * no house numbers at all in this mode. Default `false` reads `buildings`
   * from zoom 18 (`kind = address`), as 0.4.0 and Protomaps did.
   */
  readonly addresses?: boolean;
  /**
   * The five oceans' names: `english` renames them inside the tile's own ocean
   * layer (the tiles carry them in Slovak). The house style renames them; the
   * `.glx` viewer asks for the tile's own names.
   */
  readonly oceans?: 'english' | 'tile';
  /**
   * Water names: `regional` waits for zoom 4, so a world view is not covered in
   * lakes above its country names. The `.glx` viewer asks for the tile's own
   * zooms; the house style and the marketing site wait.
   */
  readonly lakes?: 'regional' | 'tile';
}

/** The flavour a record builds on: the base, with any colour the record names. */
export function flavourOf(record: StyleRecord): Flavor {
  const base = flavourFor(record.base);
  // The house colours over the flavour's ground (night keeps its own designed
  // look); a record may change any field.
  if (record.base === 'night') {
    return { ...base, ...record.flavour } as Flavor;
  }
  const house =
    record.base === 'light' || record.base === 'dark'
      ? HOUSE_FLAVOUR[record.base]
      : {};
  return { ...base, ...house, ...record.flavour } as Flavor;
}

/**
 * The theme a record draws with: the house theme of the base, then the record's
 * colours.
 *
 * A record names a country line **colour**; the width and the opacity are the
 * house ramp's, from this module. That is the one place a published style
 * cannot reach: India's border is drawn at the house weight whatever a record,
 * a form or a model says.
 */
export function themeFor(record: StyleRecord): Theme {
  const house = themeOf(record.base);
  const override = record.theme;
  if (override === undefined) return house;
  const color = override.countryLine;
  return {
    base: house.base,
    countryLine:
      color === undefined
        ? house.countryLine
        : color === null
          ? null
          : { color: color.color, width: COUNTRY_WIDTH },
    countryInk: override.countryInk ?? house.countryInk,
    oceanInk: override.oceanInk ?? house.oceanInk,
    addressInk: house.addressInk,
    halo: override.halo ?? house.halo,
  };
}

/**
 * The style's layers, compiled from a record.
 *
 * Every rule is a separate step over the same layer list, in this order: the
 * Protomaps ground of the record's flavour, the tile fallbacks, India's
 * boundary filter, the theme's country line, the address label (on `buildings`
 * from zoom 18 by default, on the opt-in `addresses` source-layer from zoom
 * 17) in the theme's house-number ink, the night look's
 * own paint (the `night` base only), the ocean names, the water zoom, the
 * densities, the road weight, then the English label replacement. A rule the
 * record leaves at its default leaves the list exactly as it was, so a
 * default record compiles to the document the sites shipped before this
 * package existed.
 */
export function buildLayers(
  record: StyleRecord = DEFAULT_RECORD,
  options: Omit<BuildOptions, 'source'> = {},
): LayerSpecification[] {
  const lang = record.lang ?? 'en';
  const theme = themeFor(record);
  // Every pair the tiles write is ours to declare: the library knows 41, the
  // tiles carry 50, and a code it does not know assumes Latin.
  registerLanguagePairs();
  const flavor = layers(SOURCE, flavourOf(record), {
    lang,
  }) as unknown as LayerSpecification[];
  let out = withFallbacks(flavor, options.fonts) as LayerSpecification[];
  // The tiles carry `name` and `name:<lang>`, never the Protomaps `pgf:`
  // positioned-glyph runs: a Devanagari style that kept those reads would draw
  // no Hindi, Nepali or Marathi label at all.
  out = withoutPositionedGlyphs(out) as LayerSpecification[];
  out = closerSuburbs(spotsBelowSuburbs(out));
  out = overviewRepairs(out, record.base);
  if ((record.labelNames ?? 'single') === 'single')
    out = singleNames(out, lang);
  out = soiBoundaries(out);
  out = countryLine(out, theme);
  out = addressLabels(out, theme, options.addresses === true);
  if (record.base === 'night') out = nightLayers(out);
  if (record.buildings === '3d') out = buildings3d(out);
  if ((options.oceans ?? 'english') === 'english') out = englishOceans(out);
  if ((options.lakes ?? 'regional') === 'regional') out = laterWaterLabels(out);
  out = withDensity(out, record.density);
  out = withRoadWeight(out, record.roadWeight);
  if (record.labels === 'english')
    out = [...englishOnly(out), ...englishLabelLayers(theme)];
  // A dark ground needs light names: every ink of the finished document is
  // lifted to read (the English labels the theme adds included).
  if (record.base === 'dark' || record.base === 'black')
    out = readableLabels(out);
  return out;
}

/** The sprite URL a site serves for a base: `/basemap/sprites/v4/…`. */
export function spriteUrl(base: BaseName, assets: string): string {
  return `${assets.replace(/\/$/, '')}/basemap/sprites/v4/${spriteName(base)}`;
}

/** The sprite the hosted API serves for a base: `GET /v1/sprites/<name>[@2x].{json,png}`. */
export function hostedSprite(base: BaseName): string {
  return `${API_ORIGIN}/v1/sprites/${spriteName(base)}`;
}

/** The sprite a base draws: the six grounds share two sprite sheets. */
function spriteName(base: BaseName): 'light' | 'dark' {
  return base === 'dark' || base === 'black' || base === 'night'
    ? 'dark'
    : 'light';
}

/** The glyph URL a site serves: `/basemap/fonts/…`. */
export function glyphUrl(assets: string): string {
  return `${assets.replace(/\/$/, '')}/basemap/fonts/{fontstack}/{range}.pbf`;
}

/**
 * The glyph URL the hosted API serves:
 * `GET /v1/fonts/2/{fontstack}/{range}.pbf`.
 *
 * The `2` is the release of the font set. A repaired set is a new number, so a
 * client that holds the files of an earlier release under their address cannot
 * keep them under this one. The first address (`/v1/fonts/{fontstack}/…`)
 * answers with the same files and stays for styles that were saved with it.
 *
 * The default of every style. It answers with `Access-Control-Allow-Origin: *`,
 * which a page on another origin needs: the `/basemap` files a site serves to
 * itself send no such header, so a customer's map drew no label at all.
 */
export function hostedGlyphUrl(): string {
  return `${API_ORIGIN}/v1/fonts/2/{fontstack}/{range}.pbf`;
}

/** The font URL alone, for a caller that names glyphs without a sprite. */
export function hostedFonts(): string {
  return hostedGlyphUrl();
}

/**
 * A complete style, compiled from a record.
 *
 * The result is a plain MapLibre style document: JSON, with no function in it,
 * so a studio edits the record, the server compiles it, and a page renders it
 * unchanged. A key is never in it: `source.key` is sent in a header, so hand
 * `transformRequest(source)` (or `bindStyle`'s own `transformRequest`) to the
 * map. Pass `source.keyInUrl: true` for a publishable key in the URLs, for a
 * header-less client. A secret key never goes in a URL.
 */
export function buildStyle(
  record: StyleRecord = DEFAULT_RECORD,
  options: BuildOptions,
): StyleSpecification {
  const base = record.base;
  const { source } = tileSource(options.source);
  const english = record.labels === 'english';
  return {
    version: 8,
    glyphs:
      options.glyphs ??
      (options.assets === undefined
        ? hostedGlyphUrl()
        : glyphUrl(options.assets)),
    sprite:
      options.sprite ??
      (options.assets === undefined
        ? hostedSprite(base)
        : spriteUrl(base, options.assets)),
    sources: {
      [SOURCE]: source,
      ...(english
        ? {
            [LABEL_SOURCE]: {
              type: 'geojson' as const,
              data: labelData(options.points ?? []),
            },
          }
        : {}),
    },
    light: HOUSE_LIGHT[base === 'dark' || base === 'black' ? 'dark' : 'light'],
    layers: buildLayers(record, {
      addresses: options.addresses,
      assets: options.assets,
      attribution: options.attribution,
      fonts: options.fonts,
      lakes: options.lakes,
      oceans: options.oceans,
      points: options.points,
    }),
  };
}

/** The house record of one base, with every other field at its default. */
export function houseRecord(base: BaseName): StyleRecord {
  // The house styles draw the local name under the chosen one, as they always
  // have; a record that does not say so draws one name (the new default).
  return {
    ...DEFAULT_RECORD,
    schemaVersion: SCHEMA_VERSION,
    base,
    labelNames: 'with-local',
  };
}

/**
 * The house light style, ready to use: the Protomaps light ground over the
 * hosted planet tile set, English ocean names, water names from zoom 4.
 *
 * It carries a placeholder key in its tile URL: a raw JSON document cannot set
 * a header, so it opts into URL keys. Copy it, bind it with `bindStyle`, or
 * read the same document as `@geolith/styles/light.json`.
 */
export const light: StyleSpecification = buildStyle(houseRecord('light'), {
  source: {
    tilejson: PRODUCTION_TILEJSON,
    key: PLACEHOLDER_KEY,
    keyInUrl: true,
  },
});

/** The house dark style; see {@link light}. */
export const dark: StyleSpecification = buildStyle(houseRecord('dark'), {
  source: {
    tilejson: PRODUCTION_TILEJSON,
    key: PLACEHOLDER_KEY,
    keyInUrl: true,
  },
});

/**
 * The house night style; see {@link light}. It draws the dark sprite sheet,
 * whose badges are the dark look's: see the README for what the night look
 * still wants from a sprite.
 */
export const night: StyleSpecification = buildStyle(houseRecord('night'), {
  source: {
    tilejson: PRODUCTION_TILEJSON,
    key: PLACEHOLDER_KEY,
    keyInUrl: true,
  },
});

/** The three house styles by name. */
export const STYLES: Readonly<
  Record<'light' | 'dark' | 'night', StyleSpecification>
> = {
  light,
  dark,
  night,
};
