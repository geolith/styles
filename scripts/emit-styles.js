// Write the two house styles and the record's JSON Schema beside the built
// module, so a studio (or a page with no bundler) reads the same document the
// package exports. Run by `pnpm build` after `vp pack`.
import { writeFileSync } from 'node:fs';

import { dark, light, night, styleRecordSchema } from '../dist/index.js';

for (const [name, value] of /** @type {[string, unknown][]} */ ([
  ['light', light],
  ['dark', dark],
  ['night', night],
])) {
  writeFileSync(
    new URL(`../dist/${name}.json`, import.meta.url),
    `${JSON.stringify(value, null, 2)}\n`,
  );
}

writeFileSync(
  new URL('../dist/style-record.schema.json', import.meta.url),
  `${JSON.stringify(styleRecordSchema, null, 2)}\n`,
);
