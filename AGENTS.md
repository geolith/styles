# AGENTS.md — `@geolith/styles`

One package for the styles geolith's maps draw: a light, a dark and a night look,
the 50 label languages the tiles carry, the Survey of India rule, and the tile source a
map reads. `CLAUDE.md` is a symlink to this file.

The package decides nothing about a page, a route or a product: a style is data
(a MapLibre style document plus a small theme object), and the caller supplies
the tiles, the key and the few label points English needs.

## Commands (the gate list)

| Command            | What it must do                                                          |
| ------------------ | ------------------------------------------------------------------------ |
| `pnpm test`        | unit tests, exit 0                                                       |
| `pnpm build`       | `dist/index.js`, `dist/index.d.ts`, the three JSONs                      |
| `pnpm lint`        | `vp lint`, type-aware, over the whole repo: 0 warnings, 0 errors, exit 0 |
| `pnpm format`      | oxfmt check, exit 0                                                      |
| `pnpm typecheck`   | `tsc` on `src`, `tests` and `scripts`, exit 0                            |
| `pnpm test:render` | the Playwright render comparison (needs fixtures)                        |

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

## Dependencies

Dependabot version updates stay on in every repository: its pull requests are
the signal for a dependency sweep, and a sweep PR may supersede and close them.
The sweep is **`chore(deps): every dependency on its latest release`**, run at
once on any advisory. GitHub's security alerts stay on too; an advisory is fixed
by a hand PR.

## Development notes

```bash
pnpm install
pnpm lint && pnpm format && pnpm typecheck && pnpm test && pnpm build
```

### Gates

| Command                                | Exit | Note                                                                                                                                                                                                                                                                                                                                                      |
| -------------------------------------- | ---- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm lint`                            | 0    | `vp lint`: the house gate, type-aware, over the whole repo, 0 warnings and 0 errors. No skipped file                                                                                                                                                                                                                                                      |
| `pnpm format`                          | 0    | `vp fmt --check`                                                                                                                                                                                                                                                                                                                                          |
| `pnpm typecheck`                       | 0    | `tsc` over `src`, `tests` and `scripts`                                                                                                                                                                                                                                                                                                                   |
| `pnpm test`                            | 0    | 428 tests                                                                                                                                                                                                                                                                                                                                                 |
| `pnpm build`                           | 0    | `vp pack`, the three style JSONs, the record schema, then `scripts/check-dist.js` on the built entry: every base × 12 variants, and a **network check** that the default glyph and sprite URLs answer a foreign `Origin` with 200, `Access-Control-Allow-Origin: *` and the right type. `--skip-network` skips it and prints `SKIPPED`; nothing else does |
| `node scripts/foreign-origin-proof.js` | 0    | a real browser and a page on another origin, MapLibre GL JS 6.22: loads the API's glyph range and draws Latin and Indic labels. It is not a hosted-tiles map: that needs a publishable key                                                                                                                                                                |
| `node scripts/browser-proof.js`        | 0    | loads the built `dist/index.js` in a real browser with no polyfill and calls `validate()` on a valid and an invalid record: zero console errors                                                                                                                                                                                                           |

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
66 MB**. Nothing in the exported types needs to be made opaque. The bisect and the issue text for the engine are kept with the owner's notes.

`pnpm test:render` draws each base style in a headless browser and compares it
with the style the sites shipped before this package; see `tests/render`.

## Releasing

release-please owns the version, the tag and the GitHub release: nobody cuts a
tag by hand. After a change merges to `main`, release-please keeps one release PR
open (`chore(main): release X.Y.Z`). To release:

1. Read its diff: the changelog must list the changes you mean to ship.
2. Merge it through the house `pr-merge` tool (`pr-merge <number>`), run from a checkout of
   **a local branch with a house name at the PR's head**. release-please's own
   branch (`release-please--branches--main--components--styles`) cannot be renamed
   and does not match `<type>/<kebab-case>`, which `pr-check` enforces on the
   local branch, so create the alias and run the gate on it:

   ```
   git fetch origin
   git worktree add .worktrees/release -b chore/release-X-Y-Z \
     origin/release-please--branches--main--components--styles
   cd .worktrees/release && pnpm install --frozen-lockfile
   pr-merge <number>   # the house merge tool, from this worktree
   ```

   It is the same commit and the full gate (signatures, commitlint, format, lint,
   typecheck, tests); only the local name differs. Never merge it by hand.

3. The `tarball` job of `release-please.yml` attaches `geolith-styles-<version>.tgz`
   and its `.sha256` to the GitHub pre-release. A site pins that URL in its
   catalog, with the integrity hash its lockfile records.
4. The `publish` job (npm) runs only when the repository variable `NPM_PUBLISH` is
   `'true'`. It is unset: **publishing to npm waits for the owner's word.**

## Where the facts live

| Question                               | File                    |
| -------------------------------------- | ----------------------- |
| What a style is built from             | `src/style.ts`          |
| The 50 languages and their scripts     | `src/language.ts`       |
| India's boundary rule                  | `src/india.ts`          |
| The tile source and the key rules      | `src/source.ts`         |
| The colours over the Protomaps ground  | `src/theme.ts`          |
| The night look's own flavour and paint | `src/night.ts`          |
| Which flavour a base builds on         | `src/flavours.ts`       |
| The English label rules                | `src/english.ts`        |
| The country line, oceans, water zoom   | `src/labels.ts`         |
| Suburb and spot-of-land place layers   | `src/places.ts`         |
| The address label and its layer        | `src/addresses.ts`      |
| What the tiles may lack                | `src/tile-fallbacks.ts` |

<!-- house:js:start v=53511b2ee0d73c57f823f940402015acc70ecbc3be8fb142b044872ee410fa74 -->

# House rules — JavaScript / TypeScript / Nuxt repos

The shared constitution for every geolith JavaScript repo. Synced by
`scripts/sync-agents.ts` into each repo's `AGENTS.md` between the `house:js` start marker
(which carries a sha256 of this block) and its end marker. Do not edit a synced copy: edit
this file, run the sync, review the diff.

The repo's own section in its `AGENTS.md` carries its facts (paths, commands, deploy
script, worker names) and wins where this block has nothing to say. `CLAUDE.md` is a
symlink to `AGENTS.md`, never a second copy.

`Guard:` names the test, lint or script that fails on a violation. `Guard: none` means
review is the only enforcement today; the sync report lists those rules.

## §0 Priority

1. **This block wins over any installed skill.** The skills in scope — `vue-best-practices`,
   `nuxt-best-practices`, `design-discipline`, the property's own design skill — are
   defaults; where one disagrees with a rule here, the rule here is the answer.
   Guard: review-only — precedence over a document is a judgement, not a property of the
   code; the drift test proves only that the rule is present.
2. **The conflict table stays short and real.** A row earns its place only when the
   conflict actually cost time: registry component before a hand-written port; TanStack
   DB/Query before `useFetch`/`useAsyncData`; `useState` before `provide/inject`;
   `@nuxtjs/color-mode` before any VueUse colour mode. Guard: review-only — whether a
   conflict earned a row is a judgement.

## §1 Hard legal and owner rules

3. **India is always the Survey of India map.** Tiles, geocodes, maps and copy draw the
   SOI boundary; Gilgit, Muzaffarabad and Aksai Chin resolve to India, and no foreign
   name for Indian ground appears in an answer. The decision lives in one place and is
   never re-made locally. Guard: the repo's India boundary tests (literal points).
4. **No account identifier, bucket name, worker name, internal host or home-directory
   path in a tracked file.** A value that differs per machine or per account is read at
   run time, never typed. Guard: `no-private-facts.test.ts`, `file-tree.test.ts`.
5. **A secret never reaches a command line, a URL, an error message or output.** Read it
   inside the process; a key travels in a header; to confirm a value, print its length and
   last four characters. Guard: `scripts/deploy.sh` bundle-leak check, review.
6. **One git-ignored `.env` in the main checkout, mode 600, shared by every worktree; no
   setting or secret lives in a home-directory config folder.** A second `.env` is a
   defect, not a convenience. Guard: `file-tree.test.ts`.
7. **Licence wording: FSL-1.1-ALv2 is source-available, never "open source".** Guard: none.

## §2 Types and code shape

8. **Types live in a types directory** — `app/types/` for UI, `shared/types/` or
   `packages/shared` for an API contract, `types/` in a plain TypeScript repo — never
   inline in a `.vue`, composable, endpoint or util. Guard: `file-tree.test.ts`,
   `repo-rules.test.ts`.
9. **No `any`, no `@ts-ignore`, no `@ts-expect-error`, no `eslint-disable`, no `_`-prefixed
   "unused", no lowered lint level, no skipped test, no retry wrapper.** Fix the cause; a
   suppression is a rejection criterion. Guard: `.oxlintrc.json` covers `any`; the rest is
   review.
10. **One alias per boundary, declared once.** `#shared`, `~/types`, `~~/server` name a
    boundary; a cross-package import goes through the package entry, never a deep relative
    path. Guard: `.oxlintrc.json` import rules.
11. **No barrel `index.ts` in an auto-imported directory** and no inline `import()` in a
    type position. Guard: `file-tree.test.ts`.
12. **A value that a table owns is read from the table, never typed again** — plans and
    allowances from the plans module, design values from tokens, analytics events from the
    event map, countries and regions from the closed list. Guard: `plans.test.ts`,
    `dataset-country-count.test.ts`.
13. **A constant that must never move carries a comment saying why it is fixed**
    (cache-key versions, protocol limits, geometry constants).
    Guard: the `js.13` guard in `house-guards.test.ts`.

## §3 Nuxt and Vue runtime

14. **Every env read goes through `validateEnv()` (envalid) into `useRuntimeConfig()`.**
    `shared/utils/environment.ts` + `shared/types/environment.ts`, the `NUXT_` prefix
    (`NUXT_PUBLIC_` for what a browser may see), `.env.example` and `validateEnv()` naming
    the same variables. `process.env` appears only in that contract and in the repo's
    binding accessor. Guard: `env-names.test.ts`, `.oxlintrc.json`
    (`node/no-process-env`).
15. **Cloudflare bindings come from the repo's accessor, never from `.cloudflare` at a
    call site.** Guard: `.oxlintrc.json` (`no-restricted-properties`).
16. **State: TanStack DB for CRUD, TanStack Query for read-only views, `useState` for
    SSR-safe global state.** No new Pinia store. The one `useAsyncData` allowed is a
    `@nuxt/content` read (`queryCollection`) on a prerendered page.
    Guard: the `js.16` guard in `house-guards.test.ts` (no Pinia, no `useFetch`, no other
    `useAsyncData`).
17. **A TanStack DB collection is created in a composable, one instance per key, and passed
    directly to `useLiveQuery`.** A collection built inside a component or wrapped in a
    function loses its subscription and its cache.
    Guard: the `js.17` guard in `house-guards.test.ts` (a repo without the stack has
    nothing to check).
18. **`collection.update(id, draft => …)` uses the callback form**, and a query or
    collection hook is called during setup and stored in a `shallowRef` for later use.
    Guard: the `js.18` guard in `house-guards.test.ts` (the callback form; setup placement
    is review).
19. **Read a hook's return value before destructuring it.** Never destructure from memory
    or from a table in a doc; the shape is the source of truth. Guard: `tsc`.
20. **`computed` for derived state; `watch` only for a side effect.** Guard: none.
21. **VueUse is the helper library for media queries, listeners and storage — except colour
    mode, which is `@nuxtjs/color-mode` with cookie storage and its guard test.** VueUse's
    own colour scheme is a second state that flashes the wrong theme during hydration.
    Guard: `color-mode-source.test.ts`.
22. **Validate at every boundary, once.** Zod v4 syntax only (`z.email()`, not
    `z.string().email()`), `getValidatedQuery`/`readValidatedBody` (never `getQuery`/
    `readBody`), typed at the edge, never re-validated deeper. Guard: none for the query
    helpers; Zod deprecations fail `tsc`.
23. **Every public API endpoint carries `defineRouteMeta` at the top level and lives under
    the versioned prefix.** A session-authenticated console route may omit the meta block
    and name the OpenAPI document that is its contract instead. Guard: none.
24. **Auth is never hand-checked in a handler** — use the context user / `requireUser`; a
    webhook signature is verified before anything is stored. Guard: review.
25. **Errors cross the boundary as `createError({ statusCode, statusMessage })`.** A raw
    upstream body or a URL carrying a query string never reaches the client.
    Guard: the `js.25` guard in `house-guards.test.ts` (no `message`, `stack`, `cause` or
    computed `data`).
26. **Time comes from the date helpers: `utcNow()`, `utcToday()`, a range helper; a
    calendar date is resolved in the owner's timezone.** A bare `new Date().toISOString()`
    for a stored or compared date is a bug. The documented exceptions are an epoch
    argument, a user CSV wall-clock value and an HTTP-date header (parsed with the `Date`
    constructor, never an ISO parser).
    Guard: the `js.26` guard in `house-guards.test.ts` (no local date components, no locale
    format without `timeZone`).
27. **Never keep a promise, stream or I/O object across requests; keep only settled
    values.** Await inside the request that starts the work, then keep the result. A
    promise held at module scope answers 500 on a cold isolate under a burst and never to
    a sequential client. Guard: `worker-state.test.ts` (a reviewed-safe list names each
    exception).
28. **Every cached door declares its `Cache-Control`, and its key holds every input** —
    cookie, header, query, and a version. Cookie-dependent HTML is never SWR-cached. Guard:
    `page-cache.test.ts`.

## §4 UI

29. **One pinned visual direction per property, recorded in the repo's own section; tokens
    only** — no raw hex, no Tailwind default palette, no pure `#000`/`#fff`. The palette
    itself is owned by the brand repo, never restated. Guard: `doctor.config.jsonc`
    (vendored `ui/` exempt), `ui-registry.test.ts`.
30. **Reuse before rewrite: the registry component, then the icon set, then the canonical
    helper.** A fork of a registry component carries a reason and lives outside `ui/`.
    Guard: `ui-registry.test.ts`.
31. **Tailwind canonical classes:** `size-N` when both axes are equal, `bg-linear-*` not
    `bg-gradient-*`, `outline-hidden` not `outline-none`. Guard: `.oxlintrc.json` plugin.
32. **Components stay under ~100 lines**, a filename does not repeat its folder prefix,
    emits are kebab-case, and no multi-parameter inline arrow sits in a template. Guard:
    none.
33. **Typography floors: body at least 16 px, measure 45–90 characters, at most three text
    faces (display, text, editorial serif) plus one monospace, left-aligned body text.**
    Guard: the `js.33` guard in `house-guards.test.ts` (no shrunk root size, no fourth text
    face); the measure is review.
34. **Check an interaction surface against Laws of UX** — Fitts's target size, Hick's
    choice count, proximity grouping, chunking, Doherty under 400 ms.
    Guard: review-only — six laws are judgement; the UI sweep covers focus, overflow and
    contrast only.
35. **Accessibility is not optional:** WCAG AA text contrast, a visible focus ring,
    `prefers-reduced-motion` respected. Guard: the doctor gate, the UI sweep.

## §5 Honesty and evidence

36. **Claims match the code:** every number, limit and feature on a page comes from the
    repo that backs it or from a measurement. Guard: `claims`/`plans` tests per repo.
37. **Derive UI facts from the source of truth** — a count, a price, a coverage list is
    read from the table or generated index that owns it, never retyped in a template.
    Guard: `dataset-country-count.test.ts`, `plans.test.ts`.
38. **Measure, then claim:** a latency, size, CPU or cost number names the file and the
    date it was measured on.
    Guard: review-only — the provenance of a prose number is not parseable; the plans and
    allowances half is guarded by the plans test.
39. **Agent discovery is honest:** a well-known document describes only a service that
    answers, and a published copy is generated from its source. Guard:
    `agent-skills.test.ts`.

## §6 Tests and gates

40. **No tautological tests.** An assertion on a value the test just built, or an
    expectation computed by calling the code under test, is a rejection criterion.
    Expected values come from outside: fixture bytes, a spec, another implementation, an
    invariant. Guard: review.
41. **Tests answer from real files through the real runtime** — a real archive, a real
    worker, a real browser; never a mock of the thing under test. Guard: review.
42. **Gates run on a clean export of the commit**, never the working tree, and are judged
    by exit code, never by grepping output. Guard: the repo's clean-gate script.
43. **Deploy only through `scripts/deploy.sh`** — never `wrangler deploy` directly, never
    chain a gate and a deploy with `;`, never leave `main` ahead of live. Releases only move
    forward: a failed live check stops the release and names the live version; fix the error
    and deploy a newer version; never restore an older one. Guard: `deploy.sh`.
44. **A deploy runs no browser check; the owner checks the page.** A deploy runs the code
    gates, the build and the upload, proves the deployed URL answers, and prints
    `Deployed <version>. Please check the page.` (owner decision, 10 Dec 2026). The
    browser checks — `tests/e2e/ui-sweep`, any `*.live.test.ts` file — run by hand when a
    change needs a look, never from `deploy.sh`, and his feedback decides the next change.
    Guard: review; a repo whose deploy script used to run them carries
    `deploy-no-browser.test.ts`, which fails on Playwright or an e2e file on a line of code.

## §7 Repo hygiene

45. **No `.mjs`, `.cjs`, `.mts` or `.cts` files, no `wrangler*` file, no new Python.**
    Worker config lives in code. A `wrangler*` file or a Python build or gate tool is legal
    only when the repo's own section names its exact path and reason; it never sets a
    precedent for a new file. Guard: `file-tree.test.ts`, `no-wrangler-files.test.ts`.
46. **No ad-hoc scripts.** A guard is linter config, a file-tree rule is a test, a browser
    check is a test, a build step lives beside what it serves, and a deploy is
    `scripts/deploy.sh`. Guard: `file-tree.test.ts`, `repo-rules.test.ts`.
47. **Conventional commits, lowercase subject, lowercase PR title, branch
    `<type>/<kebab-case>`, GPG-signed commits, merge commit** (never squash). Guard:
    `commitlint`, `lint-branch.yml`, `lint-pr.yml`, `bin/pr-check`.
48. **A new repo passes the house stack checklist below before its first PR.** Guard: none.

## §8 Change review

49. **Blast radius before a change.** Write the blast radius before the code, for a change
    that comes from customer feedback and for any change to a builder, a reader, ranking,
    a text fold or a shared data input. The PR body carries it under `## Blast radius`, in
    four parts. (a) **Paths**: every country, language, script, layer and product that the
    changed code reaches, not only the customer's region. (b) **Scope**: the gate that
    limits the change (country, script, layer), or the reason a global change is safe.
    (c) **Shared numbers**: the statistics that move (term frequency, record count,
    importance, text length). (d) **Proof**: the measured result on every region of the
    regression gate, on the diacritics set and on the live-index reader test, with every
    changed query listed. A change that makes one country better and another worse does
    not merge. Guard: `bin/pr-merge` refuses a search-path PR that lacks a part; elsewhere
    review.

## §9 Tables, forms, controls

50. **Every table in a Vue file is TanStack Table in a composable, drawn by the repo's one
    `DataTable` shell.** This holds for rows that arrive at run time and for rows typed in
    code (a plan comparison, a limits table, a reference table, the hidden copy of a
    chart). Each table has two parts: `composables/<area>/use-<name>-table.ts`, the only
    place that imports `@tanstack/vue-table` as a value (`tableFeatures`, `useTable`,
    string headers, per-call state, rows taken as a `Ref` when they can change), and a
    component that renders `<DataTable :table>` and fills the cells in its slot. The shell
    (`components/data/`) is the one place that draws `<table>` or the vendored `Table`
    parts, and its server HTML carries every row, header, caption and link. A table that
    sorts or searches uses a `Button` for the sort, sets `aria-sort`, uses an `Input` for
    the search, and shows loading, empty and error rows. A table written in Markdown is
    not covered by this rule; its Markdown stays as written. A repo with no table in a Vue
    file installs no TanStack Table. There is no plain-table exception.
    Guard: `tanstack-import-boundary.test.ts` and `native-control-guard.test.ts`.

51. **A form with more than one field, any validation or a server error to show is
    TanStack Form, with its Zod schema outside the component.** `useForm` from
    `@tanstack/vue-form` lives in `composables/use-<name>-form.ts`. The schema is a
    camelCase Zod v4 value in `app/types/`. The component renders
    `<form @submit.prevent="form.handleSubmit()">` and `<form.Field>` with the vendored
    shadcn-vue `Field`, `FieldGroup`, `FieldLabel`, `FieldDescription` and `FieldError`
    from `components/ui/field/`; `:data-invalid` is on `Field`, `:aria-invalid` on the
    control, and `FieldError` is bound to `field.state.meta.errors`. A single-field box
    that only emits a query (a search box) is a plain `<form>` and is listed in the guard.
    No `vee-validate`. A repo with no such form installs no TanStack Form.
    Guard: `form-guard.test.ts`.

52. **UI controls are the repo's vendored `components/ui/` parts, never a native
    element.** A `<button>`, `<input>`, `<select>`, `<textarea>`, `<table>` or `<dialog>`
    outside `components/ui/` is legal only for an exact file, tag and count in the guard's
    reviewed list, each with one named shape: `nav-row`, `list-row`, `option-row`,
    `suggestion-chip`, `overlay-scrim`, `file-picker`. A `<table>` has no shape: rule 50
    covers it. A sort header is a `Button`, not a native shape. If a primitive is missing, vendor it from
    shadcn-vue; do not hand-roll a look-alike that skips ARIA, keyboard or focus. A repo
    whose vendored `components/ui/` has no part for a control keeps the native element
    only as an exact entry in its guard's reviewed list, with the reason (it is never a
    precedent for a new control).
    Guard: `native-control-guard.test.ts`.

53. **TanStack Table, Form and Charts are named in one layer each, and a `.vue` file
    imports their types only.** Table: `composables/**/use-*-table.ts`. Form:
    `composables/use-*-form.ts`. Charts: the repo's one
    `components/ui/chart/chart-backend.ts`. Query and DB hooks follow rules 16 to 18.
    Guard: `tanstack-import-boundary.test.ts` (the strict list is empty; the Query/DB
    lists are ceilings that only shrink).

54. **Every PascalCase tag in a template resolves.** Nuxt names a component from its
    folder plus its file name and drops a segment the file name repeats; an unknown tag
    renders as nothing, with no build, type or lint error. Guard:
    `component-resolution.test.ts`.

## House stack checklist

Every geolith repo carries the same stack. Check a new repo against this list before its
first PR. References: `geoql/doctor` (newest JS), `vinayakkulkarni/tileserver-rs` (Rust).

Workflows are kept so a repo is ready the day Actions billing is on, but **the local gates
are the gate**: paste their output in every PR. Dependabot runs on GitHub-hosted runners
and does not need billing.

**Repo files**

- [ ] `.github/dependabot.yml`: one entry per ecosystem (`github-actions`, `npm` for
      pnpm, `cargo`), daily 00:00, assignee `vinayakkulkarni`, prefix `fix` / `chore`,
      groups for packages that bump together
- [ ] `.github/workflows/`: `automerger.yml`, `lint-pr.yml`, `lint-branch.yml`,
      `release-please.yml`, `coverage.yml` and a CI workflow (`ci.yml` or `pipeline.yml`)
- [ ] `release-please-config.json` + `.release-please-manifest.json`
- [ ] `codecov.yml` (or `.github/codecov.yml`)
- [ ] `.github/CODEOWNERS` (`* @vinayakkulkarni`)
- [ ] `.github/ISSUE_TEMPLATE/{bug_report,feature_request,config}.yml`
- [ ] `.github/pull_request_template.md`
- [ ] `.husky/pre-commit` (lint-staged) and `.husky/commit-msg` (Signed-off-by trailer +
      commitlint)
- [ ] `commitlint.config.js` (`@commitlint/config-conventional`)
- [ ] `lint-staged.config.ts`
- [ ] `.editorconfig`, `.npmrc`, `.nvmrc` (`26`)
- [ ] `LICENSE` / `LICENSE.md` and a matching `license` in `package.json`
- [ ] `AGENTS.md` (+ `CLAUDE.md` a symlink to it) and a `README.md`
- [ ] `.gitignore` ignores `/.worktrees/`, `/.data/`, `node_modules/`, `coverage/`,
      build output, `.env`
- [ ] No `.mjs` / `.cjs` files and no `wrangler.jsonc` (Worker config lives in
      `nuxt.config.ts` / `nitro.config.ts` / `vite.config.ts`)

**package.json (root)**

- [ ] `"private": true`, `"type": "module"`, `license`, `repository`, `author`
- [ ] `"engines": { "node": ">=26" }` and `devEngines.runtime` node `>=26.x`
- [ ] `"packageManager": "pnpm@<current>"`, same pnpm across the org
- [ ] `"prepare": "is-ci || husky"`
- [ ] Workspace deps through `catalog:` in `pnpm-workspace.yaml`
- [ ] Scripts: `lint`, `format:check`, `typecheck`, `test`, `build` (`coverage` where
      there are tests)

**GitHub settings** (`gh api repos/geolith/<repo>`)

- [ ] Description, homepage and topics set
- [ ] `delete_branch_on_merge`, `allow_auto_merge` and `allow_update_branch` on
- [ ] Dependabot alerts (`PUT .../vulnerability-alerts`) and security updates
      (`PUT .../automated-security-fixes`) on
- [ ] Secret scanning and push protection on where the plan allows it

<!-- house:js:end -->

## Leak guard (21 Dec 2026)

The pre-push hook, `pr-merge` (its `leak_gate`) and the daily sweep block
private facts and secrets (account ids, internal Worker names, private hosts,
home paths, personal e-mails, `.env` files, upstream attribution, AI credit
lines) in every commit, with no override. **The allowlist is closed: an agent
must not add an entry to it to get a push or a merge through.** Fix the commit.
