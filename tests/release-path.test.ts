import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vite-plus/test';

// There is ONE way a version of this package is cut: release-please owns the
// version, the tag and the GitHub release, and the release job attaches the
// tarball that the sites install before there is an npm package. A hand-cut tag
// beside it made the release PR disagree with the tags (it proposed 0.1.1-pre.4
// the day 0.1.0-pre.4 was cut by hand). The facts below are written out by hand,
// so a change to the release path shows up here as a diff.

const read = (path: string): string =>
  readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const json = (path: string): Record<string, unknown> =>
  JSON.parse(read(path)) as Record<string, unknown>;

interface Config {
  readonly 'include-component-in-tag': boolean;
  readonly packages: Record<string, Record<string, unknown>>;
}
const config = json('release-please-config.json') as unknown as Config;
const root = config.packages['.'] ?? {};
const workflow = read('.github/workflows/release-please.yml');

describe('release-please owns the version of the package', () => {
  it('is out of pre-release mode: 0.1.0 is the first public release', () => {
    // The pre-releases (0.1.0-pre.1 to pre.5) were GitHub pre-releases the
    // geolith sites installed before the package was on npm. From 0.1.0 a version
    // is a plain one, and the next is named by a Release-As footer or by the
    // commit types.
    expect(root['versioning']).toBeUndefined();
    expect(root['prerelease']).toBeUndefined();
    expect(root['prerelease-type']).toBeUndefined();
  });

  it('keeps its manifest on the version package.json carries', () => {
    const manifest = json('.release-please-manifest.json');
    const pkg = json('package.json');
    expect(manifest['.']).toBe(pkg['version']);
    expect(pkg['version']).toMatch(/^\d+\.\d+\.\d+(-pre\.\d+)?$/);
  });

  it('names the tag the way the first hand-cut tags were named', () => {
    // v0.1.0-pre.1 ... v0.1.0-pre.4 were cut by hand before this; every tag is
    // v<version> with no component, so the consumers' pinned URLs stay valid.
    expect(config['include-component-in-tag']).toBe(false);
  });
});

describe('the release workflow', () => {
  it('attaches the tarball and its checksum to the release', () => {
    expect(workflow).toContain('pnpm pack');
    expect(workflow).toContain('gh release upload');
    expect(workflow).toContain('sha256');
  });

  it('publishes to npm only when the owner has switched it on', () => {
    // Publishing waits for the owner's word: the repository variable
    // NPM_PUBLISH is unset until he says so, and a release without it cuts the
    // tag and the tarball and stops.
    expect(workflow).toMatch(
      /publish:\n\s+needs: release-please\n\s+if: \$\{\{ needs\.release-please\.outputs\.release_created == 'true' && vars\.NPM_PUBLISH == 'true' \}\}/,
    );
  });

  it('checks and publishes this package, not another one', () => {
    expect(workflow).toContain('@geolith/styles@$VERSION');
    expect(workflow).not.toContain('@geolith/globe');
  });
});

describe('the branch-name check', () => {
  it('leaves the branches of release-please and dependabot alone', () => {
    // Their branch names are fixed by the tools and cannot match the house
    // pattern, so a release PR could never pass the check. The job is skipped
    // for them (a skipped job is a pass); every other branch is still checked.
    const lint = read('.github/workflows/lint-branch.yml');
    expect(lint).toContain("!startsWith(github.head_ref, 'release-please--')");
    expect(lint).toContain("!startsWith(github.head_ref, 'dependabot/')");
    expect(lint).toContain(
      "regex: '^(feat|fix|docs|style|refactor|perf|test|build|ci|chore|revert)/[a-z0-9]+(-[a-z0-9]+)*$'",
    );
  });
});
