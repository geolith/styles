/**
 * geolith's base map styles.
 *
 * A style is data. A user owns a small, typed **record** — a Protomaps base, a
 * few colours, a label language and three switches — and this package compiles
 * it to a MapLibre style document (JSON). Nothing here knows which page it is
 * on, so the same record compiles the same style for the console, the marketing
 * site, a customer's page and a studio.
 *
 * ```ts
 * import { buildStyle, validate } from '@geolith/styles';
 *
 * const record = { schemaVersion: 1, base: 'dark', lang: 'ta' };
 * validate(record); // schema, compile, style spec, India, contrast, hosts, size
 * const style = buildStyle(record, {
 *   source: { tilejson: 'https://api.geolith.app/v1/tiles/planet.json', key },
 * });
 * ```
 *
 * Three rules hold for every style compiled here:
 *
 * - the tiles follow the Protomaps schema, and the style is the Protomaps one
 *   (`@protomaps/basemaps`, BSD-3-Clause), so an upstream fix reaches a style
 *   by a version bump;
 * - India is drawn as the Survey of India map, and no other claimant's line is
 *   drawn inside India's box;
 * - the tile's own names are used where the tile has one: a style here reads
 *   the 50 languages the tiles carry and never invents a name.
 */
export {
  ADDRESS_LABEL_MINZOOM,
  ADDRESS_LAYER,
  addressLabels,
} from './addresses';
export { channels, contrast, luminance, mix } from './contrast';
export {
  colourValues,
  composite,
  opacityRange,
  parseColour,
  ratio,
  relativeLuminance,
  toHex,
} from './paint-colours';
export type { Rgba } from './paint-colours';
export { flavourFor } from './flavours';
export { NIGHT_FLAVOUR, nightLayers } from './night';
export { withDensity, withRoadWeight } from './density';
export type { Density, LabelDensity, PoiDensity, RoadWeight } from './density';
export {
  LABEL_SOURCE,
  englishLabelLayers,
  englishOnly,
  labelData,
} from './english';
export type { LabelPoint } from './english';
export { INDIA_BBOX, INDIA_BOX, CLAIM_MARKED, soiBoundaries } from './india';
export {
  INDIC_CODES,
  LANGUAGE_CODES,
  LANGUAGES,
  isIndicLanguage,
  isSupportedLanguage,
  knownToLibrary,
  languagePair,
  registerLanguagePairs,
} from './language';
export type { LanguagePair } from './language';
export {
  countryLine,
  englishOceans,
  laterWaterLabels,
  LAKE_LABEL_MINZOOM,
  OCEAN_NAMES_EN,
} from './labels';
export {
  BASES,
  DEFAULT_RECORD,
  SCHEMA_VERSION,
  styleRecordSchema,
} from './record';
export type { BaseName, RecordTheme, StyleRecord } from './record';
export {
  API_ORIGIN,
  PLACEHOLDER_KEY,
  PRODUCTION_ASSETS,
  PRODUCTION_TILEJSON,
  SECRET_PREFIX,
  SOURCE,
  bindStyle,
  isSecretKey,
  tileHeaders,
  tilejsonFor,
  tileSource,
  transformRequest,
} from './source';
export type { BoundSource, BoundStyle, TileSourceOptions } from './source';
export {
  BLACK_THEME,
  COUNTRY_WIDTH,
  DARK_THEME,
  GRAYSCALE_THEME,
  LIGHT_THEME,
  NIGHT_THEME,
  WHITE_THEME,
  themeOf,
} from './theme';
export type { CountryLine, Theme } from './theme';
export {
  STYLES,
  buildLayers,
  buildStyle,
  dark,
  flavourOf,
  glyphUrl,
  hostedFonts,
  hostedGlyphUrl,
  hostedSprite,
  houseRecord,
  light,
  night,
  spriteUrl,
  themeFor,
} from './style';
export type { BuildOptions } from './style';
export { withFallbacks, withoutPositionedGlyphs } from './tile-fallbacks';
export type { FontOptions } from './tile-fallbacks';
export {
  ALLOWED_HOSTS,
  MAX_RECORD_BYTES,
  MAX_STYLE_BYTES,
  MIN_COUNTRY_LINE_CONTRAST,
  MIN_LABEL_CONTRAST,
  MIN_WATER_CONTRAST,
  checkContrast,
  checkIndia,
  checkSchema,
  houseWidthAt,
  validate,
  widthAt,
} from './validate';
export type { Problem, Validation } from './validate';
