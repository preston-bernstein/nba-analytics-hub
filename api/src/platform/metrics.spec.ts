import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { app } from '../app.js';
import { describeIfSockets } from './testing/describeIfSockets.js';

describeIfSockets('GET /metrics', () => {
  it('serves Prometheus text and counts a request by its route template', async () => {
    await request(app).get('/health');
    const res = await request(app).get('/metrics');

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('text/plain');
    expect(res.text).toContain(
      'nba_api_http_requests_total{method="GET",route="/health",status="200"}'
    );
    expect(res.text).toContain(
      'nba_api_http_request_duration_seconds_bucket{route="/health",le="+Inf"}'
    );
  });

  it('labels an unknown path as unmatched, never by its raw path', async () => {
    await request(app).get('/no/such/path/secret-entity');
    const res = await request(app).get('/metrics');

    expect(res.text).not.toContain('secret-entity');
    expect(res.text).toContain('route="unmatched"');
  });

  it('does not count its own scrapes', async () => {
    await request(app).get('/metrics');
    const res = await request(app).get('/metrics');

    expect(res.text).not.toContain('route="/metrics"');
  });
});

describe('api/observability/slo.yaml', () => {
  it('names metrics the api exports', () => {
    const slo = readFileSync(resolve(__dirname, '../../observability/slo.yaml'), 'utf8');
    expect(slo).toContain('service: nba-analytics-hub-api');
    expect(slo).toContain('metric: nba_api_http_requests_total');
    expect(slo).toContain('metric: nba_api_http_request_duration_seconds');
  });
});
