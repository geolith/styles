import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vite-plus/test';

// Dependabot version updates stay on in every repository: its pull requests are
// the signal for a dependency sweep, and a sweep PR may supersede and close
// them. The decision is the owner's, 13 Dec 2026; it reverses the earlier
// "hand sweep only" rule, which had deleted .github/dependabot.yml.

const read = (path: string): string =>
  readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

describe('dependabot stays on, and its PRs feed the sweep', () => {
  it('keeps dependabot version updates configured', () => {
    expect(
      existsSync(new URL('../.github/dependabot.yml', import.meta.url)),
    ).toBe(true);
  });

  it('says in AGENTS.md what a bot PR means', () => {
    // The README is the npm page of a customer; how the repo moves its
    // dependencies is written for the people who work on it, in AGENTS.md.
    for (const file of ['AGENTS.md']) {
      // Markdown wraps lines, so the phrase is read with its whitespace collapsed.
      const text = read(file).replace(/\s+/g, ' ');
      expect(text, file).toContain(
        'chore(deps): every dependency on its latest release',
      );
      expect(text, file).toMatch(/Dependabot version updates stay on/i);
      expect(text, file).toMatch(/advisory/i);
    }
  });
});
