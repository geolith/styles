# Third-party notices

geolith's code in this repository is Apache-2.0 (see `LICENSE`). A style it
builds is not written from nothing: it is the Protomaps basemap style over
geolith's tiles, and the notices below are what that carries.

## `@protomaps/basemaps` — BSD-3-Clause

This package **depends on** [`@protomaps/basemaps`](https://github.com/protomaps/basemaps)
and does not copy its code. The decision, and why:

- The licence is BSD-3-Clause (Copyright 2019-2023 Protomaps LLC, Kelso
  Cartography) — read from the repository's `LICENSE.md`, not assumed. A fork
  would be allowed, and would oblige us to carry that notice in the tree.
- What geolith needs to change is small and sits on top of the generated layer
  list: the country line, the ocean names, the water zoom, the English label
  rules, and India's boundary filter. Every one of those is a step over the
  array `layers()` returns.
- Upstream fixes to the style (a new layer, a corrected paint value, a filter
  that MapLibre accepts) reach a style here by a version bump. A fork would
  lose them, and this package exists to keep the estate's styles in one place,
  not to own the Protomaps style.

The one thing the dependency does not give is a language the library does not
list: its `language_script_pairs` carries 41, and geolith's tiles carry 50. This
package ships the 50 pairs and pushes the missing ones into that exported list
before a style is built (see `src/language.ts`). That is a permanent part of
this package, not a stopgap for an upstream change.

## The visual design — CC0

The visual design of the Protomaps basemap styles was created by Geraldine
Sarmiento for Protomaps LLC and released under
[CC0](https://creativecommons.org/publicdomain/zero/1.0/). The themes here
recolour that design (a country line, two inks, a halo); the design itself is
not ours.

## The tile schema — Tilezen

The organisation of layers and tags is adapted from the
[Tilezen](https://github.com/tilezen/vector-datasource) project, whose schema
licence is in that repository. geolith's tiles follow the Protomaps schema,
which follows Tilezen.

## Icons — MIT

The sprites a style names (`sprite`) are vendored per site from
[protomaps/basemaps-assets](https://github.com/protomaps/basemaps-assets) and
come from [tangrams/icons](https://github.com/tangrams/icons), MIT licensed:
Copyright (c) 2015-2018 Mapzen, Copyright (c) 2019 Linux Foundation.

## Fonts — SIL OFL 1.1

The glyph sets a style names (`glyphs`) are built from Noto Sans, SIL Open Font
License 1.1. A site that serves them ships `OFL.txt` beside them.

## The tiles' data

The credit line a TileJSON carries is `© OpenStreetMap contributors (ODbL),
Overture Maps Foundation`. Keep the map's attribution control on: the credit is
required on every plan, including the free one.
