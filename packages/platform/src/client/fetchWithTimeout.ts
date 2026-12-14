/** How long one upstream call may take before it is aborted. */
export const DEFAULT_FETCH_TIMEOUT_MS = 10_000;

/**
 * `fetch` with an abort timer, so a slow upstream cannot hold a request open forever.
 * A signal the caller passes still works: either one aborts the call.
 */
export function fetchWithTimeout(
  url: string,
  init?: RequestInit,
  timeoutMs: number = DEFAULT_FETCH_TIMEOUT_MS
): Promise<Response> {
  const timeout = AbortSignal.timeout(timeoutMs);
  const signal = init?.signal ? AbortSignal.any([init.signal, timeout]) : timeout;
  return fetch(url, { ...init, signal });
}
