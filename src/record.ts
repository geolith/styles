import type { Flavor } from '@protomaps/basemaps';

import type { Density, RoadWeight } from './density';
import { BASES } from './bases';
import { LANGUAGE_CODES } from './language';
import type { BaseName } from './theme';

/** The five bases, by the names the record uses. */
export type { BaseName };

/**
 * The saved artefact: what a user owns.
 *
 * A style is not stored as raw style JSON. It is stored as this record — a
 * base, a few colours, a language and three switches — and compiled when it is
 * published. Every safety property of a published style (the field names, the
 * India boundary, the hosts, the contrast) therefore holds by construction: a
 * record cannot name a source, a filter, a font URL or a boundary layer,
 * because there is no field for one.
 */
export interface StyleRecord {
  /** The record's own version, so an old record still compiles. */
  readonly schemaVersion: number;
  /** The Protomaps flavour the ground is built from. */
  readonly base: BaseName;
  /** Colours to change on that flavour; every key is a Flavor key. */
  readonly flavour?: Partial<Flavor>;
  /** The colours geolith draws over the ground. */
  readonly theme?: RecordTheme;
  /** The label language: one of the 50 codes the tiles carry. */
  readonly lang?: string;
  /** `tile` reads the tiles' own country and ocean names. */
  readonly labels?: 'tile' | 'english';
  /**
   * `single` draws one name per place label: the chosen language's, or the
   * place's local name where the language has none. `with-local` also draws the
   * local name under it when its script differs ("मुंबई" over "Mumbai"), which
   * is what the Protomaps style draws. Default `single`.
   */
  readonly labelNames?: 'single' | 'with-local';
  readonly density?: Density;
  readonly roadWeight?: RoadWeight;
  /**
   * How buildings are drawn: `flat` (default) is the house fill; `3d` draws
   * them as `fill-extrusion` blocks, lifted by the tile's own `height` and
   * grounded at `min_height`, in the house building colour, before the country
   * line.
   */
  readonly buildings?: 'flat' | '3d';
  /** What the user calls the style. Not drawn anywhere. */
  readonly name?: string;
  readonly description?: string;
}

/**
 * The theme a record may change.
 *
 * A record names colours. It does not name a width, an opacity, a font or a
 * layer: the country line's weight is the house ramp's, set in code, because a
 * record that could name one could publish India's border at zero width. The
 * rule that the border is drawn is legal, not a preference.
 */
export interface RecordTheme {
  readonly countryInk?: string;
  readonly oceanInk?: string;
  readonly halo?: string;
  /** The country line's colour, or `null` to leave the flavour's own line. */
  readonly countryLine?: { readonly color: string } | null;
}

export { BASES } from './bases';

/** The record version this package writes. */
export const SCHEMA_VERSION = 1;

/** A record with every default filled in: the house light style. */
export const DEFAULT_RECORD: StyleRecord = {
  schemaVersion: SCHEMA_VERSION,
  base: 'light',
  lang: 'en',
  labels: 'tile',
  labelNames: 'single',
  density: { pois: 'all', labels: 'normal' },
  roadWeight: 'normal',
};

/**
 * The record's JSON Schema, for a form, a store or a model's output.
 *
 * It is the contract the studio and any assistant hold to: the fields are the
 * record's own, the enums are the lists this package accepts, and
 * `additionalProperties: false` means a field outside the schema is refused
 * rather than silently dropped. `validate` enforces every constraint here —
 * `tests/security.test.ts` walks them, so a constraint the schema declares is
 * a constraint the package enforces.
 */
export const styleRecordSchema = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  $id: 'https://api.geolith.app/v1/styles/record.schema.json',
  title: 'geolith style record',
  description:
    'The saved form of a geolith map style: a Protomaps base, the colours drawn over it, a label language and three switches. @geolith/styles compiles it to MapLibre style JSON.',
  type: 'object',
  required: ['schemaVersion', 'base'],
  additionalProperties: false,
  properties: {
    schemaVersion: { type: 'integer', minimum: 1, maximum: SCHEMA_VERSION },
    base: { type: 'string', enum: [...BASES] },
    flavour: {
      type: 'object',
      description:
        'Colours to change on the base flavour, by the keys @protomaps/basemaps names.',
      propertyNames: { pattern: '^[a-z][a-z0-9_]*$' },
      additionalProperties: { type: 'string', pattern: '^#[0-9a-fA-F]{6}$' },
    },
    theme: {
      type: 'object',
      additionalProperties: false,
      properties: {
        countryInk: { type: 'string', pattern: '^#[0-9a-fA-F]{6}$' },
        oceanInk: { type: 'string', pattern: '^#[0-9a-fA-F]{6}$' },
        halo: { type: 'string', pattern: '^#[0-9a-fA-F]{6}$' },
        countryLine: {
          description:
            "A colour and nothing else: the width and the opacity of India's border are set in code and a record may not change them.",
          oneOf: [
            { type: 'null' },
            {
              type: 'object',
              required: ['color'],
              additionalProperties: false,
              properties: {
                color: { type: 'string', pattern: '^#[0-9a-fA-F]{6}$' },
              },
            },
          ],
        },
      },
    },
    lang: { type: 'string', enum: [...LANGUAGE_CODES] },
    labels: { type: 'string', enum: ['tile', 'english'] },
    labelNames: { type: 'string', enum: ['single', 'with-local'] },
    density: {
      type: 'object',
      additionalProperties: false,
      properties: {
        pois: { type: 'string', enum: ['none', 'few', 'all'] },
        labels: { type: 'string', enum: ['low', 'normal', 'high'] },
      },
    },
    roadWeight: { type: 'string', enum: ['thin', 'normal', 'bold'] },
    buildings: {
      type: 'string',
      enum: ['flat', '3d'],
      description:
        'Buildings as the house flat fill (flat) or as 3D fill-extrusion blocks in the house colour (3d).',
    },
    name: { type: 'string', minLength: 1, maxLength: 80 },
    description: { type: 'string', maxLength: 280 },
  },
} as const;
