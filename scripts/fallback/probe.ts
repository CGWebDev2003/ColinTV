// Prüft, ob eine Stream-Adresse antwortet und eine abspielbare HLS-Playlist oder Mediendatei liefert.
import type { StreamHeaders } from '../../shared/types';
import type { CheckResult } from './merge';

export type FetchFn = (input: string, init?: RequestInit) => Promise<Response>;

/** Browser-Kennung wie im ColinTV-Player (Chromium), damit Server gleich antworten. */
export const DEFAULT_USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';

const MAX_PLAYLIST_BYTES = 512 * 1024;

class CheckError extends Error {
  constructor(
    message: string,
    readonly status: number | null = null,
  ) {
    super(message);
  }
}

function requestHeaders(headers: StreamHeaders): Record<string, string> {
  const h: Record<string, string> = { 'user-agent': headers.userAgent ?? DEFAULT_USER_AGENT, accept: '*/*' };
  if (headers.referrer) h.referer = headers.referrer;
  return h;
}

/** Liest höchstens `limit` Bytes als Text und bricht den Rest ab (Live-Streams enden nie). */
async function readLimited(res: Response, limit: number): Promise<string> {
  const reader = res.body?.getReader();
  if (!reader) return '';
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    size += value.byteLength;
    if (size >= limit) {
      await reader.cancel();
      break;
    }
  }
  return new TextDecoder().decode(Buffer.concat(chunks));
}

type Body = { kind: 'media'; status: number } | { kind: 'text'; status: number; text: string; url: string };

async function load(fetchFn: FetchFn, url: string, headers: StreamHeaders, signal: AbortSignal): Promise<Body> {
  let res: Response;
  try {
    res = await fetchFn(url, { headers: requestHeaders(headers), redirect: 'follow', signal });
  } catch {
    throw new CheckError(signal.aborted ? 'Zeitüberschreitung' : 'Netzwerkfehler');
  }
  if (!res.ok) {
    await res.body?.cancel();
    throw new CheckError(`HTTP ${res.status}`, res.status);
  }
  const type = (res.headers.get('content-type') ?? '').toLowerCase();
  if (type.includes('mpegurl')) return { kind: 'text', status: res.status, text: await readLimited(res, MAX_PLAYLIST_BYTES), url: res.url || url };
  if (type.startsWith('video/mp2t')) {
    await res.body?.cancel();
    throw new CheckError('MPEG-TS direkt wird nicht unterstützt', res.status);
  }
  if (type.startsWith('video/') || type.startsWith('audio/')) {
    await res.body?.cancel();
    return { kind: 'media', status: res.status };
  }
  return { kind: 'text', status: res.status, text: await readLimited(res, MAX_PLAYLIST_BYTES), url: res.url || url };
}

/** Erste Varianten-Adresse einer Master-Playlist, aufgelöst gegen deren Adresse. */
export function firstVariant(master: string, baseUrl: string): string | null {
  const lines = master.split(/\r?\n/).map((l) => l.trim());
  const i = lines.findIndex((l) => l.startsWith('#EXT-X-STREAM-INF'));
  if (i < 0) return null;
  const uri = lines.slice(i + 1).find((l) => l !== '' && !l.startsWith('#'));
  if (!uri) return null;
  try {
    return new URL(uri, baseUrl).href;
  } catch {
    return null;
  }
}

const isMediaPlaylist = (text: string): boolean => text.includes('#EXTINF') || text.includes('#EXT-X-TARGETDURATION');

/**
 * Prüft eine Adresse: HTTP-Antwort, HLS-Playlist (bei einer Master-Playlist auch die erste Variante)
 * oder direkte Mediendatei. Segmente werden nicht geladen.
 */
export async function checkStream(fetchFn: FetchFn, url: string, headers: StreamHeaders, timeoutMs: number): Promise<CheckResult> {
  const started = performance.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let status: number | null = null;
  try {
    const first = await load(fetchFn, url, headers, controller.signal);
    status = first.status;
    if (first.kind === 'media') return { ok: true, status, ms: performance.now() - started, reason: null };
    if (!first.text.includes('#EXTM3U')) throw new CheckError('Keine HLS-Playlist', status);
    const variant = firstVariant(first.text, first.url);
    if (variant) {
      const second = await load(fetchFn, variant, headers, controller.signal);
      if (second.kind === 'text' && !isMediaPlaylist(second.text)) throw new CheckError('Variante ohne Segmente', status);
    } else if (!isMediaPlaylist(first.text)) {
      throw new CheckError('Playlist ohne Segmente', status);
    }
    return { ok: true, status, ms: performance.now() - started, reason: null };
  } catch (err) {
    if (err instanceof CheckError) return { ok: false, status: err.status ?? status, ms: performance.now() - started, reason: err.message };
    const reason = controller.signal.aborted ? 'Zeitüberschreitung' : 'Verbindung abgebrochen';
    return { ok: false, status, ms: performance.now() - started, reason };
  } finally {
    clearTimeout(timer);
  }
}

/** Führt `fn` für alle Einträge aus, höchstens `limit` gleichzeitig. */
export async function mapPool<T>(items: readonly T[], limit: number, fn: (item: T, index: number) => Promise<void>): Promise<void> {
  let next = 0;
  const worker = async (): Promise<void> => {
    while (next < items.length) {
      const index = next++;
      const item = items[index];
      if (item !== undefined) await fn(item, index);
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, worker));
}
