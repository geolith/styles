import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vite-plus/test';

/**
 * This package is published to npm and its source is public. A private repo
 * name, an internal host, a Cloudflare account id, a bucket, a home path or a
 * personal email must never appear in a tracked file.
 *
 * The patterns describe classes of value, never a secret: spelling a real
 * bucket or account id here would publish what the test exists to hide. The
 * neighbouring repositories and the client name are joined from fragments for
 * the same reason, and match as whole words so an ordinary word that merely
 * contains one stays allowed.
 */
const neighbouringNames = [
  ['inv', 'arya'].join(''),
  ['ple', 'go'].join(''),
  ['tal', 'on'].join(''),
  ['bawar', 'chi'].join(''),
  ['sat', 'sure'].join(''),
];
const mailDomain = ['gmail|', ['inv', 'arya'].join('')].join('');
const FORBIDDEN: readonly {
  readonly name: string;
  readonly pattern: RegExp;
}[] = [
  { name: 'home directory path', pattern: /\/Users\/[a-z0-9._-]+/i },
  { name: 'private repo reference', pattern: /geolith\/(cloud|web|docs)\b/ },
  { name: 'sibling private checkout', pattern: /(\.\.\/)+(cloud|web|docs)\b/ },
  {
    name: 'personal email',
    pattern: new RegExp(`@(${mailDomain})\\.[a-z]+`, 'i'),
  },
  {
    name: 'neighbouring repository or client',
    pattern: new RegExp(
      `(?:^|[^a-z0-9])(?:${neighbouringNames.join('|')})(?![a-z0-9])`,
      'i',
    ),
  },
  { name: 'workers.dev host', pattern: /[a-z0-9-]+\.workers\.dev/i },
  {
    name: 'Cloudflare account id',
    pattern: /\b[0-9a-f]{32}\b/i,
  },
  {
    name: 'R2 credential host',
    pattern: /[a-z0-9.-]+\.r2\.cloudflarestorage\.com/i,
  },
  { name: 'account id variable', pattern: /CLOUDFLARE_(ACCOUNT|ZONE)_/i },
  { name: 'bucket variable', pattern: /R2_BUCKET|BUCKET_NAME/ },
];

const SKIP = new Set(['node_modules', '.git', 'dist', 'coverage', '.data']);

const walk = (dir: string, out: string[]): string[] => {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (SKIP.has(entry.name)) continue;
    const path = dir === '.' ? entry.name : `${dir}/${entry.name}`;
    if (entry.isDirectory()) walk(path, out);
    else out.push(path);
  }
  return out;
};

/** A clean export has no `.git`: scan the tree then, and the tracked set otherwise. */
const tracked = (): string[] => {
  let files: string[];
  try {
    files = execFileSync(
      'git',
      ['ls-files', '--cached', '--others', '--exclude-standard'],
      { encoding: 'utf8' },
    ).split('\n');
  } catch {
    files = walk('.', []);
  }
  return (
    files
      .filter((path) => path.length > 0)
      .filter((path) => !path.startsWith('.husky/_'))
      .filter((path) => path !== 'pnpm-lock.yaml')
      // This file names the classes, never a value: two of its patterns are
      // written unescaped (`CLOUDFLARE_(ACCOUNT|ZONE)_`, `R2_BUCKET|BUCKET_NAME`),
      // so scanning it would match its own text and prove nothing.
      .filter((path) => path !== 'tests/no-private-facts.test.ts')
  );
};

describe('no private facts', () => {
  it('every tracked file is free of private names, hosts, ids and emails', () => {
    const breaches: string[] = [];
    for (const path of tracked()) {
      if (!existsSync(path)) continue;
      const text = readFileSync(path, 'utf8');
      for (const rule of FORBIDDEN) {
        if (rule.pattern.test(text)) {
          breaches.push(`${path}: ${rule.name}`);
        }
      }
      if (namesPrivateRepoRef(text)) {
        breaches.push(`${path}: stricter private repo reference`);
      }
    }
    expect(breaches).toEqual([]);
  });
});

/**
 * Stricter private-repository patterns (stricter sweep, 20 Dec 2026): a private
 * repository named in backticks, a path that starts with the private web or
 * cloud folder, a cloud name followed by a docs path, the ".. plus name"
 * sibling path form, and the name#number form. Every geolith repo's
 * no-private-facts guard carries this same list: keep the lists identical.
 */
const tick = String.fromCharCode(96);
const privateRepoRefs: RegExp[] = [
  new RegExp(`${tick}cloud${tick}`),
  new RegExp(`${tick}web${tick}`),
  /(?:^|[^A-Za-z0-9_./-])(?:web|cloud)\/[A-Za-z0-9._-]/,
  /cloud\s+docs\//,
  /['"]\.\.['"]\s*,\s*['"](?:cloud|web|docs)['"]/,
  /(?:^|[^A-Za-z0-9_])(?:cloud|web|docs)#[0-9]+/,
];
const namesPrivateRepoRef = (text: string): boolean =>
  privateRepoRefs.some((pattern) => pattern.test(text));

describe('the stricter private-repo patterns', () => {
  it('catch planted samples and allow the wasm target and docs words', () => {
    const q = String.fromCharCode(39);
    const cloud = ['cl', 'oud'].join('');
    const web = ['w', 'eb'].join('');
    expect(namesPrivateRepoRef(`${tick}cloud${tick}`)).toBe(true);
    expect(namesPrivateRepoRef(`${tick}web${tick}`)).toBe(true);
    expect(namesPrivateRepoRef([web, '/apps/marketing/site.ts'].join(''))).toBe(
      true,
    );
    expect(namesPrivateRepoRef([cloud, ' docs' + '/RUNBOOK.md'].join(''))).toBe(
      true,
    );
    expect(
      namesPrivateRepoRef([q + '..' + q + ', ' + q + cloud + q].join('')),
    ).toBe(true);
    expect(namesPrivateRepoRef([cloud, '#422'].join(''))).toBe(true);
    expect(namesPrivateRepoRef('the wasm-bindgen web glue')).toBe(false);
    expect(namesPrivateRepoRef('a docs link in the error body')).toBe(false);
    expect(namesPrivateRepoRef('release config type docs in json')).toBe(false);
    expect(namesPrivateRepoRef('https://web.archive.org/about')).toBe(false);
  });
});
