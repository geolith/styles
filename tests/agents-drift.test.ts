// The house block in AGENTS.md is a copy of the org's master rule set, written by
// scripts/sync-agents.ts. A hand edit inside it, a copy that lags the master, or a
// CLAUDE.md that stopped being a symlink must fail here: the sync check catches it at the
// source, this catches it in the repo that shipped it.
import { createHash } from 'node:crypto';
import { lstatSync, readFileSync, readlinkSync } from 'node:fs';
import { describe, expect, it } from 'vite-plus/test';

const ROOT = new URL('../', import.meta.url);
// The blocks this repo carries: it ships a JavaScript package, and nothing in Rust.
const EXPECTED = ['js'];
const agents = readFileSync(new URL('AGENTS.md', ROOT), 'utf8');

function block(id: string): { recorded: string; text: string } {
  const match = agents.match(
    new RegExp(
      `<!-- house:${id}:start v=([0-9a-f]{64}) -->\\n([\\s\\S]*?)<!-- house:${id}:end -->`,
    ),
  );
  if (match === null) throw new Error(`AGENTS.md carries no ${id} house block`);
  return { recorded: match[1] ?? '', text: match[2] ?? '' };
}

describe('the house block', () => {
  it('matches its own hash', () => {
    for (const id of EXPECTED) {
      const { recorded, text } = block(id);
      expect(
        createHash('sha256').update(text, 'utf8').digest('hex'),
        `the ${id} house block was edited by hand; run scripts/sync-agents.ts in .github`,
      ).toBe(recorded);
    }
  });

  it('is the set of blocks this repo needs', () => {
    const found = [...agents.matchAll(/<!-- house:(js|rust):start v=/g)]
      .map((m) => m[1])
      .sort((x, y) => String(x).localeCompare(String(y)));
    expect(found).toEqual([...EXPECTED].sort());
  });
});

describe('CLAUDE.md', () => {
  it('is a symlink to AGENTS.md', () => {
    const link = new URL('CLAUDE.md', ROOT);
    expect(lstatSync(link).isSymbolicLink()).toBe(true);
    expect(readlinkSync(link)).toBe('AGENTS.md');
  });
});
