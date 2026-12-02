import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import type { Plugin } from 'vite';

const WORKER_FILE = 'mockServiceWorker.js';

function readWorker(): string {
  const fromWeb = createRequire(join(__dirname, 'package.json'));
  return readFileSync(fromWeb.resolve(`msw/${WORKER_FILE}`), 'utf8');
}

/**
 * Serves the service worker that msw ships, at /mockServiceWorker.js, in the dev server and the build output.
 * The repo keeps no copy, so the worker always matches the installed msw version.
 */
export function mswWorkerPlugin(): Plugin {
  return {
    name: 'msw-worker',
    configureServer(server) {
      server.middlewares.use(`/${WORKER_FILE}`, (_request, response) => {
        response.setHeader('Content-Type', 'text/javascript');
        response.end(readWorker());
      });
    },
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: WORKER_FILE,
        source: readWorker(),
      });
    },
  };
}
