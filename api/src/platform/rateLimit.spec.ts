import express from 'express';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { TokenBuckets, createRateLimiter, rateLimitFromEnv } from './rateLimit.js';
import { describeIfSockets } from './testing/describeIfSockets.js';

describe('TokenBuckets', () => {
  it('allows a burst, then reports seconds to wait, then refills', () => {
    let now = 1_000;
    const buckets = new TokenBuckets({ ratePerMinute: 60, burst: 2, now: () => now });

    expect(buckets.take('a')).toBe(0);
    expect(buckets.take('a')).toBe(0);
    expect(buckets.take('a')).toBeGreaterThanOrEqual(1);
    now += 2_000;
    expect(buckets.take('a')).toBe(0);
  });

  it('keeps one bucket per client', () => {
    const buckets = new TokenBuckets({ ratePerMinute: 60, burst: 1, now: () => 0 });

    expect(buckets.take('a')).toBe(0);
    expect(buckets.take('a')).toBeGreaterThan(0);
    expect(buckets.take('b')).toBe(0);
  });

  it('stays bounded when many clients show up', () => {
    const buckets = new TokenBuckets({ ratePerMinute: 60, burst: 1, now: () => 0, maxClients: 4 });
    for (let i = 0; i < 50; i += 1) buckets.take(`client-${i}`);

    expect(buckets.size()).toBeLessThanOrEqual(4);
  });
});

describe('rateLimitFromEnv', () => {
  it('reads the limits from the environment', () => {
    const limit = rateLimitFromEnv({ API_RATE_PER_MINUTE: '12', API_RATE_BURST: '5' });
    expect(limit).toEqual({ ratePerMinute: 12, burst: 5 });
  });

  it('has defaults', () => {
    expect(rateLimitFromEnv({})).toEqual({ ratePerMinute: 300, burst: 60 });
  });

  it('fails loudly on a bad value', () => {
    expect(() => rateLimitFromEnv({ API_RATE_BURST: 'lots' })).toThrow(/API_RATE_BURST/);
    expect(() => rateLimitFromEnv({ API_RATE_PER_MINUTE: '0' })).toThrow(/API_RATE_PER_MINUTE/);
  });
});

describeIfSockets('createRateLimiter', () => {
  function appWith(burst: number) {
    const app = express();
    app.use(createRateLimiter({ ratePerMinute: 60, burst, now: () => 0 }, ['/health', '/metrics']));
    app.get('/games', (_req, res) => res.json({ ok: true }));
    app.get('/health', (_req, res) => res.send('ok'));
    return app;
  }

  it('answers 429 with Retry-After once the burst is spent', async () => {
    const app = appWith(2);
    const codes: number[] = [];
    for (let i = 0; i < 4; i += 1) codes.push((await request(app).get('/games')).status);
    expect(codes).toEqual([200, 200, 429, 429]);

    const blocked = await request(app).get('/games');
    expect(Number(blocked.headers['retry-after'])).toBeGreaterThanOrEqual(1);
    expect(blocked.body).toEqual({ error: 'rate limit exceeded' });
  });

  it('never limits the probe and scrape paths', async () => {
    const app = appWith(1);
    for (let i = 0; i < 5; i += 1) {
      expect((await request(app).get('/health')).status).toBe(200);
    }
  });

  it('ignores X-Forwarded-For, which any caller can forge', async () => {
    const app = appWith(1);
    await request(app).get('/games').set('X-Forwarded-For', '203.0.113.1');
    const second = await request(app).get('/games').set('X-Forwarded-For', '203.0.113.2');
    expect(second.status).toBe(429);
  });
});

describeIfSockets('the real app', () => {
  it('has the limiter and a small JSON body cap installed', async () => {
    vi.resetModules(); // a fresh app, so the other test's flood leaves no spent bucket behind
    const { app } = await import('../app.js');
    const big = await request(app)
      .post('/games')
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ pad: 'x'.repeat(40_000) }));
    expect(big.status).toBe(413);
  });

  it('answers 429 to a flood on a public route', async () => {
    vi.resetModules(); // a fresh app, so the other test's flood leaves no spent bucket behind
    const { app } = await import('../app.js');
    const codes = new Set<number>();
    for (let i = 0; i < 400; i += 1) codes.add((await request(app).get('/no-such-route')).status);
    expect(codes.has(429)).toBe(true);
  });
});
