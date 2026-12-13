/**
 * Every colour a layer's paint can produce, and the ground a border is drawn on.
 *
 * The rule this file serves is legal, not aesthetic: India's border is the
 * Survey of India outline and it must always be legible. A record can recolour
 * the ground under it, so the check cannot read one `fill-color` string — a
 * fill that picks its colour with `match`, `case` or `interpolate`, or one that
 * paints at 70% opacity over the layer beneath, has more than one colour and
 * every one of them has to stand against the line.
 *
 * A paint whose colours cannot be enumerated is refused (fail closed): a check
 * that cannot see a colour must not pass it.
 */

/** The named CSS colours a style may plausibly use, and their sRGB values. */
const NAMED: Readonly<Record<string, string>> = {
  aliceblue: '#f0f8ff',
  antiquewhite: '#faebd7',
  aqua: '#00ffff',
  aquamarine: '#7fffd4',
  azure: '#f0ffff',
  beige: '#f5f5dc',
  black: '#000000',
  blue: '#0000ff',
  brown: '#a52a2a',
  chocolate: '#d2691e',
  coral: '#ff7f50',
  crimson: '#dc143c',
  cyan: '#00ffff',
  darkblue: '#00008b',
  darkgray: '#a9a9a9',
  darkgreen: '#006400',
  darkgrey: '#a9a9a9',
  darkred: '#8b0000',
  darkslategray: '#2f4f4f',
  darkslategrey: '#2f4f4f',
  dimgray: '#696969',
  dimgrey: '#696969',
  forestgreen: '#228b22',
  fuchsia: '#ff00ff',
  gainsboro: '#dcdcdc',
  gold: '#ffd700',
  goldenrod: '#daa520',
  gray: '#808080',
  green: '#008000',
  greenyellow: '#adff2f',
  grey: '#808080',
  honeydew: '#f0fff0',
  indianred: '#cd5c5c',
  indigo: '#4b0082',
  ivory: '#fffff0',
  khaki: '#f0e68c',
  lavender: '#e6e6fa',
  lightblue: '#add8e6',
  lightcyan: '#e0ffff',
  lightgoldenrodyellow: '#fafad2',
  lightgray: '#d3d3d3',
  lightgreen: '#90ee90',
  lightgrey: '#d3d3d3',
  lightpink: '#ffb6c1',
  lightsalmon: '#ffa07a',
  lightseagreen: '#20b2aa',
  lightskyblue: '#87cefa',
  lightslategray: '#778899',
  lightslategrey: '#778899',
  lightsteelblue: '#b0c4de',
  lightyellow: '#ffffe0',
  lime: '#00ff00',
  limegreen: '#32cd32',
  linen: '#faf0e6',
  magenta: '#ff00ff',
  maroon: '#800000',
  mediumblue: '#0000cd',
  mediumgray: '#b4b4b4',
  mediumgreen: '#3cb371',
  mediumgrey: '#b4b4b4',
  midnightblue: '#191970',
  mintcream: '#f5fffa',
  mistyrose: '#ffe4e1',
  moccasin: '#ffe4b5',
  navy: '#000080',
  oldlace: '#fdf5e6',
  olive: '#808000',
  olivedrab: '#6b8e23',
  orange: '#ffa500',
  orangered: '#ff4500',
  orchid: '#da70d6',
  palegoldenrod: '#eee8aa',
  palegreen: '#98fb98',
  paleturquoise: '#afeeee',
  papayawhip: '#ffefd5',
  peachpuff: '#ffdab9',
  peru: '#cd853f',
  pink: '#ffc0cb',
  plum: '#dda0dd',
  purple: '#800080',
  rebeccapurple: '#663399',
  red: '#ff0000',
  rosybrown: '#bc8f8f',
  royalblue: '#4169e1',
  saddlebrown: '#8b4513',
  salmon: '#fa8072',
  sandybrown: '#f4a460',
  seagreen: '#2e8b57',
  seashell: '#fff5ee',
  sienna: '#a0522d',
  silver: '#c0c0c0',
  skyblue: '#87ceeb',
  slateblue: '#6a5acd',
  slategray: '#708090',
  slategrey: '#708090',
  snow: '#fffafa',
  springgreen: '#00ff7f',
  steelblue: '#4682b4',
  tan: '#d2b48c',
  teal: '#008080',
  thistle: '#d8bfd8',
  tomato: '#ff6347',
  turquoise: '#40e0d0',
  violet: '#ee82ee',
  wheat: '#f5deb3',
  whitesmoke: '#f5f5f5',
  white: '#ffffff',
  yellow: '#ffff00',
  yellowgreen: '#9acd32',
  transparent: '#000000',
};

/** A colour as its channels: `rgba` with alpha 0–1. */
export interface Rgba {
  readonly r: number;
  readonly g: number;
  readonly b: number;
  readonly a: number;
}

const clamp = (value: number) => Math.min(255, Math.max(0, Math.round(value)));
const hex2 = (value: number) => clamp(value).toString(16).padStart(2, '0');

/** `rgba` as `#rrggbb`, ignoring alpha (a caller composites alpha itself). */
export function toHex(color: Rgba): string {
  return `#${hex2(color.r)}${hex2(color.g)}${hex2(color.b)}`;
}

function hue(value: number): number {
  const channel = value / 255;
  return channel <= 0.03928
    ? channel / 12.92
    : ((channel + 0.055) / 1.055) ** 2.4;
}

/** Relative luminance of a colour parsed here (WCAG 2), 0 to 1. */
export function relativeLuminance(color: Rgba): number {
  return 0.2126 * hue(color.r) + 0.7152 * hue(color.g) + 0.0722 * hue(color.b);
}

/** The contrast ratio of two parsed colours. */
export function ratio(a: Rgba, b: Rgba): number {
  const [light, dark] = [relativeLuminance(a), relativeLuminance(b)].sort(
    (x, y) => y - x,
  ) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

/** `c` drawn over `ground` at `alpha`. */
export function composite(c: Rgba, ground: Rgba, alpha = c.a): Rgba {
  return {
    r: c.r * alpha + ground.r * (1 - alpha),
    g: c.g * alpha + ground.g * (1 - alpha),
    b: c.b * alpha + ground.b * (1 - alpha),
    a: 1,
  };
}

/**
 * A CSS colour as channels, or `null` when it is not one.
 *
 * `#rgb`, `#rrggbb`, `#rrggbbaa`, `rgb()`, `rgba()`, `hsl()`, `hsla()` and the
 * named colours a style uses are read; anything else is `null`, which the
 * caller treats as unverifiable rather than safe.
 */
export function parseColour(value: string): Rgba | null {
  const text = value.trim().toLowerCase();
  const named = NAMED[text];
  if (named !== undefined) {
    if (text === 'transparent') return { r: 0, g: 0, b: 0, a: 0 };
    const parsed = parseColour(named);
    return parsed;
  }
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/.exec(text);
  if (hex !== null) {
    const digits = hex[1] ?? '';
    const expand = (pair: string) =>
      pair.length === 1
        ? Number.parseInt(pair + pair, 16)
        : Number.parseInt(pair, 16);
    if (digits.length <= 4) {
      const [r = '', g = '', b = '', a = 'f'] = digits.split('');
      return {
        r: expand(r),
        g: expand(g),
        b: expand(b),
        a: a === 'f' ? 1 : expand(a) / 255,
      };
    }
    const pairs = digits.match(/../g) ?? [];
    const [r = '00', g = '00', b = '00', a = 'ff'] = pairs;
    return {
      r: Number.parseInt(r, 16),
      g: Number.parseInt(g, 16),
      b: Number.parseInt(b, 16),
      a: a === 'ff' ? 1 : Number.parseInt(a, 16) / 255,
    };
  }
  const rgb = /^rgba?\(\s*([^)]+)\)$/.exec(text);
  if (rgb !== null) {
    const parts = (rgb[1] ?? '').split(/[\s,/]+/).filter((part) => part !== '');
    const channel = (part: string | undefined, scale: number) => {
      if (part === undefined) return 0;
      return part.endsWith('%')
        ? (Number.parseFloat(part) / 100) * scale
        : Number.parseFloat(part);
    };
    const alpha = (part: string | undefined) => {
      if (part === undefined) return 1;
      return part.endsWith('%')
        ? Number.parseFloat(part) / 100
        : Number.parseFloat(part);
    };
    const a = parts.length === 4 ? alpha(parts[3]) : 1;
    if (!Number.isFinite(a)) return null;
    return {
      r: channel(parts[0], 255),
      g: channel(parts[1], 255),
      b: channel(parts[2], 255),
      a,
    };
  }
  const hsl = /^hsla?\(\s*([^)]+)\)$/.exec(text);
  if (hsl !== null) {
    const parts = (hsl[1] ?? '').split(/[\s,/]+/).filter((part) => part !== '');
    const h = Number.parseFloat(parts[0] ?? '0');
    const s = Number.parseFloat((parts[1] ?? '0%').replace('%', '')) / 100;
    const l = Number.parseFloat((parts[2] ?? '0%').replace('%', '')) / 100;
    if (![h, s, l].every((n) => Number.isFinite(n))) return null;
    const alpha = parts.length === 4 ? Number.parseFloat(parts[3] ?? '1') : 1;
    const c = (1 - Math.abs(2 * l - 1)) * s;
    const hh = (((h % 360) + 360) % 360) / 60;
    const x = c * (1 - Math.abs((hh % 2) - 1));
    const rgb: [number, number, number] =
      hh < 1
        ? [c, x, 0]
        : hh < 2
          ? [x, c, 0]
          : hh < 3
            ? [0, c, x]
            : hh < 4
              ? [0, x, c]
              : hh < 5
                ? [x, 0, c]
                : [c, 0, x];
    const m = l - c / 2;
    const [r1, g1, b1] = rgb;
    return {
      r: (r1 + m) * 255,
      g: (g1 + m) * 255,
      b: (b1 + m) * 255,
      a: Number.isFinite(alpha) ? alpha : 1,
    };
  }
  return null;
}

/** The indexes of an operator's arguments that carry a colour. */
function outputIndexes(operator: unknown, length: number): number[] {
  const all = Array.from({ length }, (_, index) => index);
  switch (operator) {
    // [match, input, label, output, label, output, …, default]
    case 'match': {
      const outputs = all.filter((index) => index >= 3 && index % 2 === 1);
      if ((length - 2) % 2 === 1) outputs.push(length - 1);
      return outputs;
    }
    // [case, condition, output, condition, output, …, default]
    case 'case': {
      const outputs = all.filter((index) => index >= 2 && index % 2 === 0);
      if (length % 2 === 1) outputs.push(length - 1);
      return outputs;
    }
    // [step, input, output, stop, output, …]
    case 'step':
      return all.filter((index) => index >= 2 && index % 2 === 0);
    // [interpolate, curve, input, stop, output, stop, output, …]
    case 'interpolate':
      return all.filter((index) => index >= 4 && index % 2 === 0);
    // [coalesce, a, b, …] and [to-color, a, b] are all outputs.
    case 'coalesce':
    case 'to-color':
      return all.filter((index) => index >= 1);
    default:
      return [];
  }
}

/**
 * Every colour a paint expression can produce, in output position.
 *
 * The expression is walked and every string that parses as a colour is taken;
 * a string that is not a colour is a property name or a label, not a colour.
 * `null` means the expression cannot be enumerated — a colour read from the
 * tiles (`["get", …]` where a colour belongs), a shape this file does not
 * understand — and the caller refuses the record rather than assume.
 */
export function colourValues(expression: unknown): Rgba[] | null {
  if (expression === undefined) return [];
  if (typeof expression === 'string') {
    const parsed = parseColour(expression);
    return parsed === null ? [] : [parsed];
  }
  if (typeof expression === 'number' || typeof expression === 'boolean')
    return [];
  if (Array.isArray(expression)) {
    const [operator] = expression;
    if (operator === 'rgb' || operator === 'rgba') {
      const channels = expression.slice(1, 4).map((part) => Number(part));
      if (channels.length !== 3 || channels.some((n) => !Number.isFinite(n)))
        return null;
      const alpha = expression.length > 4 ? Number(expression[4]) : 1;
      return [
        {
          r: channels[0] ?? 0,
          g: channels[1] ?? 0,
          b: channels[2] ?? 0,
          a: Number.isFinite(alpha) ? alpha : 1,
        },
      ];
    }
    // A colour read from the tiles cannot be enumerated.
    if (operator === 'get') return null;
    const outputs = outputIndexes(operator, expression.length);
    const values: Rgba[] = [];
    for (const [index, part] of expression.entries()) {
      if (index === 0) continue;
      if (outputs.includes(index)) {
        // An output that reads a property may be a colour the check cannot see.
        if (Array.isArray(part) && part[0] === 'get') return null;
        const nested = colourValues(part);
        if (nested === null) return null;
        values.push(...nested);
        continue;
      }
      // An input, a label or a stop. An input that reads a property is the
      // match's own discriminator, not a colour; a colour literal here still
      // counts, because a stop can be a colour in a nested expression.
      if (Array.isArray(part) && part[0] === 'get') continue;
      const nested = colourValues(part);
      if (nested === null) return null;
      values.push(...nested);
    }
    return values;
  }
  if (typeof expression === 'object' && expression !== null) return null;
  return [];
}

/** Every opacity a paint expression can produce: its stops, as a range. */
export function opacityRange(expression: unknown): number | null {
  if (expression === undefined) return 1;
  if (typeof expression === 'number')
    return Number.isFinite(expression) ? expression : null;
  if (typeof expression === 'string') {
    const value = Number(expression);
    return Number.isFinite(value) ? value : null;
  }
  if (Array.isArray(expression)) {
    const numbers = (expression as unknown[]).flatMap((part) => {
      if (typeof part === 'number') return [part];
      if (Array.isArray(part)) return [Number(part[1])].filter(Number.isFinite);
      return [];
    });
    // An interpolation's stops bound the opacity it can reach; the whole span
    // between them is what the check has to survive.
    if (numbers.length === 0) return null;
    const low = Math.min(...numbers);
    const high = Math.max(...numbers);
    if (!Number.isFinite(low) || !Number.isFinite(high)) return null;
    return high;
  }
  return null;
}
