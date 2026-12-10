import { describe, it, expect } from 'vitest';
import { fetchJson, UpstreamStatusError } from './fetchJson.js';
import { mockFetch } from '@nba-analytics-hub/testing';

const BASE = 'https://api.example.com';

const fetchMock = mockFetch();

describe('fetchJson', () => {
  it('returns parsed JSON on success', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ data: 'test' }),
    });

    const result = await fetchJson(BASE, '/endpoint', 'Test');
    expect(result).toEqual({ data: 'test' });
  });

  it('throws on non-ok responses', async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 404, json: async () => ({}) });
    await expect(fetchJson(BASE, '/endpoint', 'Test')).rejects.toThrow(
      'Test request failed with status 404'
    );
  });

  it('keeps the status and the upstream error text on a non-ok response', async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      status: 400,
      json: async () => ({ error: 'date query param required' }),
    });
    const err = await fetchJson(BASE, '/endpoint', 'Test').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(UpstreamStatusError);
    expect(err).toMatchObject({ status: 400, upstreamMessage: 'date query param required' });
  });

  it('accepts URL object as path', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ ok: true }),
    });

    const url = new URL('/custom', BASE);
    url.searchParams.set('foo', 'bar');

    await fetchJson(BASE, url, 'Test');

    const [calledUrl] = fetchMock.mock.calls[0] as [string];
    expect(calledUrl).toContain('foo=bar');
  });
});

describe('fetchJson', () => {
  it('passes init options to fetch', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({}),
    });

    await fetchJson(BASE, '/endpoint', 'Test', {
      headers: { 'X-Custom': 'value' },
    });

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(init?.headers).toEqual({ 'X-Custom': 'value' });
  });
});
