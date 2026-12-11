import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(__dirname, '../..');

const read = (path: string): string => readFileSync(resolve(root, path), 'utf8');
const fromLines = (text: string): string[] =>
  [...text.matchAll(/^FROM\s+(\S+)/gm)].map((m) => m[1] ?? '');
const finalUser = (text: string): string | undefined =>
  [...text.matchAll(/^USER\s+(\S+)/gm)].map((m) => m[1]).at(-1);
const workspacePackages = (text: string): string[] =>
  [...text.matchAll(/workspace_modules\/@nba-analytics-hub\/([\w-]+)/g)]
    .map((m) => m[1] ?? '')
    .toSorted();

// The image installs the workspace modules that `nx docker:build` copies into dist.
// A name here that is not an api dependency made the image build fail with ENOENT.
describe('api Dockerfiles', () => {
  const pkg = JSON.parse(read('api/package.json')) as { dependencies: Record<string, string> };
  const declared = Object.keys(pkg.dependencies)
    .filter((name) => name.startsWith('@nba-analytics-hub/'))
    .map((name) => name.split('/')[1])
    .toSorted();

  it.each(['api/Dockerfile', 'api/Dockerfile.standalone'])(
    '%s installs exactly the workspace packages the api depends on',
    (file) => {
      expect(workspacePackages(read(file))).toEqual(declared);
    },
  );
});

// build.sh builds a clean checkout, and a clean checkout has no api/dist. The standalone file makes dist itself.
describe('api/Dockerfile.standalone', () => {
  const file = 'api/Dockerfile.standalone';

  it('exists', () => {
    expect(existsSync(resolve(root, file))).toBe(true);
  });

  it('builds dist in a stage instead of copying it from the host', () => {
    const text = read(file);
    expect(text).toMatch(/nx prune @nba-analytics-hub\/api/);
    expect(text).toMatch(/COPY --from=build \/repo\/api\/dist/);
  });

  it('regenerates the lockfile when nx falls back to the root one', () => {
    expect(read(file)).toMatch(/cmp -s package-lock\.json \/repo\/package-lock\.json/);
    expect(read(file)).toContain('npm install --package-lock-only');
  });

  it('pins every base image by digest', () => {
    const images = fromLines(read(file));
    expect(images.length).toBeGreaterThan(1);
    for (const image of images) expect(image).toContain('@sha256:');
  });

  it('runs as a numeric non-root user', () => {
    const user = finalUser(read(file));
    expect(user).toMatch(/^[1-9]\d*(:\d+)?$/);
  });
});

describe('web/Dockerfile', () => {
  const file = 'web/Dockerfile';

  it('pins every base image by digest', () => {
    for (const image of fromLines(read(file))) {
      expect(image).toContain('@sha256:');
    }
  });

  it('runs as a numeric non-root user with Caddy state under /tmp', () => {
    const text = read(file);
    expect(finalUser(text)).toMatch(/^[1-9]\d*(:\d+)?$/);
    expect(text).toMatch(/XDG_CONFIG_HOME=\/tmp\//);
    expect(text).toMatch(/XDG_DATA_HOME=\/tmp\//);
  });
});
