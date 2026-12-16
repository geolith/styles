import type { BaseName } from './theme';

/**
 * The Protomaps flavours a record may build on, in the order the console lists
 * them. A leaf module so the `geolith://` address code can name the bases
 * without pulling in the style compiler.
 */
export const BASES: readonly BaseName[] = [
  'light',
  'dark',
  'white',
  'grayscale',
  'black',
  'night',
];
