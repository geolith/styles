// Copyright (c) 2026 geolith
// SPDX-License-Identifier: FSL-1.1-ALv2

import { describe, expect, it } from 'vite-plus/test';

import {
  MIN_LABEL_CONTRAST,
  buildLayers,
  contrast,
  houseRecord,
} from '../src/index';

// The ground a label with no halo sits on: the house dark style's background.
const GROUND = '#191B1F';

describe('the dark labels', () => {
  // A name is read against what is behind it: its halo when it has one, the
  // ground when it has not. Every layer with a plain colour must reach 4.5:1.
  it('read at 4.5 to 1 on the ground beside them', () => {
    const layers = buildLayers(houseRecord('dark'));
    const failures: string[] = [];
    for (const layer of layers) {
      if (layer.type !== 'symbol') continue;
      const ink = layer.paint?.['text-color'];
      if (typeof ink !== 'string') continue;
      const halo = layer.paint?.['text-halo-color'];
      const ground = typeof halo === 'string' ? halo : GROUND;
      const ratio = contrast(ink, ground) ?? 0;
      if (ratio < MIN_LABEL_CONTRAST)
        failures.push(
          `${layer.id}: ${ink} on ${ground} is ${ratio.toFixed(2)}:1`,
        );
    }
    expect(failures).toEqual([]);
  });
});
