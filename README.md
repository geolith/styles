# `@geolith/styles`

Base map styles for [geolith](https://geolith.app)'s vector tiles: six bases
(`light`, `dark`, `white`, `grayscale`, `black`, `night`), a label language for each of the
50 languages the tiles carry, and India drawn as the Survey of India map.

A style here is **data**: a MapLibre style document (JSON) built from a small record
(a base, a language, a few colours and switches). The same record builds the same
style in a page, on a server or in an editor. The tiles follow the
[Protomaps basemaps](https://github.com/protomaps/basemaps) schema, and the styles
are built on `@protomaps/basemaps`.

```bash
npm install @geolith/styles maplibre-gl
```

It needs MapLibre GL JS 6.15 or later. Node 26 or later for the build helpers.

## A map in one call

```ts
import { Map } from 'maplibre-gl';
import { buildStyle, transformRequest } from '@geolith/styles';

const source = {
  tilejson: 'https://api.geolith.app/v1/tiles/planet.json',
  key: 'gc_pk_…', // a publishable key, with your origin in its allowed origins
};

const style = buildStyle(
  { schemaVersion: 1, base: 'light', lang: 'hi' },
  { source },
);

new Map({
  container: 'map',
  style,
  transformRequest: transformRequest(source),
  center: [72.88, 19.08],
  zoom: 9,
});
```

The key travels in the `Authorization: Bearer` header on every request to the
tile origin, never in a URL. `buildStyle` returns data only, so hand it
`transformRequest(source)`; a client that cannot set a header puts a
publishable key in the URL instead with `source.keyInUrl: true`.

Keep the map's attribution control on: the tiles' licences require the credit
(`© OpenStreetMap contributors (ODbL), Overture Maps Foundation`).

## The ready styles

`light`, `dark` and `night` are complete `StyleSpecification` objects with a placeholder
key. The same documents are the JSON files `@geolith/styles/light.json`,
`@geolith/styles/dark.json` and `@geolith/styles/night.json`. Bind one to your tiles and key with `bindStyle`:

```ts
import { light, bindStyle } from '@geolith/styles';

const { style, transformRequest } = bindStyle(light, {
  tilejson: 'https://api.geolith.app/v1/tiles/planet.json',
  key: 'gc_pk_…',
});
new Map({ container: 'map', style, transformRequest });
```

## The style record

`buildStyle(record, options)` compiles a record. `validate(record)` checks it; it runs
in a browser, a Worker or Node.

| Field                 | Values                                                      | Default         | What it does                                                                                                           |
| --------------------- | ----------------------------------------------------------- | --------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `schemaVersion`       | `1`                                                         | required        | The version of the record                                                                                              |
| `base`                | `light`, `dark`, `white`, `grayscale`, `black`, `night`     | required        | The ground                                                                                                             |
| `flavour`             | a colour per Protomaps colour key                           | none            | Changes colours on the base                                                                                            |
| `theme`               | `countryInk`, `oceanInk`, `halo`, `countryLine: { color }`  | the base's      | The colours drawn over the ground                                                                                      |
| `lang`                | one of the 50 codes (`LANGUAGE_CODES`)                      | `en`            | The label language                                                                                                     |
| `labels`              | `tile`, `english`                                           | `tile`          | Country and ocean names from the tiles, or in English                                                                  |
| `labelNames`          | `single`, `with-local`                                      | `single`        | One name per place label, or the local name under it                                                                   |
| `density`             | `pois`: `none`/`few`/`all`, `labels`: `low`/`normal`/`high` | `all`, `normal` | How much is drawn                                                                                                      |
| `roadWeight`          | `thin`, `normal`, `bold`                                    | `normal`        | Road widths                                                                                                            |
| `buildings`           | `flat`, `3d`                                                | `flat`          | House fill, or `fill-extrusion` blocks from the tile's own `height` (`min_height` at the base), below the country line |
| `name`, `description` | text up to 80 and 280 characters                            | none            | Not drawn                                                                                                              |

With a label language chosen (say `hi`), the Protomaps style draws the chosen name and,
under it, the place's local name when its script differs ("मुंबई" over "Mumbai").
`single` draws the chosen name only, and the local name where the language has none, so a
label is never empty. `with-local` draws both. `houseRecord(base)` is the record of a base
as the geolith sites draw it.

`validate` refuses an unknown field, a value outside its list, a record over 8 KB, a style
that names a host that is not geolith's, and any record that would hide India's border:

```ts
import { validate } from '@geolith/styles';

const { ok, problems } = validate({
  schemaVersion: 1,
  base: 'dark',
  lang: 'ta',
});
```

`styleRecordSchema` and `@geolith/styles/style-record.schema.json` are the record's JSON
Schema, for a form or a store.

### House numbers (`addresses` option)

By default `address_label` draws house numbers from the tiles' `buildings`
source-layer from zoom 18 (`kind = address`, `addr_housenumber`), as 0.4.0 did.
That is a source-layer of the live planet tiles. Pass `addresses: true` to
`buildStyle` (or `buildLayers`) to read the separate `addresses` source-layer
from zoom 17 instead: the tiles must carry it (geolith planet tiles built
with geolith PR #28: Overture `addresses/address` and OSM `addr:housenumber`
points at zoom 15); a tile without that layer draws no house numbers at all
in this mode. Either mode draws one address label, never both, and keeps the
theme's house-number ink.

## Languages

`LANGUAGES` lists the 50 codes with their English names and their scripts.
Forty-one are the Protomaps list. The nine Indian languages beyond it are Tamil (`ta`),
Bengali (`bn`), Telugu (`te`), Kannada (`kn`), Malayalam (`ml`), Gujarati (`gu`), Punjabi
(`pa`), Odia (`or`) and Assamese (`as`); this package declares their scripts itself.
MapLibre GL JS 6.15 and later draw these scripts with the browser's own fonts.

A label shows the name the tile carries in that language. Where the tiles do not carry one
yet, the label shows the place's local name.

## The night look

`night` is a dark map made to be read, not a dark map made darker. The land is a slate
blue (`#363f56`), never black. The roads are darker than the land (a minor street is 1.50:1
against it, a main road 1.65:1, a highway 1.80:1), so the network is a dark channel cut into
it without a heavy lattice, and each class is wider than the Protomaps width, so it survives
the tilt of a 3D view.
Buildings are a little lighter than the land (`#474c67`, 1.25:1) and opaque, so the roof is
exactly that colour and sits under the roads in attention. The ocean is a deep navy
(`#18235f`), darker than the land (1.39:1) and the calmest area of a world view; water in a
city (`#1d2552`) is the same lightness with less chroma, the two blended between zoom 6 and
12, so a river never outshouts a road or a name. Parks are a muted green as light as the land,
so a minor street keeps 1.5:1 against them.
Every name is 4.5:1 or better against the grounds it sits on.

It is a Protomaps flavour of this package's own (`NIGHT_FLAVOUR`, `src/night.ts`) plus the
paint and layout a colour cannot say: road widths, uppercase and wide-spaced place and road
names, and a soft blue-white ink for the local-script line of a place name. It draws the
`dark` sprite sheet. The layers are the dark look's, one for one, and India's boundary layers
are the dark look's too: only the colour of the country line differs.

Two things the night look still wants from outside this package:

- **A badge sprite.** The dark sprite's icons are a dark tile with a coloured pictogram. The
  night look wants a filled round badge per class colour with a white pictogram (the table
  is in pull request #26). The names are already drawn in those colours, lightened.
- **Bold.** The font stacks the API serves are Regular, Medium and Italic; the night look
  writes neighbourhood names in Medium.

## The tile source and the key

A map reads a **TileJSON URL**: MapLibre takes the tile template, the zooms and the credit
from it. A host that proxies tiles itself can name the template instead
(`tiles: ['https://…/{z}/{x}/{y}.mvt']`).

- A **publishable** key (`gc_pk_…`) travels in the `Authorization: Bearer` header
  like any other key: `bindStyle` (and `tileSource`) returns a `transformRequest` that
  sends it to the tile origin, so the URLs stay clean and a shared cache has one key.
  It is locked to the origins you allow, which is why it may sit in a page. For a client
  that cannot set a header, `keyInUrl: true` puts a publishable key in the URLs as
  `?api_key=`. The ready JSON documents (`light.json`, `dark.json`, `night.json`) do this
  with a placeholder key, since a JSON document cannot set a header.
- A **secret** key (`gc_sk_…`) never goes in a URL, whatever `keyInUrl` says. Do not
  use a secret key in a web page.

Fonts and sprites come from `https://api.geolith.app/v1/fonts/2` (the `2` is the font release) and `/v1/sprites`. They need
no key, they answer any origin, and they are not counted. To serve them yourself, pass
`assets: 'https://your.site'`, the origin that holds `/basemap/fonts` and `/basemap/sprites`.

## The `geolith://` helper

`@geolith/styles/maplibre` registers a `geolith://` scheme with MapLibre, so a style is
an address rather than a URL: the helper resolves it against geolith's API and sends your
key in the `Authorization` header, never in a URL. Register the scheme once, with the same
MapLibre module your map uses, then name an address as the style.

From npm, with a bundler:

```bash
npm install @geolith/styles maplibre-gl
```

```ts
import * as maplibregl from 'maplibre-gl';
import { geolith } from '@geolith/styles/maplibre';

geolith.use(maplibregl, { accessToken: 'gc_pk_…' }); // a publishable key
new maplibregl.Map({ container: 'map', style: 'geolith://styles/house/light' });
```

Without a bundler, serve MapLibre's ESM build and this package's `dist` files, and map
the two names in the page:

```html
<script type="importmap">
  {
    "imports": {
      "maplibre-gl": "/vendor/maplibre-gl/maplibre-gl.mjs",
      "@geolith/styles/maplibre": "/vendor/geolith-styles/maplibre.js"
    }
  }
</script>
<script type="module">
  import * as maplibregl from 'maplibre-gl';
  import { geolith } from '@geolith/styles/maplibre';

  geolith.use(maplibregl, { accessToken: 'gc_pk_…' });
  new maplibregl.Map({
    container: 'map',
    style: 'geolith://styles/house/light',
  });
</script>
```

The key is the access token. It goes on every request to geolith's API for the style,
the TileJSON and the tiles; a secret key (`gc_sk_…`) is refused in a page before any
request. An address is `geolith://styles/<id>[@<version>]`, `geolith://styles/house/<base>`
with an optional `?lang=<code>` and `?labels=tile|english`, `geolith://tiles/<set>.json`,
or a tile as `geolith://tiles/<set>/<z>/<x>/<y>.mvt`. `docs/geolith-addresses.md` is the
full grammar.

## India

India is always drawn as the Survey of India map. The tiles carry the Survey of India outline
as their country line, and a style built here hides any other claimant's marked line inside
India's box. A record cannot change this: the country line takes a colour and nothing else,
and `validate` refuses a record that makes India's line too faint to see against the ground.

## Licence

Apache-2.0. The styles are built on `@protomaps/basemaps` (BSD-3-Clause); the design is CC0,
the icons MIT and the fonts SIL OFL 1.1. See `NOTICE`.
