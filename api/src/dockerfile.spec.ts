import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(__dirname, '../..');

const read = (path: string): string => readFileSync(resolve(root, path), 'utf8');
const fromLines = (text: string): string[] =>
  [...text.matchAll(/^FROM\s+(\S+)/gm)].map((m) => m[1] ?? '');
const finalUser = (text: string): string | undefined =>
  [...text.matchAll(/^USER\s+(\S+)/gm)].map((m) => m[1]).at(-1);

// The old Nx-generated api/Dockerfile ran as root off an unpinned image. Only Dockerfile.standalone is kept.
describe('legacy api/Dockerfile', () => {
  it('is gone', () => {
    expect(existsSync(resolve(root, 'api/Dockerfile'))).toBe(false);
  });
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

  it('rebuilds the lockfile itself instead of trusting the nx prune', () => {
    const text = read(file);
    expect(text).toContain('link-workspace-modules.mjs');
    expect(text).toContain('npm install --package-lock-only --omit=dev');
  });

  it('pins every base image by digest', () => {
    const images = fromLines(read(file));
    expect(images.length).toBeGreaterThan(1);
    for (const image of images) expect(image).toContain('@sha256:');
  });

  it('removes the npm that ships in the node base image, which the runtime never runs', () => {
    expect(read(file)).toMatch(/rm -rf[^\n]*\/usr\/local\/lib\/node_modules\/npm/);
  });

  it('runs as a numeric non-root user', () => {
    const user = finalUser(read(file));
    expect(user).toMatch(/^[1-9]\d*(:\d+)?$/);
  });
});

// The runtime image once held vitest, tinypool and vite's esbuild binary, which Trivy flagged. Two causes:
// workspace packages listed dev tooling under `dependencies`, and a failed nx lockfile prune left the
// root lockfile in dist, so `npm install` kept every dev package as extraneous.
describe('api production dependencies', () => {
  const devTooling = ['vitest', 'vite', 'vite-tsconfig-paths', 'tinypool', 'esbuild'];
  const packageDirs = readdirSync(resolve(root, 'packages'), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);

  it.each(packageDirs)('packages/%s lists no dev tooling under dependencies', (dir) => {
    const pkg = JSON.parse(read(`packages/${dir}/package.json`)) as {
      dependencies?: Record<string, string>;
    };
    const leaked = Object.keys(pkg.dependencies ?? {}).filter((name) => devTooling.includes(name));
    expect(leaked).toEqual([]);
  });

  it('locks proxy-addr at 2.0.8 or newer (CVE-2026-90711)', () => {
    const lock = JSON.parse(read('package-lock.json')) as {
      packages: Record<string, { version: string }>;
    };
    const [major, minor, patch] = lock.packages['node_modules/proxy-addr'].version
      .split('.')
      .map(Number);
    expect([major, minor, patch >= 8 ? 8 : patch]).toEqual([2, 0, 8]);
  });

  it('pins proxy-addr for the pruned install too', () => {
    const pkg = JSON.parse(read('api/package.json')) as { overrides?: Record<string, string> };
    expect(pkg.overrides?.['proxy-addr']).toBe('^2.0.8');
  });

  it('standalone image builds its own production lockfile and installs with npm ci', () => {
    const text = read('api/Dockerfile.standalone');
    expect(text).toMatch(/rm -f package-lock\.json/);
    expect(text).toMatch(/npm ci --omit=dev/);
    expect(text).not.toMatch(/npm --omit=dev -f install/);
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

  it('upgrades the OS packages so a lagging base digest holds no fixable HIGH finding', () => {
    expect(read(file)).toMatch(/^RUN apk upgrade --no-cache/m);
  });

  it('rebuilds caddy with fixed klauspost/compress and x/net, which the caddy image still ships old', () => {
    const text = read(file);
    expect(text).toMatch(/go get [^\n]*github\.com\/klauspost\/compress@v1\.20\.[2-9]/);
    expect(text).toMatch(/go get [^\n]*golang\.org\/x\/net@v0\.(6[4-9]|[7-9]\d)/);
    expect(text).toMatch(/COPY --from=\S+ \/out\/caddy \/usr\/bin\/caddy/);
  });
});
