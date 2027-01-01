# Changelog

## [0.4.4](https://github.com/geolith/styles/compare/v0.4.3...v0.4.4) (2027-01-01)


### Miscellaneous

* **deps:** bump the github-actions group to its newest releases ([bcbd041](https://github.com/geolith/styles/commit/bcbd04115be96c69002caba90b5aabbcf6336c10))

## [0.4.3](https://github.com/geolith/styles/compare/v0.4.2...v0.4.3) (2026-12-31)


### Documentation

* sync the house rules: every table goes through the datatable shell ([555b71a](https://github.com/geolith/styles/commit/555b71a50921341a0a6534d6a0fb40bf27f451da))
* sync the house rules: releases only move forward ([6610e92](https://github.com/geolith/styles/commit/6610e92b55ca174bc48d4c10cb3fb35f5bf69b1f))


### Miscellaneous

* **deps:** bump every dependency to its newest published version ([38bfcfe](https://github.com/geolith/styles/commit/38bfcfee715152b26060fe48d4acb77933cc250f))
* **deps:** move the maplibre-gl peer range to the newest release ([04ef30a](https://github.com/geolith/styles/commit/04ef30a2d2ad610e0f24df95421d438632ac4b5a))

## [0.4.2](https://github.com/geolith/styles/compare/v0.4.1...v0.4.2) (2026-12-27)


### Miscellaneous

* **deps:** pnpm 12.31.0 ([316dcc7](https://github.com/geolith/styles/commit/316dcc7fb0c910a70135c80d9678b44a6454335b))

## [0.4.1](https://github.com/geolith/styles/compare/v0.4.0...v0.4.1) (2026-12-26)


### Features

* draw address labels from the addresses source-layer at zoom 17 ([915b0fd](https://github.com/geolith/styles/commit/915b0fd6c09f476672102d5211c3a5e3ade6e41b))
* **style:** name the font release address, /v1/fonts/2/, in every hosted style ([559473a](https://github.com/geolith/styles/commit/559473a61f278d0ad22a7f0427284f4286da03e2))


### Bug Fixes

* bump lint-staged from 17.7.0 to 17.7.1 in the npm group ([1eb6c50](https://github.com/geolith/styles/commit/1eb6c50f0c58972b179111aec0a7f2f16c1252f6))
* draw the address label in a house ink that reads on land and roof ([8e7614e](https://github.com/geolith/styles/commit/8e7614ee1d889b84f28aeed67d46fe791fd0cf02))
* **overview:** draw the white motorway darker than the white main road ([ea16069](https://github.com/geolith/styles/commit/ea16069861a56fe2760622dfba63b96bd010c45a))
* **overview:** keep the white road colour to the overview, ramp it out by zoom 12 ([8efb3b2](https://github.com/geolith/styles/commit/8efb3b20f7749d9c9a62a79cb4d26493a1fd8dba))
* **overview:** name towns, main roads and straits in order at zoom 9 ([ae42782](https://github.com/geolith/styles/commit/ae42782df37ff60d047397c69b3532aa3670bb9d))
* **places:** draw a spot of land quieter than a town and a suburb ([444d629](https://github.com/geolith/styles/commit/444d629b0a638d983cefee547e2ce2e4226e7a64))
* **places:** keep the spot in Regular and under the suburb size from zoom 11 ([9888233](https://github.com/geolith/styles/commit/9888233dba4435444e1810dfe2e159e5a9aebb98))
* **places:** place suburbs before spots of land and keep 8 px round a suburb ([f303433](https://github.com/geolith/styles/commit/f303433da9a28ec4c05cd1c9240cade938b47970))


### Miscellaneous

* **deps:** every dependency on its newest release ([93fa4dd](https://github.com/geolith/styles/commit/93fa4dd0ca939ece15acbd21515baa5a6acec848))
* **release:** 0.4.0 ([6ba35cb](https://github.com/geolith/styles/commit/6ba35cbc9d8fdbee718251acda8251374625b677))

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
