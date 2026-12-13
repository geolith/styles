# `@geolith/styles` — geolith's base map styles

One place for the styles geolith's maps draw: a light and a dark base, the 50
label languages the tiles carry, the Survey of India rule, and the tile source
a map reads. A style here is **data** — a MapLibre style document (JSON) plus a
small theme object — so it can be served from a file, edited by a studio, or
built in a page from options.

```bash
pnpm add @geolith/styles
```

```ts
import { light, bindStyle } from '@geolith/styles';
import { Map } from 'maplibre-gl';

const { style, transformRequest } = bindStyle(light, {
  tilejson: 'https://api.geolith.app/v1/tiles/planet.json',
  key: import.meta.env.VITE_GEOLITH_KEY, // gc_pk_… in a browser
});

new Map({ container: 'map', style, transformRequest });
```

The style names geolith's own fonts and sprites
(`https://geolith.app/basemap/…`). To serve them yourself, pass `assets` — the
origin that holds `/basemap/fonts` and `/basemap/sprites`.

## The two house styles

| Export  | What it is                                                           |
| ------- | -------------------------------------------------------------------- |
| `light` | The Protomaps light ground, English ocean names, water names from z4 |
| `dark`  | The same over the dark ground                                        |

Each is a complete `StyleSpecification` with a placeholder key. The same
documents ship as JSON at `@geolith/styles/light.json` and
`@geolith/styles/dark.json`.

## Build one with options

```ts
import { buildStyle } from '@geolith/styles';

const style = buildStyle({
  base: 'dark', // 'light' | 'dark'
  lang: 'ta', // one of the 50 codes, or 'en'
  labels: 'english', // 'tile' reads the tile's names
  points, // the country and ocean label points 'english' draws
  oceans: 'tile', // 'english' renames the five the data has in Slovak
  lakes: 'tile', // 'regional' waits for zoom 4
  source: { tilejson: '…', key },
  assets: 'https://your.site',
  theme: { countryInk: '#333333' },
});
```

Every option is data. `buildLayers(options)` returns just the layers, for a
caller that owns the rest of the document.

## The style record

A style is saved as a `StyleRecord`; `buildStyle(record, options)` compiles it and
`validate(record)` checks it (it runs in a browser, a Worker or Node: no `Buffer`).

| Field                 | Values                                                      | Default         | Draws                                                |
| --------------------- | ----------------------------------------------------------- | --------------- | ---------------------------------------------------- |
| `schemaVersion`       | `1`                                                         | required        | the record's own version                             |
| `base`                | `light`, `dark`, `white`, `grayscale`, `black`              | required        | the Protomaps flavour                                |
| `flavour`             | a colour per flavour key                                    | none            | colours changed on the base                          |
| `theme`               | `countryInk`, `oceanInk`, `halo`, `countryLine: { color }`  | the base's      | the colours geolith draws over the ground            |
| `lang`                | one of the 50 codes                                         | `en`            | the label language                                   |
| `labels`              | `tile`, `english`                                           | `tile`          | country and ocean names                              |
| `labelNames`          | `single`, `with-local`                                      | `single`        | one name per place label, or the local name under it |
| `density`             | `pois`: `none`/`few`/`all`, `labels`: `low`/`normal`/`high` | `all`, `normal` | how much is drawn                                    |
| `roadWeight`          | `thin`, `normal`, `bold`                                    | `normal`        | road widths                                          |
| `name`, `description` | text up to 80 and 280 characters                            | none            | not drawn                                            |

**`labelNames`.** With a label language chosen (say `hi`), the Protomaps style draws the
chosen name and, under it, the place's local name when its script differs ("मुंबई" over
"Mumbai"). `single` draws the chosen name only, and the local name where the language has
none, so a label is never empty. `with-local` draws both, as the style always did.

**Breaking for pre-release users (0.1.0-pre.5).** `single` is the new default, so a record
that names a `lang` and no `labelNames` now draws one line where pre.4 drew two. Set
`labelNames: 'with-local'` to keep the old look. The house records (`houseRecord(base)`,
`light`, `dark` and their JSON) set it explicitly and draw exactly what they drew.

## The tile source, and the key

A map reads a **TileJSON URL**: MapLibre takes the tile template, the zooms,
the bounds and the credit from it. A host that proxies tiles itself can name
the template instead (`tiles: ['https://…/{z}/{x}/{y}.mvt']`).

The credential follows the API's rule:

- a **publishable** key (`gc_pk_…`) rides in the URL as `?api_key=`. It is
  origin-locked, which is why it may sit in a page;
- a **secret** key (`gc_sk_…`) never does. `bindStyle` returns a
  `transformRequest` that sends `Authorization: Bearer` on every request to the
  tile origin, so the key is in a header and in nothing a browser remembers.

## What a style decides, and what it leaves alone

- **India is the Survey of India map.** The tiles carry India's SOI outline as
  their country line; a style here adds no boundary of its own and does not draw
  another claimant's line inside India's box. The rule is `soiBoundaries`, and
  the tests in `tests/india.test.ts` work their answers from where each place
  is, not from the filter.
- **The tile's own names.** A style reads `name:<lang>`; it never invents a
  name, and a missing attribute falls back to the local name the way the
  Protomaps expression does.
- **The ground is Protomaps' design.** See `THIRD-PARTY.md`: the style is
  `@protomaps/basemaps` (BSD-3-Clause), the design is CC0, the icons MIT and the
  fonts OFL 1.1.

## Development

```bash
pnpm install
pnpm lint && pnpm format && pnpm typecheck && pnpm test && pnpm build
```

### Gates

| Command                                | Exit | Note                                                                                                                                                                                                                                                                                                                                                    |
| -------------------------------------- | ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm lint`                            | 0    | `vp lint`: the house gate, type-aware, over the whole repo, 0 warnings and 0 errors. No skipped file                                                                                                                                                                                                                                                    |
| `pnpm format`                          | 0    | `vp fmt --check`                                                                                                                                                                                                                                                                                                                                        |
| `pnpm typecheck`                       | 0    | `tsc` over `src`, `tests` and `scripts`                                                                                                                                                                                                                                                                                                                 |
| `pnpm test`                            | 0    | 335 tests                                                                                                                                                                                                                                                                                                                                               |
| `pnpm build`                           | 0    | `vp pack`, the two style JSONs, the record schema, then `scripts/check-dist.js` on the built entry: every base × 12 variants, and a **network check** that the default glyph and sprite URLs answer a foreign `Origin` with 200, `Access-Control-Allow-Origin: *` and the right type. `--skip-network` skips it and prints `SKIPPED`; nothing else does |
| `node scripts/foreign-origin-proof.js` | 0    | a real browser and a page on another origin, MapLibre GL JS 6.22: loads the API's glyph range and draws Latin and Indic labels. It is not a hosted-tiles map: that needs a publishable key                                                                                                                                                              |
| `node scripts/browser-proof.js`        | 0    | loads the built `dist/index.js` in a real browser with no polyfill and calls `validate()` on a valid and an invalid record: zero console errors                                                                                                                                                                                                         |

**A lesson about the type-aware linter.** For a while `vp lint tests/bases.test.ts`
aborted with `tsrs: the arena address range is exhausted` (about 29 GiB of a 32 GiB
arena), and this repo carried a per-file lint script and a named skip. The cause
was one line: `expect(...)` applied to a value typed as MapLibre's paint-property
union, whose `ExpressionSpecification` is a huge recursive type. Reading the colour
through a minimal local type (`{ paint?: Record<string, unknown> }`) fixed it, and
the whole repo now lints in one process. Keep layer paint values out of `expect` in
the tests; compare strings, or read them as `unknown`.

What a customer pays for the public types was measured with
`tsc --extendedDiagnostics` on a five-line file that imports `buildStyle`,
`validate` and `StyleRecord` and calls both: **2 instantiations, 0.08 s check time,
66 MB**. Nothing in the exported types needs to be made opaque. The bisect, the
numbers and the issue text for the engine are in the workspace's
`research/styles-studio/tsrs-arena-repro/`.

`pnpm test:render` draws each base style in a headless browser and compares it
with the style the sites shipped before this package; see `tests/render`.

## Releasing

release-please owns the version, the tag and the GitHub release: nobody cuts a
tag by hand. After a change merges to `main`, release-please keeps one release PR
open (`chore(main): release 0.1.0-pre.N`). To release:

1. Read its diff: the changelog must list the changes you mean to ship.
2. Merge it through `research/bin/pr-merge <number>`, run from a checkout of
   **a local branch with a house name at the PR's head**. release-please's own
   branch (`release-please--branches--main--components--styles`) cannot be renamed
   and does not match `<type>/<kebab-case>`, which `pr-check` enforces on the
   local branch, so create the alias and run the gate on it:

   ```
   git fetch origin
   git worktree add .worktrees/release -b chore/release-pre-N \
     origin/release-please--branches--main--components--styles
   cd .worktrees/release && pnpm install --frozen-lockfile
   ~/dev/personal/map/geolith/research/bin/pr-merge <number>
   ```

   It is the same commit and the full gate (signatures, commitlint, format, lint,
   typecheck, tests); only the local name differs. Never merge it by hand.

3. The `tarball` job of `release-please.yml` attaches `geolith-styles-<version>.tgz`
   and its `.sha256` to the GitHub pre-release. A site pins that URL in its
   catalog, with the integrity hash its lockfile records.
4. The `publish` job (npm) runs only when the repository variable `NPM_PUBLISH` is
   `'true'`. It is unset: **publishing to npm waits for the owner's word.**

## Dependencies

Dependabot version updates stay on: its pull requests are the signal for a
dependency sweep, **`chore(deps): every dependency on its latest release`**,
which runs at once on any advisory and may supersede and close them. GitHub's
security alerts stay on, and an advisory is fixed by a hand PR.

## Licence

Apache-2.0. The styles draw the Protomaps basemap over geolith's tiles; the
notices that come with that are in `THIRD-PARTY.md`.
