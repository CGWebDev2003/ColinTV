import type { M3uEntry, StreamHeaders } from './types';

interface PendingInfo {
  attrs: Map<string, string>;
  title: string;
  headers: StreamHeaders;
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
 * http-referrer/http-user-agent (Attribut) und #EXTVLCOPT.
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
      pending = { attrs, title, headers: headersFromAttrs(attrs) };
      continue;
    }
    if (line.startsWith('#EXTVLCOPT:')) {
      if (pending) applyVlcOpt(line, pending.headers);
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
    });
    pending = null;
  }

  if (entries.length === 0) throw new Error('Die Playlist enthält keine Sender');
  return entries;
}
