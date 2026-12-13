import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vite-plus/test';

// Dependencies move by one hand-made sweep, not by a stream of bot PRs: the
// house gate (`pr-check`) refuses a `dependabot/...` branch, a capitalised title
// and a long commit body, so a bot's version-update PR can never be merged as it
// arrives and only piles up. GitHub's security alerts stay on, and an advisory
// is fixed by a hand PR. The decision is the owner's, 13 Dec 2026.

const read = (path: string): string =>
  readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

describe('dependencies move by a hand sweep', () => {
  it('has no dependabot version updates', () => {
    expect(
      existsSync(new URL('../.github/dependabot.yml', import.meta.url)),
    ).toBe(false);
  });

  it('says in AGENTS.md and the README how dependencies move, and how often', () => {
    for (const file of ['AGENTS.md', 'README.md']) {
      // Markdown wraps lines, so the phrase is read with its whitespace collapsed.
      const text = read(file).replace(/\s+/g, ' ');
      expect(text, file).toContain(
        'chore(deps): every dependency on its latest release',
      );
      expect(text, file).toMatch(/monthly/i);
      expect(text, file).toMatch(/advisory/i);
    }
  });
});
