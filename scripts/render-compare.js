// Draw every base style the package builds next to the style it replaces, at
// three places and three zooms, and count the pixels that differ.
//
//   node scripts/render-compare.js --out <dir> [--cache <dir>] [--only <variant>] [--drop <layer id>]
//
// `--drop` removes one layer from BOTH sides before drawing: it is how a
// difference is shown to be confined to that layer.
//
// "The style it replaces" is, for light and dark, what each of the three sites
// shipped (the goldens in tests/fixtures/golden, written by the sites' own code
// before the package replaced it): console, viewer and marketing. The sites
// have no white, grayscale or black style, so for those three bases the
// reference is the plain Protomaps generator output for that flavour, and the
// differences are the package's own rules (the India border and its filter, the
// ocean names, the country line).
//
// Both sides are drawn over the same tiles, fonts and sprites, so only the
// layers differ. See tests/render/harness.js.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import {
  PLACES,
  ZOOMS,
  compare,
  startHarness,
} from '../tests/render/harness.js';
import { looksLikeKey } from '../tests/render/planet-proxy.ts';
import { variants } from '../tests/render/variants.js';

const say = (line) => process.stdout.write(`${line}\n`);
const arg = (name) => {
  const at = process.argv.indexOf(name);
  return at === -1 ? undefined : process.argv[at + 1];
};
const out = arg('--out');
if (out === undefined) {
  console.error(
    'usage: render-compare.js --out <dir> [--cache <dir>] [--only <variant>] [--drop <layer id>]',
  );
  process.exit(2);
}
const cache = resolve(arg('--cache') ?? '.cache/render-tiles');
const only = arg('--only');
// `--planet` draws geolith's own planet tiles instead of Protomaps' public build.
// The key comes from the environment (never argv), goes to the API in the
// Authorization header from a server-side proxy, and is never printed.
// A local console in front of the gateway can stand in for a key: set
// GEOLITH_TILE_UPSTREAM (its tile base) and GEOLITH_TILE_COOKIE (a signed-in
// session), and the proxy sends the cookie instead.
const planet = process.argv.includes('--planet') ? planetFromEnv() : undefined;
function planetFromEnv() {
  const cookie = process.env['GEOLITH_TILE_COOKIE'];
  const upstream = process.env['GEOLITH_TILE_UPSTREAM'];
  if (cookie !== undefined && upstream !== undefined)
    return { key: '', cookie, upstream };
  const key = process.env['GEOLITH_PUBLISHABLE_KEY'];
  if (!looksLikeKey(key)) {
    console.error(
      '--planet needs GEOLITH_PUBLISHABLE_KEY (a gc_pk_ or gc_sk_ key), or GEOLITH_TILE_UPSTREAM and GEOLITH_TILE_COOKIE, in the environment',
    );
    process.exit(2);
  }
  return { key };
}
const drop = arg('--drop');
const without = (layers) =>
  drop === undefined ? layers : layers.filter((layer) => layer.id !== drop);

const list = () => {
  const all = variants();
  return only === undefined ? all : all.filter((item) => item.name === only);
};

const harness = await startHarness({
  cacheDir: cache,
  planet,
});
const results = [];
try {
  for (const variant of list()) {
    const newStyle = {
      ...variant.style,
      layers: without(variant.style.layers),
    };
    const oldStyle = { ...variant.style, layers: without(variant.oldLayers) };
    for (const [placeId, place] of Object.entries(PLACES))
      for (const zoom of ZOOMS) {
        const view = { center: place.center, zoom };
        const label = `${variant.name}/${placeId}-z${zoom}`;
        const [before, after] = [
          await harness.render(oldStyle, view),
          await harness.render(newStyle, view),
        ];
        const diff = compare(before.png, after.png);
        const dir = join(out, variant.name, `${placeId}-z${zoom}`);
        mkdirSync(dir, { recursive: true });
        writeFileSync(join(dir, 'old.png'), before.png);
        writeFileSync(join(dir, 'new.png'), after.png);
        writeFileSync(join(dir, 'diff.png'), diff.picture);
        results.push({
          variant: variant.name,
          reference: variant.reference,
          place: place.name,
          zoom,
          differing: diff.pixels,
          total: diff.total,
          share: diff.share,
          errors: [...new Set([...before.errors, ...after.errors])],
        });
        say(
          `${label.padEnd(36)} ${String(diff.pixels).padStart(7)} px  ${(diff.share * 100).toFixed(3)}%${before.errors.length + after.errors.length > 0 ? '  (map errors)' : ''}`,
        );
      }
  }
} finally {
  await harness.stop();
}

mkdirSync(out, { recursive: true });
writeFileSync(
  join(out, 'results.json'),
  `${JSON.stringify(results, null, 2)}\n`,
);
say(`\n${results.length} cases written to ${out}/results.json`);
