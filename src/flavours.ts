import { namedFlavor } from '@protomaps/basemaps';
import type { Flavor } from '@protomaps/basemaps';

import { NIGHT_FLAVOUR } from './night';
import type { BaseName } from './theme';

/**
 * The Protomaps flavour of one base: the library's own for the five it names,
 * this package's {@link NIGHT_FLAVOUR} for `night`.
 */
export function flavourFor(base: BaseName): Flavor {
  return base === 'night' ? NIGHT_FLAVOUR : namedFlavor(base);
}
