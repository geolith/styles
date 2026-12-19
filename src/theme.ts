import type { Flavor } from '@protomaps/basemaps';
import type { ExpressionSpecification } from 'maplibre-gl';

/**
 * The grounds a style may be built on: the five Protomaps `namedFlavor` names
 * and `night`, the flavour this package defines itself (`src/night.ts`).
 */
export type BaseName =
  | 'light'
  | 'dark'
  | 'white'
  | 'grayscale'
  | 'black'
  | 'night';

/**
 * The small object a theme is: the colours a style draws over the Protomaps
 * ground, with nothing else in it. It is plain JSON, so a studio edits it as
 * data and a site passes it through untouched.
 */
export interface Theme {
  /** Which Protomaps flavour the layers are built from. */
  readonly base: BaseName;
  /**
   * The country line.
   *
   * The flavour's one `boundaries` grey is 1.7:1 on the light ground and 2.7:1
   * on the dark one — too faint at zoom 6 — so each theme names a line of its
   * own (4.0:1 and 7.2:1). `null` leaves the flavour's line, for a caller that
   * recolours every boundary line itself.
   */
  readonly countryLine: CountryLine | null;
  /** Ink for a country name drawn in English. */
  readonly countryInk: string;
  /** Ink for an ocean name drawn in English. */
  readonly oceanInk: string;
  /**
   * Ink for a house number.
   *
   * The flavour's own `address_label` ink is 2.8:1 on the light roof and
   * 1.1:1 on the dark one: a house number a reader cannot see. Each theme
   * names a house-number ink of its own, the ink its base already uses for its
   * minor labels where that one reads (the locality label's), and 4.5:1 or
   * better against both the land and the roof in every base.
   */
  readonly addressInk: string;
  /** The halo behind a label, the ground the label sits on. */
  readonly halo: string;
}

/** A country line: a colour, and the width ramp it is drawn at. */
export interface CountryLine {
  readonly color: string;
  /** A zoom interpolation; left out, the flavour's own width stays. */
  readonly width?: ExpressionSpecification;
}

/**
 * The house colours over the Protomaps ground, per base: the owner's look of
 * 16 December 2026 (a pale warm ground, cream buildings, grey road bands, a
 * clean blue for water, a light green for parks). Only the fields a house
 * style changes are named; the rest stay the flavour's. A record may carry its
 * own `flavour` over these, field by field.
 */
export const HOUSE_FLAVOUR: Readonly<
  Record<'light' | 'dark', Partial<Flavor>>
> = {
  light: {
    background: '#F4F3F0',
    earth: '#F2F1EE',
    water: '#9BC8F2',
    park_a: '#CFEDBD',
    park_b: '#C8E9B4',
    wood_a: '#D4EEC0',
    wood_b: '#BCE3A8',
    scrub_a: '#D8EFC6',
    scrub_b: '#C4E6B0',
    buildings: '#ECE6DA',
    other: '#B2BBC8',
    minor_service: '#A9B3C2',
    minor_a: '#A9B3C2',
    minor_b: '#A9B3C2',
    link: '#A9B3C2',
    major: '#A9B3C2',
    highway: '#A9B3C2',
    minor_service_casing: '#98A2B0',
    minor_casing: '#98A2B0',
    link_casing: '#98A2B0',
    major_casing_late: '#98A2B0',
    highway_casing_late: '#98A2B0',
    major_casing_early: '#98A2B0',
    highway_casing_early: '#98A2B0',
    bridges_other: '#B2BBC8',
    bridges_minor: '#A9B3C2',
    bridges_link: '#A9B3C2',
    bridges_major: '#A9B3C2',
    bridges_highway: '#A9B3C2',
  },
  dark: {
    background: '#191B1F',
    earth: '#1B1D21',
    water: '#1F3A5C',
    park_a: '#334D35',
    park_b: '#2E4630',
    wood_a: '#273C28',
    wood_b: '#2C452C',
    scrub_a: '#2A402C',
    scrub_b: '#31473A',
    buildings: '#4C4E52',
    other: '#7E8794',
    minor_service: '#8A93A0',
    minor_a: '#8A93A0',
    minor_b: '#8A93A0',
    link: '#8A93A0',
    major: '#8A93A0',
    highway: '#8A93A0',
    minor_service_casing: '#6F7782',
    minor_casing: '#6F7782',
    link_casing: '#6F7782',
    major_casing_late: '#6F7782',
    highway_casing_late: '#6F7782',
    major_casing_early: '#6F7782',
    highway_casing_early: '#6F7782',
    bridges_other: '#7E8794',
    bridges_minor: '#8A93A0',
    bridges_link: '#8A93A0',
    bridges_major: '#8A93A0',
    bridges_highway: '#8A93A0',
  },
};

/**
 * The light the 3D lane shades extrusions with, per base: MapLibre's own
 * light object (`anchor`, `position`, `color`, `intensity`), soft and pale.
 */
export const HOUSE_LIGHT: Readonly<Record<'light' | 'dark', object>> = {
  light: {
    anchor: 'viewport',
    position: [1.15, 210, 30],
    color: '#FFF8F0',
    intensity: 0.3,
  },
  dark: {
    anchor: 'viewport',
    position: [1.15, 210, 30],
    color: '#C9D4E8',
    intensity: 0.35,
  },
};

/** The width ramp the house themes draw the country line at. */
export const COUNTRY_WIDTH: ExpressionSpecification = [
  'interpolate',
  ['linear'],
  ['zoom'],
  0,
  0.8,
  6,
  1.2,
  10,
  1.8,
];

/**
 * The light theme: the Protomaps light ground, a country line at 4.0:1 on it,
 * and readable ink for the English labels.
 */
export const LIGHT_THEME: Theme = {
  base: 'light',
  countryLine: { color: '#666666', width: COUNTRY_WIDTH },
  countryInk: '#4a4a4a',
  oceanInk: '#7d8fae',
  halo: '#e2dfda',
  // The light flavour's own locality ink: 5.9:1 on the land, 5.4:1 on the roof.
  addressInk: '#5c5c5c',
};

/**
 * The dark theme: the Protomaps dark ground, a country line at 7.2:1 on it,
 * and readable ink for the English labels.
 */
export const DARK_THEME: Theme = {
  base: 'dark',
  countryLine: { color: '#a0a9bd', width: COUNTRY_WIDTH },
  countryInk: '#c9cdd6',
  oceanInk: '#7f8ea8',
  halo: '#1f1f1f',
  // No ink of the dark flavour reaches 4.5:1 on the house roof (#4C4E52), so
  // the dark ground takes its own country ink: 10.6:1 on the land, 5.2:1 on
  // the roof.
  addressInk: '#c9cdd6',
};

/**
 * The white theme: the Protomaps white ground (`#ffffff`). It is the light
 * theme on a brighter halo, so the inks and the line are the same ones —
 * 8.6:1 for the country ink and 5.7:1 for the line, both on white.
 */
export const WHITE_THEME: Theme = {
  ...LIGHT_THEME,
  base: 'white',
  halo: '#ffffff',
};

/**
 * The greyscale theme: the Protomaps greyscale ground (`#cccccc`). The light
 * inks still read on it — 5.4:1 for the country ink, 3.6:1 for the line — so
 * only the halo moves.
 */
export const GRAYSCALE_THEME: Theme = {
  ...LIGHT_THEME,
  base: 'grayscale',
  // The light line (#666666) is 2.28:1 on the greyscale water and 2.89:1 on a
  // pier, so this ground takes a darker one: 3.2:1 on the water, 4.9:1 on the
  // land, both on a ground with no hue to help it.
  countryLine: { color: '#4d4d4d', width: LIGHT_THEME.countryLine?.width },
  halo: '#cccccc',
  // The greyscale flavour's own locality ink: 5.8:1 on the land, 7.0:1 on the roof.
  addressInk: '#474747',
};

/**
 * The black theme: the Protomaps black ground (`#000000`), drawn with the dark
 * inks, which read on it at 12.2:1 and 8.4:1.
 */
export const BLACK_THEME: Theme = {
  ...DARK_THEME,
  base: 'black',
  halo: '#000000',
  // The black flavour's own locality ink: 6.5:1 on the land, 7.0:1 on the roof.
  addressInk: '#999999',
};

/**
 * The night theme: the night ground (`#363f56`), a country line at 4.2:1 on it
 * and 3:1 or better on the brightest ground under it, and inks that read at
 * 6:1 or better on the land.
 */
export const NIGHT_THEME: Theme = {
  base: 'night',
  countryLine: { color: '#929fd0', width: COUNTRY_WIDTH },
  countryInk: '#d2d9ef',
  oceanInk: '#a3b5f1',
  halo: '#363f56',
  // The night flavour's own house-number ink: 6.5:1 on the land, 5.2:1 on the roof.
  addressInk: '#c3cbe3',
};

/**
 * The house theme of one base.
 *
 * All five flavours of `@protomaps/basemaps` have a theme: the three extra
 * grounds (white, greyscale, black) are not aliases of light and dark — each
 * one carries its own halo, which is what the label contrast is measured
 * against. A base outside the five is a type error and throws at run time, so
 * a caller that reads a base from a form or a database cannot quietly draw the
 * light theme on a dark map.
 */
export function themeOf(base: BaseName): Theme {
  switch (base) {
    case 'light':
      return LIGHT_THEME;
    case 'dark':
      return DARK_THEME;
    case 'white':
      return WHITE_THEME;
    case 'grayscale':
      return GRAYSCALE_THEME;
    case 'black':
      return BLACK_THEME;
    case 'night':
      return NIGHT_THEME;
    default:
      throw new Error(
        `unknown base "${String(base)}": the six are light, dark, white, grayscale, black and night`,
      );
  }
}
