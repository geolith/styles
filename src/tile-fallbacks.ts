/**
 * What the Protomaps style reads that geolith's tiles may lack.
 *
 * The tiles carry `min_zoom` where Protomaps sorts by `sort_key`, and a few
 * places have no `population_rank`. A missing value makes MapLibre warn and
 * fall back to a default size, so each read is wrapped in a `coalesce` that
 * answers the tile's own value first.
 *
 * The style also names a Devanagari font stack (`Noto Sans Devanagari Regular
 * v1`) that a `basemaps-assets` font set answers by aliasing it to Noto Sans
 * Regular. A caller that ships Regular alone takes that alias, which is the
 * default; a caller that ships the Devanagari atlas passes `null` and keeps
 * the stack as the style names it.
 */
const DEVANAGARI = 'Noto Sans Devanagari Regular v1';
const REGULAR = 'Noto Sans Regular';

/** The fallbacks `withFallbacks` substitutes, by the attribute they stand in for. */
const MISSING: Readonly<Record<string, unknown>> = {
  sort_key: ['coalesce', ['get', 'sort_key'], ['get', 'min_zoom'], 0],
  population_rank: ['coalesce', ['get', 'population_rank'], 0],
};

/** How a Devanagari label's font stack is resolved. */
export interface FontOptions {
  /**
   * The stack to draw Devanagari text in, or `null` to keep the one the style
   * names. Default: `Noto Sans Regular`, the one a `basemaps-assets` set holds.
   */
  readonly devanagari?: string | null;
}

/**
 * Every layer with the tile fallbacks applied and the Devanagari stack
 * resolved.
 *
 * The walk is over the layer object as JSON: an expression is an array, so a
 * `["get", "sort_key"]` inside any expression is replaced wherever it sits.
 */
export function withFallbacks(
  layers: readonly unknown[],
  font: FontOptions = {},
): unknown[] {
  const alias = font.devanagari === undefined ? REGULAR : font.devanagari;
  function walk(value: unknown): unknown {
    if (alias !== null && value === DEVANAGARI) return alias;
    if (Array.isArray(value)) {
      const [operator, name] = value;
      if (
        value.length === 2 &&
        operator === 'get' &&
        typeof name === 'string' &&
        Object.hasOwn(MISSING, name)
      )
        return MISSING[name];
      return value.map(walk);
    }
    if (typeof value === 'object' && value !== null)
      return Object.fromEntries(
        Object.entries(value).map(([key, item]) => [key, walk(item)]),
      );
    return value;
  }
  return walk(layers) as unknown[];
}
