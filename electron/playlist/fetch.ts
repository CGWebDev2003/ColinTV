import { Readable } from 'node:stream';
import type { ReadableStream as NodeReadableStream } from 'node:stream/web';

export type FetchFn = (input: string, init?: RequestInit) => Promise<Response>;

const TIMEOUT = 'Zeitüberschreitung beim Download';
const ABORTED = 'Download fehlgeschlagen (Verbindung abgebrochen)';

function checkUrl(url: string): void {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error('Ungültige Adresse');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Nur http- und https-Adressen werden unterstützt');
  }
}

async function open(fetchFn: FetchFn, url: string, signal: AbortSignal): Promise<Response> {
  checkUrl(url);
  let res: Response;
  try {
    res = await fetchFn(url, { signal, redirect: 'follow' });
  } catch {
    if (signal.aborted) throw new Error(TIMEOUT);
    throw new Error('Download fehlgeschlagen (Netzwerkfehler)');
  }
  if (!res.ok) throw new Error(`Download fehlgeschlagen (HTTP ${res.status})`);
  return res;
}

/** Liefert eine Download-Funktion für Textinhalte mit Timeout und deutschen Fehlermeldungen. */
export function createFetchText(fetchFn: FetchFn): (url: string, timeoutMs?: number) => Promise<string> {
  return async (url: string, timeoutMs = 30_000): Promise<string> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await open(fetchFn, url, controller.signal);
      try {
        return await res.text();
      } catch {
        throw new Error(controller.signal.aborted ? TIMEOUT : ABORTED);
      }
    } finally {
      clearTimeout(timer);
    }
  };
}

/** Wie createFetchText, liefert aber einen Byte-Stream (für große Dateien wie XMLTV). */
export function createFetchStream(fetchFn: FetchFn): (url: string, timeoutMs?: number) => Promise<AsyncIterable<Uint8Array>> {
  return async (url: string, timeoutMs = 300_000): Promise<AsyncIterable<Uint8Array>> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let res: Response;
    try {
      res = await open(fetchFn, url, controller.signal);
    } catch (err) {
      clearTimeout(timer);
      throw err;
    }
    const body = res.body;
    async function* chunks(): AsyncGenerator<Uint8Array> {
      try {
        if (!body) return;
        // Der DOM-Typ ReadableStream und der Node-Typ beschreiben dasselbe Objekt (Web Streams in Node).
        for await (const chunk of Readable.fromWeb(body as NodeReadableStream<Uint8Array>)) {
          const data: unknown = chunk;
          if (data instanceof Uint8Array) yield data;
        }
      } catch {
        throw new Error(controller.signal.aborted ? TIMEOUT : ABORTED);
      } finally {
        clearTimeout(timer);
      }
    }
    return chunks();
  };
}
