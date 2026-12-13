// The picture bar for replacing a site's own style with this package.
//
// For each variant, at three places and three zooms, the style the package
// builds is drawn next to the style it replaces, over the same tiles, and the
// pixels that differ are counted. The expected values are written here by hand:
//
//  - the style the site shipped is drawn as it shipped, except that its `pgf:`
//    attribute reads become plain name reads: the one difference the package
//    makes on purpose, because our tiles carry no `pgf:` attribute and a
//    Devanagari label drew nothing (`withoutPositionedGlyphs`). Without that
//    rewrite Delhi at z15 differs by 2 pixels, which is exactly that label;
//  - the viewer and the three plain bases also differ in ONE layer on purpose,
//    the house country line (India's border is drawn by code, not recoloured by
//    a site): it is removed from both sides for those variants, so the rest of
//    the map is shown equal;
//  - the allowed difference is NOISE_PIXELS, not zero: the renderer itself
//    flickers by one pixel now and then at Chennai z15 (the same layers drawn
//    in two runs differed by 0 px in one and 1 px in the other). A real change
//    is thousands of pixels: moving the house line's colour by one
//    step in one channel gives 4,640.
//
// The first run reads the tiles from the network and keeps each range in
// `.cache/`; later runs read the disk. Run it with `pnpm test:render`.
import { test, expect } from '@playwright/test';

import { PLACES, ZOOMS, compare, startHarness } from './harness.mjs';
import { variants } from './variants.mjs';

/** The renderer's own flicker, out of 480,000 pixels a render. */
const NOISE_PIXELS = 4;

/** The shipped layers with `pgf:` reads as plain name reads (the intended difference). */
const plainNames = (layers) =>
  JSON.parse(JSON.stringify(layers).replaceAll('pgf:', ''));

let harness;
test.beforeAll(async () => {
  harness = await startHarness({
    cacheDir: new URL('../../.cache/render-tiles', import.meta.url).pathname,
  });
});
test.afterAll(async () => {
  await harness?.stop();
});

const drawn = (layers, drop) =>
  drop === null ? layers : layers.filter((layer) => layer.id !== drop);

for (const variant of variants())
  for (const [placeId, place] of Object.entries(PLACES))
    for (const zoom of ZOOMS)
      test(`${variant.name} at ${place.name} z${zoom} matches ${variant.reference}${variant.intended === null ? '' : ` (less ${variant.intended})`}`, async () => {
        const view = { center: place.center, zoom };
        const before = await harness.render(
          {
            ...variant.style,
            layers: drawn(plainNames(variant.oldLayers), variant.intended),
          },
          view,
        );
        const after = await harness.render(
          {
            ...variant.style,
            layers: drawn(variant.style.layers, variant.intended),
          },
          view,
        );
        expect({ mapErrors: [...before.errors, ...after.errors] }).toEqual({
          mapErrors: [],
        });
        const diff = compare(before.png, after.png);
        expect({
          place: placeId,
          zoom,
          withinNoise: diff.pixels <= NOISE_PIXELS,
          differingPixels: diff.pixels,
        }).toEqual({
          place: placeId,
          zoom,
          withinNoise: true,
          differingPixels: diff.pixels,
        });
      });
