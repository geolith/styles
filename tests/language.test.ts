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
  const layers = buildLayers({ schemaVersion: 1, base: 'light', lang });
  const layer = layers.find((one) => one.id === 'places_locality');
  expect(layer).toBeDefined();
  return JSON.stringify(layer?.layout?.['text-field']);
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
    for (const pair of LANGUAGES) expect(pair.full_name.length).toBeGreaterThan(0);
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

  it('knows which codes the library already carried', () => {
    for (const code of ['ar', 'en', 'hi', 'zh-Hant'])
      expect(knownToLibrary(code)).toBe(true);
    for (const code of INDIC_CODES) expect(knownToLibrary(code)).toBe(false);
  });
});

describe('a label in one of the nine', () => {
  it('draws Tamil with the Tamil script test, not the Latin one', () => {
    const tamil = placeLabel('ta');
    expect(tamil).toContain('"Tamil"');
    // The stock fallback: `["has","script"]` means "the name is not Latin",
    // which draws `name:ta` above the local name on two lines.
    expect(tamil).not.toContain('["has","script"]');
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
