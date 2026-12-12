export type FetchFn = (input: string, init?: RequestInit) => Promise<Response>;

/** Liefert eine Download-Funktion für Textinhalte mit Timeout und deutschen Fehlermeldungen. */
export function createFetchText(fetchFn: FetchFn): (url: string, timeoutMs?: number) => Promise<string> {
  return async (url: string, timeoutMs = 30_000): Promise<string> => {
    let parsed: URL;
    try {
      parsed = new URL(url);
    } catch {
      throw new Error('Ungültige Adresse');
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new Error('Nur http- und https-Adressen werden unterstützt');
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      let res: Response;
      try {
        res = await fetchFn(url, { signal: controller.signal, redirect: 'follow' });
      } catch {
        if (controller.signal.aborted) throw new Error('Zeitüberschreitung beim Download');
        throw new Error('Download fehlgeschlagen (Netzwerkfehler)');
      }
      if (!res.ok) throw new Error(`Download fehlgeschlagen (HTTP ${res.status})`);
      try {
        return await res.text();
      } catch {
        if (controller.signal.aborted) throw new Error('Zeitüberschreitung beim Download');
        throw new Error('Download fehlgeschlagen (Verbindung abgebrochen)');
      }
    } finally {
      clearTimeout(timer);
    }
  };
}
