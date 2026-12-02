// @vitest-environment node
import { mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { build, createServer, type InlineConfig } from 'vite';
import { mswWorkerPlugin } from '../mswWorkerPlugin';

const configFile = resolve(__dirname, '../vite.config.ts');
const packageWorker = readFileSync(
  createRequire(configFile).resolve('msw/mockServiceWorker.js'),
  'utf8'
);

// An app that is only an index.html, so the plugin runs without the web app's libraries.
// Vite needs the real path: the macOS temp folder is a symlink.
const bareApp = realpathSync(mkdtempSync(join(tmpdir(), 'web-bare-')));
writeFileSync(join(bareApp, 'index.html'), '<!doctype html><title>bare</title>');
afterAll(() => rmSync(bareApp, { recursive: true, force: true }));

const setups: [string, InlineConfig][] = [
  ['the web app config', { configFile }],
  ['the plugin alone', { configFile: false, root: bareApp, plugins: [mswWorkerPlugin()] }],
];

describe.each(setups)('/mockServiceWorker.js with %s', (_name, setup) => {
  it('is in the build output, as the installed msw ships it', async () => {
    const outDir = mkdtempSync(join(tmpdir(), 'web-dist-'));
    try {
      await build({ ...setup, logLevel: 'silent', build: { outDir } });

      expect(readFileSync(join(outDir, 'mockServiceWorker.js'), 'utf8')).toBe(packageWorker);
    } finally {
      rmSync(outDir, { recursive: true, force: true });
    }
  }, 60_000);

  it('is served by the dev server as JavaScript', async () => {
    const server = await createServer({
      ...setup,
      logLevel: 'silent',
      server: { port: 0 },
    });
    try {
      await server.listen();
      const address = server.httpServer?.address();
      const port = typeof address === 'object' ? address?.port : undefined;
      const reply = await fetch(`http://localhost:${port}/mockServiceWorker.js`);

      expect(reply.status).toBe(200);
      expect(reply.headers.get('content-type')).toContain('javascript');
      expect(await reply.text()).toBe(packageWorker);
    } finally {
      await server.close();
    }
  }, 60_000);
});
