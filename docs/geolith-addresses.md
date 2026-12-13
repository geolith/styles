# `geolith://` addresses

One definition for every implementation: the MapLibre helper in this package
(`@geolith/styles/maplibre`) and geolith's own renderer. An implementation that
disagrees with this file is wrong, not the file. Status: **prototype**, 13 Dec 2026.

An address names a style or a tile resource on geolith's API. It carries **no
key**: the key is the access token the caller sets once, and it travels in a
header.

## Grammar

```
address   = "geolith://" ( styles / tiles )

styles    = "styles/" ( house / saved )
house     = "house/" base [ "?" param *( "&" param ) ]
param     = "lang=" lang / "labels=" ( "tile" / "english" )      ; each at most once
base      = "light" / "dark" / "white" / "grayscale" / "black"
lang      = 2*3 lower [ "-" Upper 3lower ]                       ; ta, hi, zh-Hans
saved     = id [ "@" version ]
id        = 26 ( DIGIT / "A".."H" / "J" / "K" / "M" / "N" / "P".."T" / "V".."Z" )
version   = ( "1".."9" ) 0*3 DIGIT                               ; 1 to 9999

tiles     = "tiles/" ( set ".json" / set "/" z "/" x "/" y ".mvt" )
set       = lower 0*31 ( lower / DIGIT / "-" )                   ; planet, india
z         = integer 0 to 22
x, y      = integer 0 to 2^22, no leading zero
```

Anything else is **refused** with an error that names the address and the
reason. No address has a fragment (`#`), a second `?`, or a query other than the
house style's. A query with `api_key`, or any key, is refused like any other
unknown parameter. The scheme is lower case. An id is upper case: a lower-case
id is refused, not folded.

## Resolution

`API` is the API origin, `https://api.geolith.app` unless the implementation is
configured otherwise (a test, a self-hosted gateway).

| Address                                       | Resolves to                                             | Exists today                                          |
| --------------------------------------------- | ------------------------------------------------------- | ----------------------------------------------------- |
| `geolith://styles/house/<base>[?lang&labels]` | `API/v1/styles/house/<base>.json[?lang&labels]`         | yes                                                   |
| `geolith://styles/<id>@<n>`                   | `API/v1/styles/<id>@<n>.json`                           | yes                                                   |
| `geolith://styles/<id>`                       | `API/v1/styles/<id>.json`: the latest published version | **no**: needs a gateway route (see the decision note) |
| `geolith://tiles/<set>.json`                  | `API/v1/tiles/<set>.json`                               | yes                                                   |
| `geolith://tiles/<set>/<z>/<x>/<y>.mvt`       | `API/v1/tiles/<set>/<z>/<x>/<y>.mvt`                    | yes                                                   |

The query of a house address is kept in the order `lang`, then `labels`.

## The credential

- The access token is a publishable key (`gc_pk_…`), set once per page:
  `geolith.accessToken = '…'`, or in the call that registers the scheme.
- **A client library that runs in a web page refuses a secret key** (`gc_sk_…`):
  a secret key in a page is a leak. A server-side renderer may accept either.
- The token is sent as `Authorization: Bearer <token>` on every request to the
  API origin for a style, a TileJSON or a tile. It is **never** put in a URL, a
  log line or an error message, and never sent to another origin.
- Fonts and sprites need no key and are not sent one.

## What a style and a TileJSON look like after resolution

The document is the API's, with one change, made by the implementation: every
source `url` of the form `API/v1/tiles/<set>.json` becomes
`geolith://tiles/<set>.json`, and every tile template
`API/v1/tiles/<set>/{z}/{x}/{y}.mvt` (with any query dropped) becomes
`geolith://tiles/<set>/{z}/{x}/{y}.mvt`. A TileJSON's `tiles` become the same
template. The effect is that every tile request goes through the implementation,
which adds the header. Any other URL (fonts, sprites, another tile host) is left
as it is.

## Counting

A style fetched with the token is the one request that can be counted as a map
load: one address resolved with a token is one map. Today the API counts nothing
for a style document; the tiles it names are counted as tiles. This file does not
change that: it says only that the token is on the style request, so the server
can decide.

## Errors

| Case                    | Behaviour                                        |
| ----------------------- | ------------------------------------------------ |
| Not in the grammar      | refused before any request, `AddressError`       |
| No access token         | refused before any request                       |
| Secret key in a page    | refused before any request                       |
| The API answers not 2xx | the error carries the status; nothing is retried |
