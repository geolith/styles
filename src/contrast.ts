/**
 * The contrast maths the checks use, from the WCAG 2 definition:
 * relative luminance of an sRGB colour, then `(L1 + 0.05) / (L2 + 0.05)`.
 *
 * Written here rather than imported: a style that a customer publishes is
 * checked against a definition, and a definition that moves with a library
 * version is not one.
 */

/**
 * The contrast a label needs against the ground beside it: its halo when it
 * has one, the map's ground when it has not. Kept with the maths so a style
 * builder and a validator read one number.
 */
export const MIN_LABEL_CONTRAST = 4.5;

/** The channels of `#rrggbb` as 0–255, or `null` for a string that is not one. */
export function channels(color: string): [number, number, number] | null {
  const match = /^#([0-9a-f]{6})$/i.exec(color.trim());
  if (match === null) return null;
  const value = Number.parseInt(match[1] ?? '', 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

/** Relative luminance of an sRGB colour, 0 (black) to 1 (white). */
export function luminance(color: string): number | null {
  const rgb = channels(color);
  if (rgb === null) return null;
  const [r, g, b] = rgb.map((channel) => {
    const value = channel / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * The contrast ratio of two `#rrggbb` colours, 1 (identical) to 21 (black on
 * white), or `null` when either is not a `#rrggbb` colour.
 */
export function contrast(a: string, b: string): number | null {
  const first = luminance(a);
  const second = luminance(b);
  if (first === null || second === null) return null;
  const [light = 0, dark = 0] = [first, second].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

/** `color` laid over `ground` at `amount` (0 to 1), as `#rrggbb`. */
export function mix(ink: string, ground: string, amount: number): string {
  const top = channels(ink);
  const bottom = channels(ground);
  if (top === null || bottom === null) return ground;
  return `#${top
    .map((channel, index) =>
      Math.round(channel * amount + (bottom[index] ?? 0) * (1 - amount))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
}
