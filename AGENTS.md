# AGENTS.md — `@geolith/styles`

One package for the styles geolith's maps draw: a light and a dark base, the 50
label languages the tiles carry, the Survey of India rule, and the tile source a
map reads. `CLAUDE.md` is a symlink to this file.

The package decides nothing about a page, a route or a product: a style is data
(a MapLibre style document plus a small theme object), and the caller supplies
the tiles, the key and the few label points English needs.

## Commands (the gate list)

| Command         | What it must do                                   |
| --------------- | ------------------------------------------------- |
| `pnpm test`     | unit tests, exit 0                                |
| `pnpm build`    | `dist/index.js`, `dist/index.d.ts`, the two JSONs |
| `pnpm lint`     | oxlint through Vite+, exit 0                      |
| `pnpm format`   | oxfmt check, exit 0                               |
| `pnpm typecheck`| `tsc` on `src`, `tests` and `scripts`, exit 0     |
| `pnpm test:render` | the Playwright render comparison (needs fixtures) |

Hosted CI runs the same five gates (`.github/workflows/ci.yml`); `bin/pr-merge`
runs them locally as well. Commits: conventional, lowercase, GPG-signed,
`Signed-off-by` added by the commit-msg hook. Branch `<type>/<kebab-case>`, PR
merged with a merge commit.

## Contract

- **A style is data.** `buildStyle` returns JSON with no function in it; a
  studio edits the document and the `Theme`, and nothing about a style is
  decided in a site's component.
- **No host, bucket, account id, key or private repo name in this repo.** The
  package names the public hosts it serves from (`api.geolith.app`,
  `geolith.app`) and nothing else; `tests/no-private-facts.test.ts` fails on a
  home path, a personal email, an account id, a bucket variable or a
  neighbouring repository's name.
- **India is always the Survey of India map.** The tiles carry the SOI outline;
  `src/india.ts` hides another claimant's marked line inside India's box and
  adds no line of its own. `tests/india.test.ts` works its answers from where
  each place is (Tawang, Kalapani, east Aksai Chin, the Kashmir valley), never
  from the filter, so a filter that agrees with itself cannot pass.
- **The tile's names are the only names.** A style reads `name:<lang>` for the
  50 codes the tiles write; it never invents a name or a list of names. The
  nine Indian languages beyond the Protomaps 41 are declared in `src/language.ts`
  permanently: the pairs are ours to carry, so a style here builds the right
  expression without asking upstream for a change.
- **The licence is kept straight.** `@protomaps/basemaps` is a dependency
  (BSD-3-Clause), not copied code; the design is CC0, the icons MIT, the fonts
  OFL 1.1. `THIRD-PARTY.md` says which, and `pnpm build` ships no third-party
  source.
- **A theme is a small object.** `Theme` holds a base, a country line, two inks
  and a halo. Anything that needs more than that is an option, not a theme
  field, and an option is data with a default that matches the house style.

## Where the facts live

| Question                            | File                     |
| ----------------------------------- | ------------------------ |
| What a style is built from          | `src/style.ts`           |
| The 50 languages and their scripts  | `src/language.ts`        |
| India's boundary rule               | `src/india.ts`           |
| The tile source and the key rules   | `src/source.ts`          |
| The colours over the Protomaps ground | `src/theme.ts`         |
| The English label rules             | `src/english.ts`         |
| The country line, oceans, water zoom | `src/labels.ts`         |
| What the tiles may lack             | `src/tile-fallbacks.ts`  |
