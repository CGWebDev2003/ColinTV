export const LOGO_SCHEME = 'colintv-logo';

/** URL des lokalen Logo-Caches für ein Remote-Logo; leer, wenn kein Logo vorhanden ist. */
export function logoUrl(remote: string): string {
  if (!remote) return '';
  return `${LOGO_SCHEME}://logo/?u=${encodeURIComponent(remote)}`;
}

/** Liest die Remote-URL aus einer Logo-Cache-Anfrage; null bei ungültigen oder nicht-http(s)-Zielen. */
export function parseLogoRequest(requestUrl: string): string | null {
  let target: string | null;
  try {
    target = new URL(requestUrl).searchParams.get('u');
  } catch {
    return null;
  }
  if (!target) return null;
  try {
    const parsed = new URL(target);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? target : null;
  } catch {
    return null;
  }
}
