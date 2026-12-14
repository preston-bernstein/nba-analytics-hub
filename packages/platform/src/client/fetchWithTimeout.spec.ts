import { describe, it, expect } from 'vitest';
import { fetchWithTimeout, DEFAULT_FETCH_TIMEOUT_MS } from './fetchWithTimeout.js';
import { fetchJson } from './fetchJson.js';
import { mockFetch } from '@nba-analytics-hub/testing';

const fetchMock = mockFetch();

// A fetch that never answers and rejects when its signal aborts, like the real one.
function hangUntilAborted(_url: string, init?: RequestInit): Promise<Response> {
  return new Promise((_resolve, reject) => {
    init?.signal?.addEventListener('abort', () => reject(init.signal?.reason));
  });
}

describe('fetchWithTimeout', () => {
  it('aborts a call that does not answer in time', async () => {
    fetchMock.mockImplementation(hangUntilAborted);
    await expect(fetchWithTimeout('https://x.test/', undefined, 20)).rejects.toMatchObject({
      name: 'TimeoutError',
    });
  });

  it('still honors a signal the caller passes', async () => {
    fetchMock.mockImplementation(hangUntilAborted);
    const caller = new AbortController();
    const pending = fetchWithTimeout('https://x.test/', { signal: caller.signal }, 60_000);
    caller.abort(new Error('caller gave up'));
    await expect(pending).rejects.toThrow('caller gave up');
  });

  it('has a default timeout of a few seconds', () => {
    expect(DEFAULT_FETCH_TIMEOUT_MS).toBeGreaterThan(0);
    expect(DEFAULT_FETCH_TIMEOUT_MS).toBeLessThanOrEqual(30_000);
  });
});

describe('fetchJson timeout', () => {
  it('sends an abort signal with every call', async () => {
    fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({}) });
    await fetchJson('https://x.test', '/p', 'Test');
    const init = fetchMock.mock.calls[0]?.[1] as RequestInit;
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });
});
