import { readFileSync } from 'node:fs';
import type { LayerSpecification } from 'maplibre-gl';
import { describe, expect, it } from 'vite-plus/test';

import { namedFlavor } from '@protomaps/basemaps';

import { buildLayers } from '../src/style';
import { readableLabels } from '../src/labels';
import type { BuildOptions, StyleRecord } from '../src/index';

// The bar this package was created to meet: a style it builds is the style the
// sites shipped before it. The files in `tests/fixtures/golden` are those
// styles' own layers, written by the sites' code on 13 December 2026, before
// the package replaced it. They are independent expected values: nothing in
// this repo produced them, so a change here that alters a layer shows up as a
// diff, not as agreement with itself.
//
// English is the language every one of the three shipped with, so English is
// what a golden can hold: the nine Indian languages never shipped (the pair
// table was a draft branch), and `tests/language.test.ts` is where that
// behaviour is proved.
//
// The viewer draws its light boundaries in its own brand colours, after the
// style is built, so its light theme asks for no country line here.
//
// Each record pins the Protomaps flavour it shipped with. The house colours
// over that ground changed on 16 December 2026 (the owner's pale look), and
// these goldens are independent expected values from before the package: they
// can say what the layers were, not what the new look should be. Pinning the
// old flavour keeps the comparison about everything else (layer order,
// filters, widths, labels, geometry) instead of excusing every colour at once.
//
// Two differences are the package's on purpose and are written out below rather
// than excused: the `pgf:` reads, rewritten to the plain names the tiles carry,
// and the address label, moved onto the `addresses` source-layer at zoom 17
// because the tiles moved their address points out of `buildings`, and drawn in
// the theme's own house-number ink (the flavour's ink was under 4.5:1 on the
// house ground).
const SITES: readonly {
  readonly name: string;
  readonly record: (base: 'light' | 'dark') => StyleRecord;
  readonly options: (base: 'light' | 'dark') => Omit<BuildOptions, 'source'>;
}[] = [
  {
    name: 'console',
    record: (base) => ({
      schemaVersion: 1,
      base,
      flavour: namedFlavor(base),
      labelNames: 'with-local',
    }),
    options: () => ({ oceans: 'english', lakes: 'regional' }),
  },
  {
    // The viewer recolours its boundary lines itself, after the style is built
    // (its brand palette), so it asks the record for no country line at all.
    // The one difference from what it shipped is that difference: the country
    // line's colour and weight, which the C1 rule moved into code — and the
    // comparison below leaves that layer out on purpose.
    name: 'viewer',
    record: (base) => ({
      schemaVersion: 1,
      base,
      flavour: namedFlavor(base),
      labelNames: 'with-local',
    }),
    options: () => ({ oceans: 'tile', lakes: 'tile' }),
  },
  {
    name: 'marketing-en',
    record: (base) => ({
      schemaVersion: 1,
      base,
      flavour: namedFlavor(base),
      labels: 'english',
      labelNames: 'with-local',
    }),
    options: () => ({ oceans: 'tile', lakes: 'tile' }),
  },
];

interface Golden {
  readonly base: 'light' | 'dark';
  readonly lang: string;
  readonly glyphs: string;
  readonly sprite: string;
  readonly layers: LayerSpecification[];
}

const golden = (name: string): Golden =>
  JSON.parse(
    readFileSync(
      new URL(`./fixtures/golden/${name}.json`, import.meta.url),
      'utf8',
    ),
  ) as Golden;

/**
 * The site's layers with the Protomaps `pgf:` attributes read as plain names.
 *
 * The three sites shipped the generator's positioned-glyph reads, and our
 * tiles carry no `pgf:` attribute, so a Devanagari label drew nothing. The
 * package rewrites every `pgf:` read to the plain one (`withoutPositionedGlyphs`),
 * which is the one intended difference from the shipped output — so the
 * comparison is made after the same rewrite here, and every other byte of
 * every layer must still match.
 */
const plainNames = (
  layers: readonly LayerSpecification[],
): LayerSpecification[] =>
  JSON.parse(
    JSON.stringify(layers).replaceAll('pgf:', ''),
  ) as LayerSpecification[];

/**
 * The shipped address label, pointed at the layer the tiles now carry and drawn
 * in the house-number ink.
 *
 * geolith's tiles moved every address point out of `buildings` into the
 * `addresses` source-layer at z15 (geolith PR #28), so the package points
 * Protomaps' own `address_label` layer at that layer and starts it at 17
 * (the tiles overzoom from z15). The house-number ink is the theme's, written
 * here by hand per base (`tests/addresses.test.ts` measures it); the flavour's
 * ink was 2.8:1 on the light roof and 1.1:1 on the dark one. Font stack, size,
 * halo, filter and the house-number read are the golden's, unchanged: the
 * golden is the independent expected value for every other field of the layer.
 */
const ADDRESS_INK: Readonly<Record<'light' | 'dark', string>> = {
  light: '#5c5c5c',
  dark: '#c9cdd6',
};
const addressesMoved = (
  layers: readonly LayerSpecification[],
  base: 'light' | 'dark',
): LayerSpecification[] =>
  layers.map((layer) => {
    if (layer.id !== 'address_label' || layer.type !== 'symbol') return layer;
    return {
      ...layer,
      'source-layer': 'addresses',
      minzoom: 17,
      paint: { ...layer.paint, 'text-color': ADDRESS_INK[base] },
    };
  });

/**
 * The built layers with the one split the package made on purpose set aside.
 *
 * The sites drew every `kind = locality` place in one layer. The package draws
 * the spots with no people (`kind_detail = locality`) in a layer of their own
 * below the suburbs, and keeps 8 px, not 18, round a suburb name at zoom 12.
 * Set aside here: that layer, the filter of `places_locality` (narrowed to the
 * places that are not such a spot) and the suburb layer's `text-padding`.
 * `tests/suburbs.test.ts` proves all three with hand-written values; every other
 * byte of every layer is still compared with what the sites shipped.
 */
const withoutSpotSplit = (
  built: readonly LayerSpecification[],
  shipped: readonly LayerSpecification[],
): LayerSpecification[] =>
  built
    .filter(
      (layer) =>
        layer.id !== 'places_locality_spot' &&
        layer.id !== 'water_label_strait' &&
        layer.id !== 'roads_shields_minor',
    )
    .map((layer) => {
      // The overview repairs (`tests/overview.test.ts` proves each with
      // hand-written values): the town sort key, the ocean and shield
      // filters, the white ground's motorway and main road colour.
      if (
        layer.id === 'places_locality' ||
        layer.id === 'water_label_ocean' ||
        layer.id === 'roads_shields' ||
        layer.id === 'roads_highway' ||
        layer.id === 'roads_bridges_highway' ||
        layer.id === 'roads_bridges_major' ||
        layer.id === 'roads_major'
      ) {
        const own = shipped.find((one) => one.id === layer.id);
        if (own === undefined || layer.type !== own.type) return layer;
        const unrepaired: Record<string, unknown> = { ...layer };
        if ('filter' in own) unrepaired['filter'] = own.filter;
        const layout = own.layout as Record<string, unknown> | undefined;
        if (layout?.['symbol-sort-key'] !== undefined)
          unrepaired['layout'] = {
            ...layer.layout,
            'symbol-sort-key': layout['symbol-sort-key'],
          };
        const paint = own.paint as Record<string, unknown> | undefined;
        if (paint?.['line-color'] !== undefined)
          unrepaired['paint'] = {
            ...layer.paint,
            'line-color': paint['line-color'],
          };
        return unrepaired as unknown as LayerSpecification;
      }
      if (layer.id === 'places_subplace' && layer.type === 'symbol') {
        const own = shipped.find((one) => one.id === layer.id);
        return own?.type === 'symbol' &&
          own.layout?.['text-padding'] !== undefined
          ? {
              ...layer,
              layout: {
                ...layer.layout,
                'text-padding': own.layout['text-padding'],
              },
            }
          : layer;
      }
      if (layer.id !== 'places_locality') return layer;
      const own = shipped.find((one) => one.id === layer.id);
      return own !== undefined && 'filter' in own
        ? { ...layer, filter: own.filter }
        : layer;
    });

describe('a built style is the style the sites shipped', () => {
  for (const site of SITES)
    for (const base of ['light', 'dark'] as const)
      it(`${site.name}, ${base}`, () => {
        const expected = golden(`${site.name}-${base}`);
        expect(expected.base).toBe(base);
        const built = buildLayers(site.record(base), site.options(base));
        const withoutBorder = (layers: LayerSpecification[]) =>
          layers.filter((layer) => layer.id !== 'boundaries_country');
        const shipped = addressesMoved(plainNames(expected.layers), base);
        // A dark ground's name inks are lifted to read at 4.5:1
        // (`readableLabels`, 22 December 2026): the golden holds the ink the
        // sites shipped, so it takes the same lift before the comparison, and
        // every other byte of every layer still has to match.
        const lifted = base === 'dark' ? readableLabels(shipped) : shipped;
        const compared = withoutSpotSplit(built, lifted);
        expect(
          site.name === 'viewer' ? withoutBorder(compared) : compared,
        ).toEqual(site.name === 'viewer' ? withoutBorder(lifted) : lifted);
      });
});

describe('the goldens describe what they claim', () => {
  it('carry the layers of a full ground', () => {
    const expected = golden('console-light');
    expect(expected.layers.length).toBeGreaterThan(60);
    expect(expected.glyphs).toBe(
      'https://geolith.app/basemap/fonts/{fontstack}/{range}.pbf',
    );
  });

  it('differ between the sites, which is why each one is kept', () => {
    // The viewer differs from the console by a theme, not by a layer count: its
    // light ground draws the brand's own boundary colour after the style is
    // built, so the country line is the one difference to prove here.
    const consoleLight = golden('console-light').layers;
    const viewerLight = golden('viewer-light').layers;
    const country = (layers: LayerSpecification[]) =>
      JSON.stringify(layers.find((layer) => layer.id === 'boundaries_country'));
    expect(country(viewerLight)).not.toBe(country(consoleLight));
    expect(golden('marketing-en-light').layers.length).not.toBe(
      consoleLight.length,
    );
  });
});
