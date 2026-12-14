import type { Express, NextFunction, Request, Response } from 'express';

// Prometheus request metrics for the api, in the text exposition format. Counters and a histogram live in memory.
// The label is the route template, never the raw path, so a path with an id cannot make a new series per request.
const BUCKETS_SECONDS = [0.01, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10];
const UNMATCHED = 'unmatched';
export const METRICS_PATH = '/metrics';

interface Latency {
  buckets: number[];
  count: number;
  sum: number;
}

const requests = new Map<string, number>();
const latency = new Map<string, Latency>();

function routeLabel(req: Request): string {
  const template = req.route?.path;
  return typeof template === 'string' ? `${req.baseUrl}${template}` : UNMATCHED;
}

function observe(route: string, seconds: number): void {
  const entry = latency.get(route) ?? { buckets: BUCKETS_SECONDS.map(() => 0), count: 0, sum: 0 };
  BUCKETS_SECONDS.forEach((le, i) => {
    if (seconds <= le) entry.buckets[i] += 1;
  });
  entry.count += 1;
  entry.sum += seconds;
  latency.set(route, entry);
}

export function recordRequest(req: Request, res: Response, next: NextFunction): void {
  if (req.path === METRICS_PATH) return next();
  const started = process.hrtime.bigint();
  res.on('finish', () => {
    const route = routeLabel(req);
    const key = `method="${req.method}",route="${route}",status="${res.statusCode}"`;
    requests.set(key, (requests.get(key) ?? 0) + 1);
    observe(route, Number(process.hrtime.bigint() - started) / 1e9);
  });
  next();
}

function latencyLines(): string[] {
  const lines: string[] = [];
  for (const [route, entry] of latency) {
    BUCKETS_SECONDS.forEach((le, i) => {
      lines.push(
        `nba_api_http_request_duration_seconds_bucket{route="${route}",le="${le}"} ${entry.buckets[i]}`
      );
    });
    lines.push(
      `nba_api_http_request_duration_seconds_bucket{route="${route}",le="+Inf"} ${entry.count}`
    );
    lines.push(`nba_api_http_request_duration_seconds_sum{route="${route}"} ${entry.sum}`);
    lines.push(`nba_api_http_request_duration_seconds_count{route="${route}"} ${entry.count}`);
  }
  return lines;
}

export function renderMetrics(): string {
  const lines = [
    '# HELP nba_api_http_requests_total HTTP requests by method, route template and status.',
    '# TYPE nba_api_http_requests_total counter',
  ];
  for (const [key, value] of requests) lines.push(`nba_api_http_requests_total{${key}} ${value}`);
  lines.push(
    '# HELP nba_api_http_request_duration_seconds HTTP request latency by route template.'
  );
  lines.push('# TYPE nba_api_http_request_duration_seconds histogram');
  return [...lines, ...latencyLines()].join('\n') + '\n';
}

export function registerMetricsRoutes(app: Express): void {
  app.get(METRICS_PATH, (_req: Request, res: Response) => {
    res.type('text/plain; version=0.0.4; charset=utf-8').send(renderMetrics());
  });
}
