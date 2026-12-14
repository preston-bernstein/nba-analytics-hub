import type { NextFunction, Request, Response } from 'express';

// A per-client token bucket in front of every public route. One request can fan out to the games service and the
// predictor, so a flood from one caller would tie up both. The client is the socket peer: X-Forwarded-For is never
// read, because any caller can forge it. Behind one shared proxy, every caller shares one bucket.
const DEFAULT_RATE_PER_MINUTE = 300;
const DEFAULT_BURST = 60;
const MAX_CLIENTS = 1024;

export interface RateLimit {
  ratePerMinute: number;
  burst: number;
}

interface BucketOptions extends RateLimit {
  now?: () => number;
  maxClients?: number;
}

function positiveInt(env: NodeJS.ProcessEnv, name: string, fallback: number): number {
  const raw = env[name];
  if (raw === undefined) return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 1) {
    throw new Error(`${name} must be a whole number of at least 1, got "${raw}"`);
  }
  return value;
}

export function rateLimitFromEnv(env: NodeJS.ProcessEnv = process.env): RateLimit {
  return {
    ratePerMinute: positiveInt(env, 'API_RATE_PER_MINUTE', DEFAULT_RATE_PER_MINUTE),
    burst: positiveInt(env, 'API_RATE_BURST', DEFAULT_BURST),
  };
}

export class TokenBuckets {
  private readonly buckets = new Map<string, { tokens: number; at: number }>();
  private readonly perMs: number;
  private readonly now: () => number;
  private readonly maxClients: number;

  constructor(private readonly options: BucketOptions) {
    this.perMs = options.ratePerMinute / 60_000;
    this.now = options.now ?? Date.now;
    this.maxClients = options.maxClients ?? MAX_CLIENTS;
  }

  size(): number {
    return this.buckets.size;
  }

  /** Spends one token. Returns 0 when allowed, else the whole seconds to wait. */
  take(client: string): number {
    const now = this.now();
    const prior = this.buckets.get(client);
    this.buckets.delete(client); // re-insert below, so Map order stays least recently seen first
    const refilled = prior
      ? Math.min(this.options.burst, prior.tokens + (now - prior.at) * this.perMs)
      : this.options.burst;
    const allowed = refilled >= 1;
    this.buckets.set(client, { tokens: allowed ? refilled - 1 : refilled, at: now });
    this.evictOldest();
    return allowed ? 0 : Math.max(1, Math.ceil((1 - refilled) / this.perMs / 1000));
  }

  private evictOldest(): void {
    while (this.buckets.size > this.maxClients) {
      const oldest = this.buckets.keys().next().value;
      if (oldest === undefined) return;
      this.buckets.delete(oldest);
    }
  }
}

/** Express middleware. `exemptPaths` (probes and scrapes) are never counted or blocked. */
export function createRateLimiter(options: BucketOptions, exemptPaths: readonly string[] = []) {
  const buckets = new TokenBuckets(options);
  return (req: Request, res: Response, next: NextFunction): void => {
    if (exemptPaths.includes(req.path)) return next();
    const wait = buckets.take(req.socket.remoteAddress ?? 'unknown');
    if (wait === 0) return next();
    res.setHeader('Retry-After', String(wait));
    res.status(429).json({ error: 'rate limit exceeded' });
  };
}
