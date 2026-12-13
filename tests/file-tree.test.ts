import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vite-plus/test';

// The house rule (AGENTS.md, the synced block): no `.mjs`, `.cjs`, `.mts` or
// `.cts` file in a repo; a script is `.ts` or `.js`. Eight `.mjs` files got in
// here beside the rule and were found on a later pass, so a file-tree guard holds
// the rule where a linter, which judges one file at a time, cannot.

const tracked = (): string[] =>
  execFileSync(
    'git',
    ['ls-files', '-z', '--cached', '--others', '--exclude-standard'],
    {
      cwd: new URL('..', import.meta.url),
      encoding: 'utf8',
    },
  )
    .split('\0')
    .filter((path) => path !== '');

describe('the file tree', () => {
  it('holds no .mjs, .cjs, .mts or .cts file', () => {
    expect(
      tracked().filter((path) => /\.(mjs|cjs|mts|cts)$/.test(path)),
    ).toEqual([]);
  });
});
