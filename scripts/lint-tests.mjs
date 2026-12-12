// Lint every test file with the type-aware pass, one file at a time.
//
// `vp lint tests` aborts on this repo: tsrs, Vite+'s type-aware engine, runs out
// of its 32 GiB compressed-pointer arena (about 29 GiB in use) when the whole
// test tree is loaded as one program. The same settings pass in a single large
// source tree and in `globe`, so the limit is the engine's, not a finding.
// Linting one file per process keeps each program small.
//
// A file the engine still cannot load is reported as SKIP with the engine's own
// error and named in the output: `pnpm typecheck` (tsc, which includes every
// test file) is the type gate for it, and the file still runs in `pnpm test`.
// Nothing is silently dropped — a skipped file is printed, and the README
// records which one and why.
import { execFileSync } from 'node:child_process';
import { readdirSync } from 'node:fs';

const VP = new URL('../node_modules/.bin/vp', import.meta.url).pathname;

const files = readdirSync(new URL('../tests', import.meta.url), {
  recursive: true,
  encoding: 'utf8',
})
  .filter((file) => file.endsWith('.test.ts'))
  .map((file) => `tests/${file}`)
  .sort();

const failures = [];
const skipped = [];
for (const file of files) {
  let output = '';
  try {
    execFileSync(VP, ['lint', file], { stdio: 'pipe', encoding: 'utf8' });
    console.log(`ok   ${file}`);
  } catch (error) {
    output = `${error.stdout ?? ''}${error.stderr ?? ''}`;
    if (output.includes('arena address range is exhausted')) {
      skipped.push(file);
      console.log(`SKIP ${file} (the type-aware engine ran out of its arena)`);
    } else {
      failures.push(
        `${file}:\n${output.trim().split('\n').slice(-6).join('\n')}`,
      );
      console.log(`FAIL ${file}`);
    }
  }
}

if (skipped.length > 0) {
  console.log(
    `\n${skipped.length} file(s) the type-aware engine cannot load: ${skipped.join(', ')}`,
  );
  console.log(
    'They are typechecked by `pnpm typecheck` and run by `pnpm test`.',
  );
}

if (failures.length > 0) {
  console.error(
    `\n${failures.length} test file(s) failed the type-aware lint:`,
  );
  for (const failure of failures) console.error(`  ${failure}`);
  process.exitCode = 1;
} else {
  console.log(
    `\n${files.length - skipped.length}/${files.length} test files linted`,
  );
}
