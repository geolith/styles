// The styles a render compares: what the package builds, and what it replaces.
//
// For light and dark the reference is what each of the three sites shipped (the
// goldens in tests/fixtures/golden, written by the sites' own code before the
// package replaced it): console, viewer and marketing. The sites have no white,
// grayscale or black style, so for those three bases the reference is the plain
// Protomaps generator output for that flavour.
import { readFileSync } from 'node:fs';
import { layers as upstreamLayers, namedFlavor } from '@protomaps/basemaps';

import { SOURCE, buildStyle } from '../../dist/index.js';

const PROBE = { tilejson: 'https://api.geolith.app/v1/tiles/planet.json' };

const golden = (name) =>
  JSON.parse(
    readFileSync(
      new URL(`../fixtures/golden/${name}.json`, import.meta.url),
      'utf8',
    ),
  );

// How each site asked for its style (the same table as tests/equivalence.test.ts).
const SITES = [
  {
    name: 'console',
    record: (base) => ({ schemaVersion: 1, base, labelNames: 'with-local' }),
    options: { oceans: 'english', lakes: 'regional' },
  },
  {
    name: 'viewer',
    record: (base) => ({ schemaVersion: 1, base, labelNames: 'with-local' }),
    options: { oceans: 'tile', lakes: 'tile' },
  },
  {
    name: 'marketing-en',
    record: (base) => ({
      schemaVersion: 1,
      base,
      labels: 'english',
      labelNames: 'with-local',
    }),
    options: { oceans: 'tile', lakes: 'tile' },
  },
];

/**
 * Every variant: a name, the new style, the layers it replaces, and the one
 * layer the package is MEANT to draw differently (the house country line: the
 * viewer recolours its own after the build, and the plain generator's boundary
 * is its own line), or `null` when the two must be pixel-equal.
 */
export function variants() {
  const list = [];
  for (const site of SITES)
    for (const base of ['light', 'dark']) {
      list.push({
        name: `${site.name}-${base}`,
        reference: `${site.name} as shipped`,
        style: buildStyle(site.record(base), {
          source: PROBE,
          ...site.options,
        }),
        oldLayers: golden(`${site.name}-${base}`).layers,
        // The console and marketing shipped exactly the house line.
        intended: site.name === 'viewer' ? 'boundaries_country' : null,
      });
    }
  for (const base of ['white', 'grayscale', 'black'])
    list.push({
      name: `plain-${base}`,
      reference: 'the Protomaps generator, plain',
      style: buildStyle(
        { schemaVersion: 1, base, labelNames: 'with-local' },
        { source: PROBE },
      ),
      oldLayers: upstreamLayers(SOURCE, namedFlavor(base), { lang: 'en' }),
      intended: 'boundaries_country',
    });
  return list;
}
