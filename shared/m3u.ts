import type { M3uEntry, StreamHeaders, StreamVariant } from './types';

/**
 * Ausweich-Adresse eines Eintrags, zwischen #EXTINF und der Adresszeile:
 *   #COLINTV-FALLBACK:https://alt.example/zdf.m3u8 http-referrer="https://www.zdf.de/" http-user-agent="…"
 * Andere Player überlesen die Zeile als Kommentar und spielen die Hauptadresse.
 */
export const FALLBACK_DIRECTIVE = '#COLINTV-FALLBACK:';

interface PendingInfo {
  attrs: Map<string, string>;
  title: string;
  headers: StreamHeaders;
  fallbacks: StreamVariant[];
}

/** Splittet eine #EXTINF-Zeile am ersten Komma außerhalb von Anführungszeichen. */
function splitExtinf(line: string): { attrPart: string; title: string } {
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') inQuotes = !inQuotes;
    else if (ch === ',' && !inQuotes) {
      return { attrPart: line.slice(0, i), title: line.slice(i + 1).trim() };
    }
  }
  return { attrPart: line, title: '' };
}

function parseAttributes(part: string): Map<string, string> {
  const attrs = new Map<string, string>();
  const re = /([\w-]+)="([^"]*)"/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(part)) !== null) {
    const [, key, value] = m;
    if (key !== undefined && value !== undefined) attrs.set(key.toLowerCase(), value.trim());
  }
  return attrs;
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}

function headersFromAttrs(attrs: Map<string, string>): StreamHeaders {
  const headers: StreamHeaders = {};
  const referrer = attrs.get('http-referrer') ?? attrs.get('http-referer');
  const userAgent = attrs.get('http-user-agent');
  if (referrer) headers.referrer = referrer;
  if (userAgent) headers.userAgent = userAgent;
  return headers;
}

/** Liest eine #COLINTV-FALLBACK-Zeile; null, wenn keine http(s)-Adresse darin steht. */
function parseFallback(line: string): StreamVariant | null {
  const rest = line.slice(FALLBACK_DIRECTIVE.length).trim();
  const space = rest.search(/\s/);
  const url = space < 0 ? rest : rest.slice(0, space);
  if (!/^https?:\/\//i.test(url)) return null;
  return { url, headers: headersFromAttrs(parseAttributes(space < 0 ? '' : rest.slice(space))) };
}

/** Schreibt eine Ausweich-Adresse als #COLINTV-FALLBACK-Zeile (Gegenstück zu parseFallback). */
export function formatFallback(variant: StreamVariant): string {
  const attr = (key: string, value: string | undefined): string => (value ? ` ${key}="${value.replace(/"/g, '')}"` : '');
  return `${FALLBACK_DIRECTIVE}${variant.url.replace(/\s/g, '%20')}${attr('http-referrer', variant.headers.referrer)}${attr('http-user-agent', variant.headers.userAgent)}`;
}

function applyVlcOpt(line: string, headers: StreamHeaders): void {
  const opt = line.slice('#EXTVLCOPT:'.length);
  const eq = opt.indexOf('=');
  if (eq < 0) return;
  const key = opt.slice(0, eq).trim().toLowerCase();
  const value = opt.slice(eq + 1).trim();
  if (!value) return;
  if (key === 'http-referrer' || key === 'http-referer') headers.referrer = value;
  else if (key === 'http-user-agent') headers.userAgent = value;
}

/**
 * Parst eine M3U/M3U8-Playlist. Liest tvg-id, tvg-name, tvg-logo, group-title,
 * http-referrer/http-user-agent (Attribut), #EXTVLCOPT und Ausweich-Adressen (#COLINTV-FALLBACK).
 */
export function parseM3u(text: string): M3uEntry[] {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/);
  const firstContent = lines.find((l) => l.trim() !== '')?.trim() ?? '';
  if (!firstContent.startsWith('#EXTM3U') && !firstContent.startsWith('#EXTINF')) {
    throw new Error('Keine gültige M3U-Playlist');
  }

  const entries: M3uEntry[] = [];
  let pending: PendingInfo | null = null;

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith('#EXTINF')) {
      const { attrPart, title } = splitExtinf(line);
      const attrs = parseAttributes(attrPart);
      pending = { attrs, title, headers: headersFromAttrs(attrs), fallbacks: [] };
      continue;
    }
    if (line.startsWith('#EXTVLCOPT:')) {
      if (pending) applyVlcOpt(line, pending.headers);
      continue;
    }
    if (line.startsWith(FALLBACK_DIRECTIVE)) {
      const variant = parseFallback(line);
      if (pending && variant) pending.fallbacks.push(variant);
      continue;
    }
    if (line.startsWith('#')) continue;

    const url = line;
    const attrs = pending?.attrs ?? new Map<string, string>();
    const tvgName = attrs.get('tvg-name') ?? '';
    entries.push({
      name: pending?.title || tvgName || hostOf(url),
      url,
      tvgId: attrs.get('tvg-id') ?? '',
      tvgName,
      tvgLogo: attrs.get('tvg-logo') ?? '',
      groupTitle: attrs.get('group-title') ?? '',
      headers: pending ? { ...pending.headers } : {},
      fallbacks: pending ? pending.fallbacks : [],
    });
    pending = null;
  }

  if (entries.length === 0) throw new Error('Die Playlist enthält keine Sender');
  return entries;
}
