import type { Session } from 'electron';
import type { StreamHeaders } from '../../shared/types';

type RequestHeaders = Record<string, string>;
type ResponseHeaders = Record<string, string[]>;

/** Setzt Referer/Origin/User-Agent des aktiven Senders auf einen Stream-Request. */
function without(headers: RequestHeaders, names: readonly string[]): RequestHeaders {
  return Object.fromEntries(Object.entries(headers).filter(([key]) => !names.includes(key.toLowerCase())));
}

/** Setzt Referer/Origin/User-Agent des aktiven Senders auf einen Stream-Request. */
export function withStreamRequestHeaders(headers: RequestHeaders, active: StreamHeaders): RequestHeaders {
  let out = { ...headers };
  if (active.userAgent) {
    out = { ...without(out, ['user-agent']), 'User-Agent': active.userAgent };
  }
  if (active.referrer) {
    out = { ...without(out, ['referer', 'origin']), Referer: active.referrer };
    try {
      out.Origin = new URL(active.referrer).origin;
    } catch {
      // Ungültiger Referrer: nur Referer setzen.
    }
  }
  return out;
}

const CORS_KEYS = ['access-control-allow-origin', 'access-control-allow-headers', 'access-control-expose-headers', 'access-control-allow-credentials'];

/** Ersetzt CORS-Header der Antwort, damit hls.js den Stream aus der App laden darf. */
export function withCorsHeaders(headers: ResponseHeaders | undefined): ResponseHeaders {
  const out: ResponseHeaders = {};
  for (const [key, value] of Object.entries(headers ?? {})) {
    if (!CORS_KEYS.includes(key.toLowerCase())) out[key] = value;
  }
  out['Access-Control-Allow-Origin'] = ['*'];
  out['Access-Control-Allow-Headers'] = ['*'];
  out['Access-Control-Expose-Headers'] = ['*'];
  return out;
}

const STREAM_TYPES = new Set(['xhr', 'media', 'other']);

/**
 * Hängt sich in die Session: Stream-Requests (XHR/Media) bekommen die Header des aktiven Senders
 * und CORS-freundliche Antworten. Requests der App selbst bleiben unberührt.
 */
export class StreamHeaderHooks {
  private active: StreamHeaders = {};

  constructor(private readonly isAppUrl: (url: string) => boolean) {}

  setActive(headers: StreamHeaders): void {
    this.active = { ...headers };
  }

  install(session: Session): void {
    const filter = { urls: ['http://*/*', 'https://*/*'] };
    session.webRequest.onBeforeSendHeaders(filter, (details, callback) => {
      if (!STREAM_TYPES.has(details.resourceType) || this.isAppUrl(details.url)) {
        callback({ requestHeaders: details.requestHeaders });
        return;
      }
      // Die eigene Adresse der App geht Stream-Server nichts an; manche lehnen fremde Origins ab.
      callback({ requestHeaders: withStreamRequestHeaders(without(details.requestHeaders, ['origin']), this.active) });
    });
    session.webRequest.onHeadersReceived(filter, (details, callback) => {
      if (!STREAM_TYPES.has(details.resourceType) || this.isAppUrl(details.url)) {
        callback({});
        return;
      }
      callback({ responseHeaders: withCorsHeaders(details.responseHeaders) });
    });
  }
}
