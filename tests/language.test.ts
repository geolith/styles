import { language_script_pairs } from '@protomaps/basemaps';
import { beforeAll, describe, expect, it } from 'vite-plus/test';

import {
  INDIC_CODES,
  LANGUAGE_CODES,
  LANGUAGES,
  isIndicLanguage,
  isSupportedLanguage,
  knownToLibrary,
  languagePair,
  registerLanguagePairs,
} from '../src/language';
import { buildLayers } from '../src/style';

/** The label expression the style draws a place's name with. */
function placeLabel(lang: string | undefined): string {
  const layers = buildLayers({
    schemaVersion: 1,
    base: 'light',
    lang,
    labelNames: 'with-local', // the script pairs live in the two-line label
  });
  const layer = layers.find((one) => one.id === 'places_locality');
  expect(layer).toBeDefined();
  const layout = layer?.layout as Record<string, unknown> | undefined;
  return JSON.stringify(layout?.['text-field']);
}

beforeAll(() => {
  registerLanguagePairs();
});

describe('the languages the tiles carry', () => {
  it('lists 50 codes: the Protomaps 41, then the nine Indian ones', () => {
    expect(LANGUAGE_CODES).toHaveLength(50);
    expect(LANGUAGE_CODES[0]).toBe('ar');
    expect(LANGUAGE_CODES[40]).toBe('zh-Hant');
    expect(LANGUAGE_CODES.slice(41)).toEqual([...INDIC_CODES]);
  });

  it('names every language, with the script the tiles write', () => {
    for (const pair of LANGUAGES)
      expect(pair.full_name.length).toBeGreaterThan(0);
    // Java's spelling, which the tile builder's `script_of` ports: Odia is
    // Oriya, and Assamese is written in Bengali.
    expect(languagePair('or')?.script).toBe('Oriya');
    expect(languagePair('as')?.script).toBe('Bengali');
    expect(languagePair('pa')?.script).toBe('Gurmukhi');
  });

  it('keeps plain `zh` out: the tiles write the two script variants', () => {
    expect(isSupportedLanguage('zh')).toBe(false);
    expect(isSupportedLanguage('zh-Hans')).toBe(true);
    expect(isSupportedLanguage('zh-Hant')).toBe(true);
  });

  it('knows which codes are the nine Indian languages', () => {
    for (const code of INDIC_CODES) expect(isIndicLanguage(code)).toBe(true);
    for (const code of ['en', 'hi', 'ar', 'zh-Hant'])
      expect(isIndicLanguage(code)).toBe(false);
    expect(isIndicLanguage(undefined)).toBe(false);
  });

  it('knows which codes the library carried before this package ran', () => {
    // The library's own list has the 41, so `en` is known without us; the nine
    // are what `registerLanguagePairs` adds (the tests above ran it, so the
    // pre-registration state of the nine is asserted in a fresh process by
    // `scripts/check-dist.js`, which imports the built module first).
    expect(knownToLibrary('en')).toBe(true);
    expect(knownToLibrary('zh-Hant')).toBe(true);
  });
});

describe('a label in one of the nine', () => {
  it('draws Tamil with the Tamil script test, not the Latin one', () => {
    const tamil = placeLabel('ta');
    // The right branch: the target script compared to the segment's own.
    expect(tamil).toContain('["!=",["get","script"],"Tamil"]');
    expect(tamil).toContain('["get","name:ta"]');
  });

  it('draws Odia with Oriya and Assamese with Bengali', () => {
    expect(placeLabel('or')).toContain('"Oriya"');
    expect(placeLabel('as')).toContain('"Bengali"');
  });

  it('leaves English alone', () => {
    const english = placeLabel('en');
    expect(english).not.toContain('"Tamil"');
    expect(english).not.toContain('"Oriya"');
  });

  it('draws a Tamil style without the English label overlay', () => {
    // The site's English policy hides the tile's country names and draws its
    // own from English points; a Tamil map must keep the tile's own names, so
    // it never carries that overlay.
    const tamil = buildLayers({ schemaVersion: 1, base: 'light', lang: 'ta' });
    const english = buildLayers({
      schemaVersion: 1,
      base: 'light',
      labels: 'english',
    });
    expect(english.some((layer) => layer.id === 'labels_country_en')).toBe(
      true,
    );
    expect(tamil.some((layer) => layer.id === 'labels_country_en')).toBe(false);
  });

  it('leaves Japanese on the mixed-script branch', () => {
    // Japan mixes Han, Hiragana and Katakana, so it is the one language with
    // no single script to test for.
    expect(placeLabel('ja')).not.toContain('"Tamil"');
    expect(languagePair('ja')?.script).toBe('');
  });
});

describe('the registration', () => {
  it('pushes the nine pairs once, however often it is called', () => {
    const before = language_script_pairs.length;
    registerLanguagePairs();
    registerLanguagePairs();
    expect(language_script_pairs.length).toBe(before);
  });

  it('never carries a code twice in the library list', () => {
    const codes = language_script_pairs.map((pair) => pair.lang);
    expect(codes.length).toBe(new Set(codes).size);
  });

  it('carries all 50 codes afterwards', () => {
    const codes = new Set(language_script_pairs.map((pair) => pair.lang));
    for (const code of LANGUAGE_CODES) expect(codes.has(code)).toBe(true);
  });
});
