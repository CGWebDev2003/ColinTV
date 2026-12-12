import type { LoaderResponse, RetryConfig } from 'hls.js';

const TRANSIENT_CLIENT_ERRORS = new Set([400, 408, 425, 429]);

/**
 * Wie hls.js, wiederholt aber zusätzlich vorübergehende 4xx-Antworten. Manche FAST-Anbieter
 * erzeugen Segmente erst bei der ersten Anfrage und antworten bis dahin mit 400.
 */
export function shouldRetryFragment(
  config: RetryConfig | null | undefined,
  retryCount: number,
  _isTimeout: boolean,
  response: Pick<LoaderResponse, 'code'> | undefined,
  retry: boolean,
): boolean {
  if (!config || retryCount >= config.maxNumRetry) return false;
  if (retry) return true;
  const code = response?.code;
  return code !== undefined && TRANSIENT_CLIENT_ERRORS.has(code);
}
