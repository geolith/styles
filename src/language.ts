import { language_script_pairs } from '@protomaps/basemaps';

/** One label language, and the script its names are written in. */
export interface LanguagePair {
  /** The tile attribute suffix: `ta` for `name:ta`. */
  readonly lang: string;
  /** The language's own name, in English. */
  readonly full_name: string;
  /** The Unicode script, spelled as the tiles' `script` attribute spells it. */
  readonly script: string;
}

/**
 * The 50 language codes geolith's planet tiles carry, in the order the tiles
 * write them: the 41 of `@protomaps/basemaps`, then the nine Indian languages
 * the builder keeps after them.
 *
 * `zh` is deliberately absent: the tiles write `zh-Hans` and `zh-Hant`, and
 * plain `zh` fills both at build time.
 */
export const LANGUAGES: readonly LanguagePair[] = [
  { lang: 'ar', full_name: 'Arabic', script: 'Arabic' },
  { lang: 'cs', full_name: 'Czech', script: 'Latin' },
  { lang: 'bg', full_name: 'Bulgarian', script: 'Cyrillic' },
  { lang: 'da', full_name: 'Danish', script: 'Latin' },
  { lang: 'de', full_name: 'German', script: 'Latin' },
  { lang: 'el', full_name: 'Greek', script: 'Greek' },
  { lang: 'en', full_name: 'English', script: 'Latin' },
  { lang: 'es', full_name: 'Spanish', script: 'Latin' },
  { lang: 'et', full_name: 'Estonian', script: 'Latin' },
  { lang: 'fa', full_name: 'Persian', script: 'Arabic' },
  { lang: 'fi', full_name: 'Finnish', script: 'Latin' },
  { lang: 'fr', full_name: 'French', script: 'Latin' },
  { lang: 'ga', full_name: 'Irish', script: 'Latin' },
  { lang: 'he', full_name: 'Hebrew', script: 'Hebrew' },
  { lang: 'hi', full_name: 'Hindi', script: 'Devanagari' },
  { lang: 'hr', full_name: 'Croatian', script: 'Latin' },
  { lang: 'hu', full_name: 'Hungarian', script: 'Latin' },
  { lang: 'id', full_name: 'Indonesian', script: 'Latin' },
  { lang: 'it', full_name: 'Italian', script: 'Latin' },
  // Japanese mixes Han, Hiragana, Katakana and Latin in one name, so the style
  // cannot test for a single script; upstream leaves it empty and the label
  // expression takes the mixed-script branch.
  { lang: 'ja', full_name: 'Japanese', script: '' },
  { lang: 'ko', full_name: 'Korean', script: 'Hangul' },
  { lang: 'lt', full_name: 'Lithuanian', script: 'Latin' },
  { lang: 'lv', full_name: 'Latvian', script: 'Latin' },
  { lang: 'ne', full_name: 'Nepali', script: 'Devanagari' },
  { lang: 'nl', full_name: 'Dutch', script: 'Latin' },
  { lang: 'no', full_name: 'Norwegian', script: 'Latin' },
  { lang: 'mr', full_name: 'Marathi', script: 'Devanagari' },
  { lang: 'mt', full_name: 'Maltese', script: 'Latin' },
  { lang: 'pl', full_name: 'Polish', script: 'Latin' },
  { lang: 'pt', full_name: 'Portuguese', script: 'Latin' },
  { lang: 'ro', full_name: 'Romanian', script: 'Latin' },
  { lang: 'ru', full_name: 'Russian', script: 'Cyrillic' },
  { lang: 'sk', full_name: 'Slovak', script: 'Latin' },
  { lang: 'sl', full_name: 'Slovenian', script: 'Latin' },
  { lang: 'sv', full_name: 'Swedish', script: 'Latin' },
  { lang: 'tr', full_name: 'Turkish', script: 'Latin' },
  { lang: 'uk', full_name: 'Ukrainian', script: 'Cyrillic' },
  { lang: 'ur', full_name: 'Urdu', script: 'Arabic' },
  { lang: 'vi', full_name: 'Vietnamese', script: 'Latin' },
  { lang: 'zh-Hans', full_name: 'Chinese (Simplified)', script: 'Han' },
  { lang: 'zh-Hant', full_name: 'Chinese (Traditional)', script: 'Han' },
  // The nine the tiles carry beyond the Protomaps list. Odia is `Oriya`
  // because the tiles spell scripts the way Java's `UnicodeScript` does, and
  // Assamese is written in `Bengali`.
  { lang: 'ta', full_name: 'Tamil', script: 'Tamil' },
  { lang: 'bn', full_name: 'Bengali', script: 'Bengali' },
  { lang: 'te', full_name: 'Telugu', script: 'Telugu' },
  { lang: 'kn', full_name: 'Kannada', script: 'Kannada' },
  { lang: 'ml', full_name: 'Malayalam', script: 'Malayalam' },
  { lang: 'gu', full_name: 'Gujarati', script: 'Gujarati' },
  { lang: 'pa', full_name: 'Punjabi', script: 'Gurmukhi' },
  { lang: 'or', full_name: 'Odia', script: 'Oriya' },
  { lang: 'as', full_name: 'Assamese', script: 'Bengali' },
];

/** The 50 codes, in tile order. */
export const LANGUAGE_CODES: readonly string[] = LANGUAGES.map(
  (pair) => pair.lang,
);

/** Japan's empty script: the one language the style treats as mixed. */
export const MIXED_SCRIPT = '';

/** The pair for `code`, or `undefined` for a language the tiles do not carry. */
export function languagePair(
  code: string | undefined,
): LanguagePair | undefined {
  if (code === undefined) return undefined;
  return LANGUAGES.find((pair) => pair.lang === code);
}

/** Whether the tiles carry names in `code`. */
export function isSupportedLanguage(code: string | undefined): boolean {
  return languagePair(code) !== undefined;
}

/** The nine Indian languages the tiles carry beyond the Protomaps 41. */
export const INDIC_CODES: readonly string[] = [
  'ta',
  'bn',
  'te',
  'kn',
  'ml',
  'gu',
  'pa',
  'or',
  'as',
];

/** Whether `code` is one of the nine Indian languages beyond the Protomaps 41. */
export function isIndicLanguage(code: string | undefined): boolean {
  return code !== undefined && INDIC_CODES.includes(code);
}

/**
 * Whether `@protomaps/basemaps` already knows `code`.
 *
 * The library answers `Latin` for a code it does not list, which draws a
 * two-line label (the target language above the local name) instead of the
 * right script. A pair it does know is left alone.
 */
export function knownToLibrary(code: string): boolean {
  return language_script_pairs.some((pair) => pair.lang === code);
}

let registered = false;

/**
 * Teach `@protomaps/basemaps` every language of {@link LANGUAGES} it lacks.
 *
 * Call it before the style is built; {@link buildStyle} does. The library
 * reads its pair list while it builds a label expression, so the push must
 * happen first. A second call does nothing, and a pair the library already
 * carries is never pushed twice.
 */
export function registerLanguagePairs(): void {
  if (registered) return;
  const missing = LANGUAGES.filter(
    (pair) => pair.script !== MIXED_SCRIPT && !knownToLibrary(pair.lang),
  );
  language_script_pairs.push(
    ...missing.map((pair) => ({
      lang: pair.lang,
      full_name: pair.full_name,
      script: pair.script,
    })),
  );
  registered = true;
}
