import { fetchWithTimeout } from './fetchWithTimeout.js';

/** A non-ok answer from an upstream service. Keeps the status so callers can pass a 4xx on. */
export class UpstreamStatusError extends Error {
  constructor(
    errPrefix: string,
    readonly status: number,
    /** The `error` text from the upstream JSON body, when it sent one. */
    readonly upstreamMessage?: string
  ) {
    super(`${errPrefix} request failed with status ${status}`);
    this.name = 'UpstreamStatusError';
  }
}

async function readUpstreamMessage(res: Response): Promise<string | undefined> {
  try {
    const body = (await res.json()) as { error?: unknown } | null;
    return typeof body?.error === 'string' && body.error !== '' ? body.error : undefined;
  } catch {
    return undefined;
  }
}

export async function fetchJson<T>(
  baseUrl: string,
  path: string | URL,
  errPrefix: string,
  init?: Parameters<typeof fetch>[1]
): Promise<T> {
  const url = typeof path === 'string' ? new URL(path, baseUrl) : path;

  const res = await fetchWithTimeout(url.toString(), init);
  if (!res.ok) {
    throw new UpstreamStatusError(errPrefix, res.status, await readUpstreamMessage(res));
  }

  return (await res.json()) as T;
}
