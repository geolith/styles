# Changelog

## [0.3.0](https://github.com/geolith/styles/compare/v0.2.1...v0.3.0) (2026-12-18)


### ⚠ BREAKING CHANGES

* a publishable key is sent in the `Authorization` header by default, through `transformRequest`, not in the tile URLs as `?api_key=`; `keyInUrl: true` opts back into URL keys for clients that cannot set a header

### Features

* **source:** the Authorization header is the default for every key, and `keyInUrl` is the explicit URL opt-in

## [0.2.1](https://github.com/geolith/styles/compare/v0.2.0...v0.2.1) (2026-12-14)


### Miscellaneous

* **deps:** every dependency on its latest release ([a5a89f9](https://github.com/geolith/styles/commit/a5a89f9feb5f77065491b79f2b04ea6b7ba2f096))
* **deps:** every dependency on its latest release ([33bde9e](https://github.com/geolith/styles/commit/33bde9e5653afc2bdeb6e2615c7dae45f0530a2f))

## [0.2.0](https://github.com/geolith/styles/compare/v0.1.0...v0.2.0) (2026-12-13)


### Features

* **maplibre:** geolith:// addresses for MapLibre, accessToken, shipped in 0.2.0 ([7f941bf](https://github.com/geolith/styles/commit/7f941bfc304ade007c265fb72299b9e529b8c845))


### Bug Fixes

* **package:** node10 resolves every subpath, and attw runs the esm-only profile ([d6d0872](https://github.com/geolith/styles/commit/d6d08721b506bb719e39a78de73a61a3c2729525))
* **package:** node10 resolves every subpath, and attw runs the esm-only profile ([2701900](https://github.com/geolith/styles/commit/27019007a49c7a14892099c1d347194690252faf))


### Documentation

* **readme:** the geolith:// helper's usage, with and without a bundler ([a419765](https://github.com/geolith/styles/commit/a419765d9f02e082637aff3329779db57fdb19bd))
* **readme:** the geolith:// helper's usage, with and without a bundler ([55cce2c](https://github.com/geolith/styles/commit/55cce2cf93e55018588080f8924fc6e5dd01e07a))


### Miscellaneous

* the geolith:// helper ships in 0.2.0, not before ([cf8ccdf](https://github.com/geolith/styles/commit/cf8ccdf8ba359233826828f40f01d01bf41290f9))

## [0.1.0](https://github.com/geolith/styles/compare/v0.1.0-pre.5...v0.1.0) (2026-12-13)

First public release of `@geolith/styles`: five base styles (`light`, `dark`, `white`,
`grayscale`, `black`), a label language for each of the 50 languages the tiles carry,
India drawn as the Survey of India map, and `validate` for a style record.

### Features

* first public release of @geolith/styles, five bases and 50 label languages ([8320a4f](https://github.com/geolith/styles/commit/8320a4faf851a44b6c8913d347bbde1755fc656b))

## Before 0.1.0

0.1.0 is the first public release of `@geolith/styles`. Before it, five GitHub
pre-releases (`v0.1.0-pre.1` to `v0.1.0-pre.5`) carried the package to the geolith
sites that already run it: five base styles, a label language for each of the 50
languages the tiles carry, India drawn as the Survey of India map, `validate` for a
style record, and the fonts and sprites served with CORS from the API. Their release
notes are on GitHub.
