// The gate before `pnpm pack`: the package that is about to be published must
// load and draw. A re-export of a symbol that no module exports any more builds
// a module whose entry throws on import, and a tarball of it is published before
// anybody notices — so this reads the built entry, the one `exports` names, and
// compiles every base through it.
import { validateStyleMin } from '@maplibre/maplibre-gl-style-spec';

import * as styles from '../dist/index.js';

const EXPECTED = [
  'BASES',
  'DEFAULT_RECORD',
  'SCHEMA_VERSION',
  'STYLES',
  'buildLayers',
  'buildStyle',
  'dark',
  'hostedFonts',
  'light',
  'styleRecordSchema',
  'validate',
];

/** Every value of every option, so a combination that refuses to draw is caught here. */
const VARIANTS = [
  {},
  { labels: 'tile' },
  { labels: 'english' },
  { density: { pois: 'none' } },
  { density: { pois: 'few' } },
  { density: { labels: 'low' } },
  { density: { labels: 'high' } },
  { roadWeight: 'thin' },
  { roadWeight: 'bold' },
  { lang: 'hi' },
  { lang: 'ta' },
  {
    labels: 'english',
    density: { pois: 'few', labels: 'high' },
    roadWeight: 'bold',
  },
];

const missing = EXPECTED.filter((name) => styles[name] === undefined);
if (missing.length > 0) {
  console.error(`the built entry does not export: ${missing.join(', ')}`);
  process.exit(1);
}

const failures = [];
for (const base of styles.BASES) {
  for (const extra of VARIANTS) {
    const record = { schemaVersion: styles.SCHEMA_VERSION, base, ...extra };
    const check = styles.validate(record);
    if (!check.ok) {
      failures.push(
        `${base} ${JSON.stringify(extra)}: ${check.problems.map((p) => p.message).join('; ')}`,
      );
      continue;
    }
    const style = styles.buildStyle(record, {
      source: { tilejson: 'https://api.geolith.app/v1/tiles/planet.json' },
    });
    const errors = validateStyleMin(style).map((error) => error.message);
    if (errors.length > 0)
      failures.push(`${base} ${JSON.stringify(extra)}: ${errors.join('; ')}`);
    if (style.layers.length < 60)
      failures.push(
        `${base} ${JSON.stringify(extra)}: ${style.layers.length} layers`,
      );
    // The tiles carry `name` and `name:<lang>`, never a `pgf:` run.
    if (JSON.stringify(style.layers).includes('pgf:'))
      failures.push(`${base} ${JSON.stringify(extra)}: reads a pgf: attribute`);
  }
}

// The two house documents load as styles too.
for (const [name, style] of Object.entries(styles.STYLES)) {
  const errors = validateStyleMin(style).map((error) => error.message);
  if (errors.length > 0) failures.push(`${name}: ${errors.join('; ')}`);
}

// The record's schema is the one a form or a model holds to.
const schema = styles.styleRecordSchema;
if (schema.properties.base.enum.length !== 5) failures.push('schema: bases');
if (schema.properties.lang.enum.length !== 50)
  failures.push('schema: languages');

if (failures.length > 0) {
  console.error('the built package does not draw:');
  for (const failure of failures) console.error(`  ${failure}`);
  process.exit(1);
}

console.log(
  `dist ok: ${styles.BASES.length} bases × ${VARIANTS.length} variants, ${schema.properties.lang.enum.length} languages, ${EXPECTED.length} exports`,
);
