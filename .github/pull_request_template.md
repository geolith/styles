## What changed

## Why

## Gates (paste the exit codes)

```
pnpm lint
pnpm format
pnpm typecheck
pnpm test
pnpm build
```

## Blast radius

<!-- House rule "Blast radius before a change". Write every part; `bin/pr-merge` refuses a
     search-path PR while a part is empty. A change that makes one country better and
     another worse does not merge.
     Paths — every country, language, script, layer and product the changed code reaches,
     not only the region the feedback came from.
     Scope — the gate that limits the change (country, script, layer), or the reason a
     global change is safe.
     Shared numbers — the statistics that move: term frequency, record count, importance,
     text length.
     Proof — the measured result on every region of the regression gate, the diacritics
     set and the live-index reader test, with every changed query listed. For a style, the
     layers the change reaches and the render comparison that proves them. -->

- **Paths** —
- **Scope** —
- **Shared numbers** —
- **Proof** —

## Contract

- [ ] No host, bucket, account id, key or private repo name in this diff
- [ ] A style is data: no page, route or component logic in a style document
- [ ] India is drawn as the Survey of India map, and the border tests move with the code
