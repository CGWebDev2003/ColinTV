// Führt mehrere M3U-Quellen zu einer Senderliste zusammen: ein Sender, mehrere Stream-Adressen.
import { normalizeId, normalizeName } from '../../shared/epg-match';
import { formatFallback } from '../../shared/m3u';
import { isBareIpUrl } from '../../shared/net';
import { MAX_FALLBACKS } from '../../shared/streams';
import type { M3uEntry, StreamHeaders } from '../../shared/types';

export interface SourceSpec {
  id: string;
  label: string;
  url: string;
  /** Nur Einträge mit diesem group-title übernehmen; leer = alle. */
  groups: readonly string[];
  /** Taugen die group-title der Quelle als Kategorie (z. B. „News“)? */
  categories: boolean;
  /** Vorrang der Adressen dieser Quelle: kleiner = bevorzugt. */
  urlRank: number;
}

export interface CheckResult {
  ok: boolean;
  /** HTTP-Status der letzten Antwort; null bei Netzwerkfehler oder Zeitüberschreitung */
  status: number | null;
  ms: number;
  reason: string | null;
}

export interface Candidate {
  url: string;
  headers: StreamHeaders;
  sourceId: string;
  sourceLabel: string;
  urlRank: number;
  /** Auflösung aus dem Namen, z. B. 1080 aus „ZDF (1080p)“; 0 = unbekannt */
  height: number;
  check: CheckResult | null;
}

export interface ChannelGroup {
  name: string;
  tvgId: string;
  tvgName: string;
  logo: string;
  category: string;
  candidates: Candidate[];
}

export interface LoadedSource {
  source: SourceSpec;
  entries: readonly M3uEntry[];
}

export interface Skipped {
  /** Webseiten statt Streams (YouTube, Twitch …) oder andere Protokolle */
  unsupported: number;
  /** Adressen mit nackter IP – ColinTV blendet sie ohnehin aus */
  ip: number;
  /** Gleiche Adresse in mehreren Quellen */
  duplicate: number;
}

export interface GroupOptions {
  keepIp: boolean;
}

const PAGE_HOSTS = /(^|\.)(youtube\.com|youtu\.be|twitch\.tv|dailymotion\.com|facebook\.com)$/i;
/** Kennzeichen wie Ⓖ (Geoblocking) oder Ⓨ (YouTube) aus Free-TV. */
const CIRCLED = /[Ⓐ-ⓩ]/g;

/** `ZDF HD (540p) [Geo-blocked] Ⓖ` → `ZDF HD` */
export function cleanName(name: string): string {
  return name
    .replace(/\(\s*\d{3,4}p\s*\)|\[[^\]]*\]/gi, ' ')
    .replace(CIRCLED, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** `ZDF (1080p)` → 1080; ohne Angabe 0. */
export function heightOf(name: string): number {
  const m = /\((\d{3,4})p\)/i.exec(name);
  return m?.[1] ? Number(m[1]) : 0;
}

/** Nur direkt abspielbare http(s)-Adressen; Webseiten wie YouTube spielt ColinTV nicht ab. */
export function isPlayableUrl(url: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
  return !PAGE_HOSTS.test(parsed.hostname);
}

/** http und https derselben Adresse gelten als Duplikat. */
const urlKey = (url: string): string => url.replace(/^https?:\/\//i, '').toLowerCase();

/** Feeds, die nur Qualität oder Verbreitungsgebiet angeben – derselbe Sender. Regionalfenster wie `@Koln` bleiben getrennt. */
const GENERIC_FEEDS = new Set(['sd', 'hd', 'fhd', 'uhd', '4k', 'dach', 'de', 'german', 'germany', 'at', 'austria', 'ch', 'switzerland']);

/** `ZDF.de@HD` → `zdf`, `WDRFernsehen.de@Koln` → `wdrfernsehen@koln`. */
export function idKey(tvgId: string): string {
  const base = tvgId ? normalizeId(tvgId) : '';
  if (!base) return '';
  const at = tvgId.indexOf('@');
  const feed = at >= 0 ? tvgId.slice(at + 1).toLowerCase() : '';
  return feed && !GENERIC_FEEDS.has(feed) ? `${base}@${feed}` : base;
}

/**
 * `WDR Fernsehen Thuringen (720p)` und `WDR Thüringen HD` → `wdrthuringen`: ohne Klammern, „HD“ und „Fernsehen“,
 * Umlaute einheitlich, weil manche Quellen sie weglassen.
 */
export function nameKey(name: string): string {
  return normalizeName(cleanName(name))
    .replace(/fernsehen/g, '')
    .replace(/ae/g, 'a')
    .replace(/oe/g, 'o')
    .replace(/ue/g, 'u');
}

/**
 * tvg-ids und tvg-names, die eine Quelle für mehrere Sender verwendet – Kodinerds nutzt z. B.
 * `WDRFernsehen.de` und „WDR HD“ für alle WDR-Fenster. Solche Merkmale taugen nicht zur Zuordnung.
 */
function ambiguousKeys(entries: readonly M3uEntry[]): Set<string> {
  const names = new Map<string, Set<string>>();
  const add = (key: string, name: string): void => {
    const set = names.get(key) ?? new Set<string>();
    set.add(name);
    names.set(key, set);
  };
  for (const e of entries) {
    const name = nameKey(e.name);
    const id = idKey(e.tvgId);
    if (id) add(`id:${id}`, name);
    const tvgName = e.tvgName ? nameKey(e.tvgName) : '';
    if (tvgName) add(`tvg:${tvgName}`, name);
  }
  return new Set([...names].filter(([, set]) => set.size > 1).map(([key]) => key));
}

/** Merkmale eines Eintrags in der Reihenfolge, in der sie einen bestehenden Sender finden. */
function keysOf(e: M3uEntry, ambiguous: ReadonlySet<string>): string[] {
  const keys: string[] = [];
  const id = idKey(e.tvgId);
  if (id && !ambiguous.has(`id:${id}`)) keys.push(`id:${id}`);
  const name = nameKey(e.name);
  if (name) keys.push(`name:${name}`);
  const tvgName = e.tvgName ? nameKey(e.tvgName) : '';
  if (tvgName && tvgName !== name && !ambiguous.has(`tvg:${tvgName}`)) keys.push(`name:${tvgName}`);
  return keys;
}

const usableCategory = (source: SourceSpec, group: string): string => (source.categories && group && group !== 'Undefined' ? group : '');

/**
 * Gruppiert die Einträge aller Quellen nach Sender. Erkannt wird ein Sender an der tvg-id
 * (ohne Länderkürzel und Qualitäts-Feed, `ZDF.de@HD` → `zdf`) und am bereinigten Namen.
 * Die Reihenfolge der Quellen bestimmt Name, tvg-id und Logo eines Senders: Die erste Quelle gewinnt.
 */
export function groupEntries(loaded: readonly LoadedSource[], options: GroupOptions): { groups: ChannelGroup[]; skipped: Skipped } {
  const groups: ChannelGroup[] = [];
  const byKey = new Map<string, ChannelGroup>();
  const urlsByGroup = new Map<ChannelGroup, Set<string>>();
  const skipped: Skipped = { unsupported: 0, ip: 0, duplicate: 0 };

  for (const { source, entries } of loaded) {
    const own = source.groups.length > 0 ? entries.filter((e) => source.groups.includes(e.groupTitle)) : entries;
    const ambiguous = ambiguousKeys(own);
    for (const e of own) {
      // Hauptadresse und Ausweich-Adressen (#COLINTV-FALLBACK, z. B. aus einer früheren Fallback-Liste)
      const variants = [{ url: e.url, headers: e.headers }, ...e.fallbacks].filter((v) => {
        if (!isPlayableUrl(v.url)) {
          skipped.unsupported++;
          return false;
        }
        if (!options.keepIp && isBareIpUrl(v.url)) {
          skipped.ip++;
          return false;
        }
        return true;
      });
      if (variants.length === 0) continue;

      const keys = keysOf(e, ambiguous);
      let group = keys.map((k) => byKey.get(k)).find((g) => g !== undefined);
      if (!group) {
        const tvgName = e.tvgName && !ambiguous.has(`tvg:${nameKey(e.tvgName)}`) ? e.tvgName : '';
        group = { name: cleanName(e.name) || e.url, tvgId: e.tvgId, tvgName, logo: e.tvgLogo, category: '', candidates: [] };
        groups.push(group);
        urlsByGroup.set(group, new Set());
      }
      for (const k of keys) if (!byKey.has(k)) byKey.set(k, group);
      if (!group.tvgId && e.tvgId) group.tvgId = e.tvgId;
      if (!group.logo && e.tvgLogo) group.logo = e.tvgLogo;
      if (!group.category) group.category = usableCategory(source, e.groupTitle);

      const seen = urlsByGroup.get(group) ?? new Set<string>();
      urlsByGroup.set(group, seen);
      for (const v of variants) {
        const key = urlKey(v.url);
        if (seen.has(key)) {
          skipped.duplicate++;
          continue;
        }
        seen.add(key);
        group.candidates.push({
          url: v.url,
          headers: { ...v.headers },
          sourceId: source.id,
          sourceLabel: source.label,
          urlRank: source.urlRank,
          height: heightOf(e.name),
          check: null,
        });
      }
    }
  }
  return { groups, skipped };
}

const checkOrder = (c: Candidate): number => (c.check === null ? 1 : c.check.ok ? 0 : 2);

/**
 * Reihenfolge der Ausweich-Adressen: erreichbar vor ungeprüft vor nicht erreichbar,
 * dann nach Quelle (offizielle Sender-Adressen zuerst), Auflösung und Antwortzeit.
 */
export function rankCandidates(candidates: readonly Candidate[]): Candidate[] {
  return [...candidates].sort(
    (a, b) =>
      checkOrder(a) - checkOrder(b) ||
      a.urlRank - b.urlRank ||
      b.height - a.height ||
      (a.check?.ok && b.check?.ok ? a.check.ms - b.check.ms : 0),
  );
}

export const isOnline = (g: ChannelGroup): boolean => g.candidates.some((c) => c.check?.ok === true);

/** Entfernt Zeichen, die die Attribut-Syntax einer #EXTINF-Zeile zerstören würden. */
const attr = (value: string): string => value.replace(/["\r\n]/g, '').trim();
const title = (value: string): string => value.replace(/[\r\n]/g, ' ').trim();

function extinf(attrs: Record<string, string>, name: string): string {
  const parts = Object.entries(attrs)
    .filter(([, v]) => v !== '')
    .map(([k, v]) => `${k}="${attr(v)}"`);
  return `#EXTINF:-1${parts.length ? ` ${parts.join(' ')}` : ''},${title(name)}`;
}

function entryLines(g: ChannelGroup, c: Candidate, name: string, groupTitle: string, fallbacks: readonly Candidate[] = []): string[] {
  const lines = [extinf({ 'tvg-id': g.tvgId, 'tvg-name': g.tvgName || g.name, 'tvg-logo': g.logo, 'group-title': groupTitle }, name)];
  if (c.headers.referrer) lines.push(`#EXTVLCOPT:http-referrer=${title(c.headers.referrer)}`);
  if (c.headers.userAgent) lines.push(`#EXTVLCOPT:http-user-agent=${title(c.headers.userAgent)}`);
  for (const f of fallbacks) lines.push(formatFallback(f));
  lines.push(c.url);
  return lines;
}

/**
 * Adressen für die ColinTV-Liste in Rangfolge. Adressen, die bei der Prüfung nicht erreichbar waren,
 * kommen nur hinein, wenn für den Sender gar keine Adresse erreichbar war (vielleicht nur kurz gestört).
 */
export function playlistCandidates(candidates: readonly Candidate[]): Candidate[] {
  const ranked = rankCandidates(candidates);
  const usable = ranked.filter((c) => c.check === null || c.check.ok);
  return (usable.length > 0 ? usable : ranked).slice(0, 1 + MAX_FALLBACKS);
}

/**
 * Ein Eintrag pro Sender zum Import in ColinTV: die beste Adresse als Stream, die übrigen als
 * #COLINTV-FALLBACK-Zeilen, zu denen ColinTV wechselt, wenn die beste ausfällt. Andere Player
 * überlesen diese Zeilen und spielen die beste Adresse.
 */
export function renderBestM3u(groups: readonly ChannelGroup[]): string {
  const lines = ['#EXTM3U'];
  for (const g of groups) {
    const [best, ...fallbacks] = playlistCandidates(g.candidates);
    if (best) lines.push(...entryLines(g, best, g.name, g.category, fallbacks));
  }
  return `${lines.join('\n')}\n`;
}

/** Alle Adressen pro Sender in Rangfolge, gruppiert nach Sender – zum Durchprobieren, z. B. in VLC. */
export function renderAllM3u(groups: readonly ChannelGroup[]): string {
  const lines = ['#EXTM3U'];
  for (const g of groups) {
    const ranked = rankCandidates(g.candidates);
    ranked.forEach((c, i) => {
      const state = c.check === null ? '' : c.check.ok ? '' : ' – nicht erreichbar';
      lines.push(...entryLines(g, c, `${g.name} · ${i + 1}/${ranked.length} · ${c.sourceLabel}${state}`, g.name));
    });
  }
  return `${lines.join('\n')}\n`;
}

export interface ReportSource {
  id: string;
  label: string;
  url: string;
  entries: number;
  error: string | null;
}

export interface Report {
  generatedAt: string;
  country: string;
  checked: boolean;
  sources: ReportSource[];
  skipped: Skipped;
  channels: {
    name: string;
    tvgId: string;
    logo: string;
    category: string;
    online: boolean | null;
    urls: { url: string; source: string; ok: boolean | null; status: number | null; ms: number | null; reason: string | null; headers: StreamHeaders }[];
  }[];
}

export function buildReport(args: { country: string; checked: boolean; sources: ReportSource[]; skipped: Skipped; groups: readonly ChannelGroup[]; now: Date }): Report {
  return {
    generatedAt: args.now.toISOString(),
    country: args.country,
    checked: args.checked,
    sources: args.sources,
    skipped: args.skipped,
    channels: args.groups.map((g) => ({
      name: g.name,
      tvgId: g.tvgId,
      logo: g.logo,
      category: g.category,
      online: args.checked ? isOnline(g) : null,
      urls: rankCandidates(g.candidates).map((c) => ({
        url: c.url,
        source: c.sourceLabel,
        ok: c.check?.ok ?? null,
        status: c.check?.status ?? null,
        ms: c.check ? Math.round(c.check.ms) : null,
        reason: c.check?.reason ?? null,
        headers: c.headers,
      })),
    })),
  };
}
