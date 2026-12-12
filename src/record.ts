import type { Flavor } from '@protomaps/basemaps';

import type { Density, RoadWeight } from './density';
import { LANGUAGE_CODES } from './language';
import type { BaseName, Theme } from './theme';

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
  readonly theme?: Partial<Theme>;
  /** The label language: one of the 50 codes the tiles carry. */
  readonly lang?: string;
  /** `tile` reads the tiles' own country and ocean names. */
  readonly labels?: 'tile' | 'english';
  readonly density?: Density;
  readonly roadWeight?: RoadWeight;
  /** What the user calls the style. Not drawn anywhere. */
  readonly name?: string;
  readonly description?: string;
}

/** The Protomaps flavours a record may build on, in the order the console lists them. */
export const BASES: readonly BaseName[] = [
  'light',
  'dark',
  'white',
  'grayscale',
  'black',
];

/** The record version this package writes. */
export const SCHEMA_VERSION = 1;

/** A record with every default filled in: the house light style. */
export const DEFAULT_RECORD: StyleRecord = {
  schemaVersion: SCHEMA_VERSION,
  base: 'light',
  lang: 'en',
  labels: 'tile',
  density: { pois: 'all', labels: 'normal' },
  roadWeight: 'normal',
};

/**
 * The record's JSON Schema, for a form, a store or a model's output.
 *
 * It is the contract the studio and any assistant hold to: the fields are the
 * record's own, the enums are the lists this package accepts, and there is no
 * `additionalProperties`, so a field outside the schema is refused rather than
 * silently dropped.
 */
export const styleRecordSchema = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  $id: 'https://api.geolith.app/v1/styles/record.schema.json',
  title: 'geolith style record',
  description:
    "The saved form of a geolith map style: a Protomaps base, the colours drawn over it, a label language and three switches. @geolith/styles compiles it to MapLibre style JSON.",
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
    density: {
      type: 'object',
      additionalProperties: false,
      properties: {
        pois: { type: 'string', enum: ['none', 'few', 'all'] },
        labels: { type: 'string', enum: ['low', 'normal', 'high'] },
      },
    },
    roadWeight: { type: 'string', enum: ['thin', 'normal', 'bold'] },
    name: { type: 'string', maxLength: 80 },
    description: { type: 'string', maxLength: 280 },
  },
} as const;
