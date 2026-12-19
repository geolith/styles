// The gate before `pnpm pack`: the package that is about to be published must
// load and draw. A re-export of a symbol that no module exports any more builds
// a module whose entry throws on import, and a tarball of it is published before
// anybody notices — so this reads the built entry, the one `exports` names, and
// compiles every base through it.
import { validateStyleMin } from '@maplibre/maplibre-gl-style-spec';

import * as styles from '../dist/index.js';

/** Output of a CLI: a line on stdout (the house lint allows console.error only). */
const say = (line) => process.stdout.write(`${line}\n`);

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
  'night',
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
  { buildings: '3d' },
  { lang: 'hi' },
  { lang: 'ta' },
  {
    labels: 'english',
    density: { pois: 'few', labels: 'high' },
    roadWeight: 'bold',
  },
];

const exported = new Set(Object.keys(styles));
const missing = EXPECTED.filter((name) => !exported.has(name));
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
if (schema.properties.base.enum.length !== 6) failures.push('schema: bases');
if (schema.properties.lang.enum.length !== 50)
  failures.push('schema: languages');

// The default glyph and sprite URLs must answer a page on another origin: a
// style whose glyphs carry no `Access-Control-Allow-Origin` draws no label on a
// customer's site, which is the defect that put the fonts on the API. This is a
// network check, so it needs the network; `--skip-network` skips it and says so.
const skipNetwork = process.argv.includes('--skip-network');
if (skipNetwork) {
  say(
    'SKIPPED: the network check of the default glyph and sprite URLs (--skip-network)',
  );
} else {
  const FOREIGN = { Origin: 'https://example.com' };
  const reach = async (label, url, type) => {
    let response;
    try {
      response = await fetch(url, { headers: FOREIGN });
    } catch (error) {
      failures.push(`${label}: ${url} did not answer (${error.message})`);
      return;
    }
    if (response.status !== 200)
      failures.push(`${label}: ${url} answered ${response.status}`);
    if (response.headers.get('access-control-allow-origin') !== '*')
      failures.push(`${label}: ${url} sends no Access-Control-Allow-Origin: *`);
    if (!(response.headers.get('content-type') ?? '').startsWith(type))
      failures.push(
        `${label}: ${url} is ${response.headers.get('content-type')}, not ${type}`,
      );
  };
  const probes = [];
  for (const [name, style] of Object.entries(styles.STYLES)) {
    const sprite = style.sprite;
    if (typeof sprite !== 'string') {
      failures.push(`${name}: the sprite is not one URL`);
      continue;
    }
    // One range from every font stack the layers draw with.
    const stacks = new Set(
      JSON.stringify(style.layers)
        .match(/"text-font":\[(?:"[^"]+",?)+\]/g)
        ?.flatMap((match) =>
          [...match.matchAll(/"([^"]+)"/g)].slice(1).map((m) => m[1]),
        ) ?? [],
    );
    for (const stack of stacks)
      probes.push(
        reach(
          `${name} glyphs`,
          style.glyphs
            .replace('{fontstack}', encodeURIComponent(stack))
            .replace('{range}', '0-255'),
          'application/x-protobuf',
        ),
      );
    probes.push(
      reach(`${name} sprite json`, `${sprite}.json`, 'application/json'),
      reach(`${name} sprite png`, `${sprite}.png`, 'image/png'),
      reach(`${name} sprite @2x`, `${sprite}@2x.json`, 'application/json'),
    );
  }
  await Promise.all(probes);
  say(
    `network ok: ${probes.length} default asset URLs answer a foreign origin`,
  );
}

if (failures.length > 0) {
  console.error('the built package does not draw:');
  for (const failure of failures) console.error(`  ${failure}`);
  process.exit(1);
}

say(
  `dist ok: ${styles.BASES.length} bases × ${VARIANTS.length} variants, ${schema.properties.lang.enum.length} languages, ${EXPECTED.length} exports`,
);
