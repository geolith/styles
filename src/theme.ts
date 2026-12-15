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
  /** The halo behind a label, the ground the label sits on. */
  readonly halo: string;
}

/** A country line: a colour, and the width ramp it is drawn at. */
export interface CountryLine {
  readonly color: string;
  /** A zoom interpolation; left out, the flavour's own width stays. */
  readonly width?: ExpressionSpecification;
}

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
};

/**
 * The black theme: the Protomaps black ground (`#000000`), drawn with the dark
 * inks, which read on it at 12.2:1 and 8.4:1.
 */
export const BLACK_THEME: Theme = {
  ...DARK_THEME,
  base: 'black',
  halo: '#000000',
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
  oceanInk: '#9db0ef',
  halo: '#363f56',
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
