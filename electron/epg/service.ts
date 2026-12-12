import path from 'node:path';
import { buildEpgIndex, matchEpgId, type EpgIndex } from '../../shared/epg-match';
import { isArrayOf, isNumber, isRecord, isString, isStringOrNull } from '../../shared/guards';
import type { Channel, EpgStatus, NowNext, Programme, XmltvChannelInfo } from '../../shared/types';
import { JsonStore } from '../store';
import { maybeGunzip, parseXmltv } from './parse';

const HOUR = 3_600_000;
const STALE_AFTER_MS = 24 * HOUR;
const RETRY_AFTER_ERROR_MS = HOUR;
const WINDOW_BEFORE_MS = 6 * HOUR;
const WINDOW_AFTER_MS = 8 * 24 * HOUR;

interface EpgCacheFile {
  version: 1;
  sourceUrl: string;
  updatedAt: string | null;
  /** XMLTV-IDs, nach denen beim letzten Laden gefragt wurde (auch solche ohne Sendungen). */
  wanted: string[];
  byEpgId: Record<string, Programme[]>;
}

const emptyCache = (): EpgCacheFile => ({ version: 1, sourceUrl: '', updatedAt: null, wanted: [], byEpgId: {} });

interface EpgChannelsFile {
  version: 1;
  channels: XmltvChannelInfo[];
}

function isProgramme(v: unknown): v is Programme {
  return (
    isRecord(v) &&
    isNumber(v.start) &&
    isNumber(v.stop) &&
    isString(v.title) &&
    isString(v.subTitle) &&
    isString(v.desc) &&
    isString(v.category) &&
    isString(v.episode) &&
    isString(v.icon)
  );
}

function isCacheFile(v: unknown): v is EpgCacheFile {
  return (
    isRecord(v) &&
    v.version === 1 &&
    isString(v.sourceUrl) &&
    isStringOrNull(v.updatedAt) &&
    isArrayOf(v.wanted, isString) &&
    isRecord(v.byEpgId) &&
    Object.values(v.byEpgId).every((list) => isArrayOf(list, isProgramme))
  );
}

function isXmltvChannel(v: unknown): v is XmltvChannelInfo {
  return isRecord(v) && isString(v.id) && isArrayOf(v.names, isString);
}

function isChannelsFile(v: unknown): v is EpgChannelsFile {
  return isRecord(v) && v.version === 1 && isArrayOf(v.channels, isXmltvChannel);
}

export interface EpgServiceDeps {
  dataDir: string;
  now: () => number;
  getChannels: () => readonly Channel[];
  getUrl: () => string;
  fetchStream: (url: string) => Promise<AsyncIterable<Uint8Array>>;
}

/** Lädt die XMLTV-Quelle (täglich), hält nur Sendungen der eigenen Sender und beantwortet Jetzt/Danach- und Guide-Abfragen. */
export class EpgService {
  private cache: EpgCacheFile = emptyCache();
  private xmltvChannels: XmltvChannelInfo[] = [];
  private index: EpgIndex = buildEpgIndex([]);
  private assigned = new Map<string, string>();
  private inFlight: Promise<void> | null = null;
  private state: { state: EpgStatus['state']; error: string | null } = { state: 'idle', error: null };
  private lastFailure: { url: string; at: number } | null = null;
  private started = false;
  private timer: NodeJS.Timeout | null = null;
  private readonly listeners = new Set<() => void>();
  private readonly cacheStore: JsonStore<EpgCacheFile>;
  private readonly channelsStore: JsonStore<EpgChannelsFile>;

  constructor(private readonly deps: EpgServiceDeps) {
    this.cacheStore = new JsonStore(path.join(deps.dataDir, 'epg-cache.json'), emptyCache, isCacheFile);
    this.channelsStore = new JsonStore(path.join(deps.dataDir, 'epg-channels.json'), () => ({ version: 1, channels: [] }), isChannelsFile);
  }

  async init(): Promise<void> {
    [this.cache, { channels: this.xmltvChannels }] = await Promise.all([this.cacheStore.load(), this.channelsStore.load()]);
    this.index = buildEpgIndex(this.xmltvChannels);
    this.remap();
  }

  /** Erst aufrufen, wenn die Sender geladen sind: prüft sofort und danach stündlich, ob neu geladen werden muss. */
  async start(): Promise<void> {
    this.started = true;
    this.timer ??= setInterval(() => void this.maybeRefresh(), HOUR);
    this.timer.unref();
    await this.maybeRefresh();
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  onChange(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** Nach Änderungen an Sendern oder Einstellungen aufrufen: ordnet neu zu und lädt bei Bedarf nach. */
  async sync(): Promise<void> {
    this.remap();
    if (this.started) await this.maybeRefresh();
  }

  refresh(): Promise<void> {
    this.inFlight ??= this.load().finally(() => {
      this.inFlight = null;
    });
    return this.inFlight;
  }

  status(): EpgStatus {
    const visible = this.deps.getChannels().filter((c) => !c.hidden);
    const matched = visible.filter((c) => {
      const id = this.assigned.get(c.id);
      return id !== undefined && (this.cache.byEpgId[id]?.length ?? 0) > 0;
    }).length;
    return { state: this.state.state, updatedAt: this.cache.updatedAt, error: this.state.error, matched, total: visible.length };
  }

  channels(): XmltvChannelInfo[] {
    return this.xmltvChannels;
  }

  /** Sender-ID → zugeordnete XMLTV-ID (automatisch oder manuell). */
  assignments(): Record<string, string> {
    return Object.fromEntries(this.assigned);
  }

  nowNext(at: number): Record<string, NowNext> {
    const out: Record<string, NowNext> = {};
    for (const [channelId, list] of this.lists()) {
      const i = list.findIndex((p) => p.stop > at);
      if (i < 0) continue;
      const first = list[i];
      if (!first) continue;
      const running = first.start <= at;
      out[channelId] = running ? { now: first, next: list[i + 1] ?? null } : { now: null, next: first };
    }
    return out;
  }

  range(from: number, to: number): Record<string, Programme[]> {
    const out: Record<string, Programme[]> = {};
    for (const [channelId, list] of this.lists()) {
      const hits = list.filter((p) => p.stop > from && p.start < to);
      if (hits.length > 0) out[channelId] = hits;
    }
    return out;
  }

  private *lists(): Generator<[string, Programme[]]> {
    for (const [channelId, epgId] of this.assigned) {
      const list = this.cache.byEpgId[epgId];
      if (list && list.length > 0) yield [channelId, list];
    }
  }

  private remap(): void {
    this.assigned.clear();
    for (const c of this.deps.getChannels()) {
      const id = matchEpgId(c, this.index);
      if (id) this.assigned.set(c.id, id);
    }
  }

  /** Neu laden, wenn Adresse geändert, Daten älter als 24 h oder zugeordnete Sender nie angefragt wurden. */
  private async maybeRefresh(): Promise<void> {
    if (this.deps.getChannels().length === 0) return;
    const now = this.deps.now();
    const url = this.deps.getUrl();
    const updated = this.cache.updatedAt ? Date.parse(this.cache.updatedAt) : Number.NaN;
    const asked = new Set(this.cache.wanted);
    const unasked = [...this.assigned.values()].some((id) => !asked.has(id));
    const stale = this.cache.sourceUrl !== url || !Number.isFinite(updated) || now - updated >= STALE_AFTER_MS || unasked;
    const backingOff = this.lastFailure !== null && this.lastFailure.url === url && now - this.lastFailure.at < RETRY_AFTER_ERROR_MS;
    if (stale && !backingOff) await this.refresh();
  }

  private async load(): Promise<void> {
    const url = this.deps.getUrl();
    const now = this.deps.now();
    this.state = { state: 'loading', error: null };
    this.emit();
    try {
      if (!url.trim()) throw new Error('Keine EPG-Adresse eingetragen');
      const stream = await this.deps.fetchStream(url);
      let wanted: Set<string> | null = null;
      const result = await parseXmltv(maybeGunzip(stream), {
        from: now - WINDOW_BEFORE_MS,
        to: now + WINDOW_AFTER_MS,
        wanted: (xmltv) => (wanted = this.wantedIds(xmltv)),
      });
      // Ohne <programme> wird wanted nie abgefragt: trotzdem festhalten, wonach gefragt wurde.
      const asked = wanted ?? this.wantedIds(result.channels);
      this.xmltvChannels = result.channels;
      this.index = buildEpgIndex(result.channels);
      this.cache = { version: 1, sourceUrl: url, updatedAt: new Date(now).toISOString(), wanted: [...asked], byEpgId: Object.fromEntries(result.programmes) };
      this.lastFailure = null;
      this.remap();
      this.state = { state: 'idle', error: null };
      await Promise.all([this.cacheStore.save(this.cache), this.channelsStore.save({ version: 1, channels: this.xmltvChannels })]);
    } catch (err) {
      this.lastFailure = { url, at: now };
      const message = err instanceof Error ? err.message : String(err);
      this.state = { state: 'error', error: message };
    } finally {
      this.emit();
    }
  }

  private wantedIds(xmltv: readonly XmltvChannelInfo[]): Set<string> {
    const index = buildEpgIndex(xmltv);
    const ids = new Set<string>();
    for (const c of this.deps.getChannels()) {
      const id = matchEpgId(c, index);
      if (id) ids.add(id);
    }
    return ids;
  }

  private emit(): void {
    for (const l of this.listeners) l();
  }
}
