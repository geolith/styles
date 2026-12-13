import { describe, expect, it } from 'vite-plus/test';

import {
  AddressError,
  createProtocol,
  parseAddress,
  resolveAddress,
} from '../src/maplibre';

// The grammar is in docs/geolith-addresses.md. The expected values are written
// out here by hand from that document, not built by the code under test.
const ID = '01JCQM4W2Q6Y8Z3N5T7V9X1B3D';

describe('geolith:// addresses', () => {
  it('resolves each form to the https URL the document names', () => {
    const cases: [string, string][] = [
      [
        'geolith://styles/house/light',
        'https://api.geolith.app/v1/styles/house/light.json',
      ],
      [
        'geolith://styles/house/dark?lang=ta&labels=tile',
        'https://api.geolith.app/v1/styles/house/dark.json?lang=ta&labels=tile',
      ],
      [
        'geolith://styles/house/white?lang=zh-Hans',
        'https://api.geolith.app/v1/styles/house/white.json?lang=zh-Hans',
      ],
      [
        `geolith://styles/${ID}@3`,
        `https://api.geolith.app/v1/styles/${ID}@3.json`,
      ],
      // The latest published version: a route the API does not have yet.
      [
        `geolith://styles/${ID}`,
        `https://api.geolith.app/v1/styles/${ID}.json`,
      ],
      [
        'geolith://tiles/planet.json',
        'https://api.geolith.app/v1/tiles/planet.json',
      ],
      [
        'geolith://tiles/india/12/2927/1715.mvt',
        'https://api.geolith.app/v1/tiles/india/12/2927/1715.mvt',
      ],
    ];
    for (const [address, https] of cases)
      expect(resolveAddress(address), address).toBe(https);
    expect(
      resolveAddress('geolith://tiles/planet.json', 'http://127.0.0.1:9/'),
    ).toBe('http://127.0.0.1:9/v1/tiles/planet.json');
  });

  it('refuses what is not in the grammar', () => {
    const refused = [
      'https://api.geolith.app/v1/styles/house/light.json',
      'geolith://',
      'geolith://style/house/light',
      'geolith://styles/house/sepia',
      'geolith://styles/house/light/extra',
      'geolith://styles/house/light?lang=EN',
      'geolith://styles/house/light?lang=ta&lang=hi',
      'geolith://styles/house/light?api_key=gc_pk_abcdefgh',
      'geolith://styles/house/light#x',
      `geolith://styles/${ID.toLowerCase()}`,
      `geolith://styles/${ID}@0`,
      `geolith://styles/${ID}@10000`,
      `geolith://styles/${ID}@03`,
      `geolith://styles/${ID}@1@2`,
      `geolith://styles/${ID.slice(1)}`,
      `geolith://styles/${ID}?lang=ta`,
      'geolith://tiles/planet',
      'geolith://tiles/Planet.json',
      'geolith://tiles/planet/23/1/1.mvt',
      'geolith://tiles/planet/4/01/1.mvt',
      'geolith://tiles/planet/4/1/1.png',
    ];
    for (const address of refused)
      expect(() => parseAddress(address), address).toThrow(AddressError);
  });

  it('asks the API with the token in a header, never in a URL, and turns tile URLs into addresses', async () => {
    const seen: { url: string; authorization: string | null }[] = [];
    const load = createProtocol({
      accessToken: 'gc_pk_abcdefgh12345678',
      apiBase: 'https://api.test',
      fetch: (async (input: string, init?: RequestInit) => {
        seen.push({
          url: input,
          authorization: new Headers(init?.headers).get('authorization'),
        });
        return Response.json({
          version: 8,
          sources: {
            geolith: {
              type: 'vector',
              url: 'https://api.test/v1/tiles/planet.json',
            },
            other: { type: 'vector', url: 'https://tiles.example.com/x.json' },
            keyed: {
              type: 'vector',
              tiles: [
                'https://api.test/v1/tiles/india/{z}/{x}/{y}.mvt?api_key=gc_pk_abcdefgh12345678',
              ],
            },
          },
          layers: [],
        });
      }) as unknown as typeof fetch,
    });
    const answer = await load(
      { url: 'geolith://styles/house/light', type: 'json' },
      new AbortController(),
    );
    expect(seen).toEqual([
      {
        url: 'https://api.test/v1/styles/house/light.json',
        authorization: 'Bearer gc_pk_abcdefgh12345678',
      },
    ]);
    expect(answer.data).toEqual({
      version: 8,
      sources: {
        geolith: { type: 'vector', url: 'geolith://tiles/planet.json' },
        other: { type: 'vector', url: 'https://tiles.example.com/x.json' },
        keyed: {
          type: 'vector',
          tiles: ['geolith://tiles/india/{z}/{x}/{y}.mvt'],
        },
      },
      layers: [],
    });
    // The token is in no URL, before or after.
    expect(JSON.stringify([seen.map((s) => s.url), answer.data])).not.toContain(
      'gc_pk_',
    );
  });

  it('refuses a secret key in a page, and a missing key', async () => {
    const make = (accessToken?: string) =>
      createProtocol({
        accessToken,
        fetch: (() => Promise.reject(new Error('no'))) as never,
      })(
        { url: 'geolith://tiles/planet.json', type: 'json' },
        new AbortController(),
      );
    await expect(make('gc_sk_abcdefgh12345678')).rejects.toThrow(/secret key/);
    await expect(make()).rejects.toThrow(/accessToken/);
  });
});
