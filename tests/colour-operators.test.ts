import { describe, expect, it } from 'vite-plus/test';

import { colourValues, toHex } from '../src/index';

// The reviewer found `colourOutputs` dropping the default of a `case`: a
// well-formed `case` is ['case', cond, out, …, default] — an even length — and
// the odd-length test never added the last element. These tables are written by
// hand, one row per operator form, with the exact colours each must list. A
// fill that falls through to its default is drawn in that colour, so an
// enumeration that misses it would pass a border over it unchecked.

const hexes = (expression: unknown): string[] | null =>
  colourValues(expression)?.map((value) => toHex(value)) ?? null;

const TABLE: readonly [
  name: string,
  expression: unknown,
  expected: string[],
][] = [
  [
    'case: one branch and its default',
    ['case', ['==', ['get', 'k'], 1], '#ffffff', '#000000'],
    ['#ffffff', '#000000'],
  ],
  [
    'case: two branches and the default',
    [
      'case',
      ['==', ['get', 'k'], 1],
      '#111111',
      ['==', ['get', 'k'], 2],
      '#222222',
      '#333333',
    ],
    ['#111111', '#222222', '#333333'],
  ],
  [
    'match: its labels are not colours, its outputs and fallback are',
    ['match', ['get', 'kind'], 'park', '#9cd3b4', 'wood', '#a0d9a0', '#e2dfda'],
    ['#9cd3b4', '#a0d9a0', '#e2dfda'],
  ],
  [
    'match: a list of labels',
    ['match', ['get', 'kind'], ['a', 'b'], '#abcdef', '#fedcba'],
    ['#abcdef', '#fedcba'],
  ],
  [
    'coalesce: every argument',
    ['coalesce', '#111111', '#222222', '#333333'],
    ['#111111', '#222222', '#333333'],
  ],
  [
    'step: the first output and every stop output',
    ['step', ['zoom'], '#111111', 5, '#222222', 9, '#333333'],
    ['#111111', '#222222', '#333333'],
  ],
  [
    'interpolate: every stop output',
    [
      'interpolate',
      ['linear'],
      ['zoom'],
      4,
      '#111111',
      8,
      '#222222',
      12,
      '#333333',
    ],
    ['#111111', '#222222', '#333333'],
  ],
  [
    'interpolate: an exponential curve reads like a linear one',
    ['interpolate', ['exponential', 1.6], ['zoom'], 5, '#aaaaaa', 9, '#bbbbbb'],
    ['#aaaaaa', '#bbbbbb'],
  ],
  [
    'nested: a case whose branch is a match, and whose default is a step',
    [
      'case',
      ['==', ['get', 'k'], 1],
      ['match', ['get', 'kind'], 'x', '#101010', '#202020'],
      ['step', ['zoom'], '#303030', 7, '#404040'],
    ],
    ['#101010', '#202020', '#303030', '#404040'],
  ],
  [
    'nested: an interpolate inside a coalesce',
    [
      'coalesce',
      ['interpolate', ['linear'], ['zoom'], 1, '#050505', 2, '#060606'],
      '#070707',
    ],
    ['#050505', '#060606', '#070707'],
  ],
  [
    'rgb and rgba literals in a case default',
    ['case', ['==', ['get', 'k'], 1], ['rgb', 1, 2, 3], ['rgba', 4, 5, 6, 0.5]],
    ['#010203', '#040506'],
  ],
];

describe('every operator form lists every colour it can output', () => {
  for (const [name, expression, expected] of TABLE)
    it(name, () => {
      expect(hexes(expression)).toEqual(expected);
    });
});
