import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(__dirname, '../..');
const read = (p: string) => readFileSync(resolve(root, p), 'utf8');

// Kafka and the /games/stream route were removed: no live deploy used them.
describe('no Kafka path', () => {
  it('has no events package and no kafkajs dependency', () => {
    expect(existsSync(resolve(root, 'packages/events'))).toBe(false);
    expect(read('api/package.json')).not.toContain('kafkajs');
  });

  it('does not register /games/stream, and still registers the other routes', () => {
    const app = read('api/src/app.ts');
    expect(app).not.toContain('Stream');
    for (const route of ['registerGamesRoutes', 'registerPredictRoutes', 'registerPlayersRoutes']) {
      expect(app).toContain(route);
    }
    expect(read('docs/api/openapi.yaml')).not.toContain('/games/stream');
  });
});
