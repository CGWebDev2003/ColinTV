import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { ALL_CHANNELS, DEFAULT_PLAYLIST_NAME, DEFAULT_PLAYLIST_URL, DEFAULT_SETTINGS, DEFAULT_STATE } from '../shared/defaults';
import { isAppState, isArrayOf, isFavoriteList, isRecord, isSettings, isSource, isStoredChannel } from '../shared/guards';
import { parseM3u } from '../shared/m3u';
import { moveToPosition, renumber } from '../shared/numbering';
import { allStreams, validPreferredUrl } from '../shared/streams';
import type { AppStateFile, Channel, ChannelStatus, FavoriteList, ImportResult, Settings, Source, StoredChannel } from '../shared/types';
import { mergeChannels } from './playlist/import';
import { JsonStore } from './store';

export const DEFAULT_SOURCE_ID = 'iptv-org-de';
const DAY_MS = 24 * 60 * 60 * 1000;

interface ChannelsFile { version: 1; channels: StoredChannel[] }
interface SourcesFile { version: 1; sources: Source[] }
interface FavoritesFile { version: 1; lists: FavoriteList[] }

const isChannelsFile = (v: unknown): v is ChannelsFile => isRecord(v) && v.version === 1 && isArrayOf(v.channels, isStoredChannel);

/** Ergänzt Felder, die ältere channels.json noch nicht kennen. */
function fromStored(stored: StoredChannel): Channel {
  const channel = { ...stored, fallbacks: stored.fallbacks ?? [] };
  return { ...channel, preferredUrl: validPreferredUrl(channel, stored.preferredUrl ?? null) };
}
const isSourcesFile = (v: unknown): v is SourcesFile => isRecord(v) && v.version === 1 && isArrayOf(v.sources, isSource);
const isFavoritesFile = (v: unknown): v is FavoritesFile => isRecord(v) && v.version === 1 && isArrayOf(v.lists, isFavoriteList);

export interface RepoDeps {
  fetchText: (url: string) => Promise<string>;
  now: () => Date;
}

export interface RepoSnapshot {
  channels: Channel[];
  sources: Source[];
  favorites: FavoriteList[];
  settings: Settings;
  state: AppStateFile;
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

/** Hält den Datenbestand der App im Speicher und schreibt jede Änderung nach data/. */
export class AppRepository {
  private channels: Channel[] = [];
  private sources: Source[] = [];
  private favorites: FavoriteList[] = [];
  private settings: Settings = { ...DEFAULT_SETTINGS };
  private state: AppStateFile = { ...DEFAULT_STATE };
  private readonly listeners = new Set<() => void>();
  private readonly loading = new Map<string, Promise<ImportResult>>();

  private readonly channelsStore: JsonStore<ChannelsFile>;
  private readonly sourcesStore: JsonStore<SourcesFile>;
  private readonly favoritesStore: JsonStore<FavoritesFile>;
  private readonly settingsStore: JsonStore<Settings>;
  private readonly stateStore: JsonStore<AppStateFile>;

  constructor(readonly dataDir: string, private readonly deps: RepoDeps) {
    const file = (name: string): string => path.join(dataDir, name);
    this.channelsStore = new JsonStore(file('channels.json'), () => ({ version: 1, channels: [] }), isChannelsFile);
    this.sourcesStore = new JsonStore(
      file('sources.json'),
      () => ({
        version: 1,
        sources: [{ id: DEFAULT_SOURCE_ID, name: DEFAULT_PLAYLIST_NAME, kind: 'url', location: DEFAULT_PLAYLIST_URL, lastLoadedAt: null, lastError: null }],
      }),
      isSourcesFile,
    );
    this.favoritesStore = new JsonStore(file('favorites.json'), () => ({ version: 1, lists: [] }), isFavoritesFile);
    this.settingsStore = new JsonStore(file('settings.json'), () => ({ ...DEFAULT_SETTINGS }), isSettings);
    this.stateStore = new JsonStore(file('state.json'), () => ({ ...DEFAULT_STATE }), isAppState);
  }

  async init(): Promise<void> {
    const [channels, sources, favorites, settings, state] = await Promise.all([
      this.channelsStore.load(),
      this.sourcesStore.load(),
      this.favoritesStore.load(),
      this.settingsStore.load(),
      this.stateStore.load(),
    ]);
    this.channels = renumber(channels.channels.map(fromStored));
    this.sources = sources.sources;
    this.favorites = favorites.lists;
    this.settings = settings;
    this.state = state;
  }

  snapshot(): RepoSnapshot {
    return { channels: this.channels, sources: this.sources, favorites: this.favorites, settings: this.settings, state: this.state };
  }

  getChannel(id: string): Channel | undefined {
    return this.channels.find((c) => c.id === id);
  }

  onChange(cb: () => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  private emit(): void {
    for (const cb of this.listeners) cb();
  }

  // ---- Quellen -------------------------------------------------------------

  async refreshStaleSources(maxAgeMs = DAY_MS): Promise<void> {
    const now = this.deps.now().getTime();
    const stale = this.sources.filter((s) => !s.lastLoadedAt || now - Date.parse(s.lastLoadedAt) > maxAgeMs);
    for (const s of stale) await this.reloadSource(s.id);
  }

  reloadSource(id: string): Promise<ImportResult> {
    const running = this.loading.get(id);
    if (running) return running;
    const job = this.doReload(id).finally(() => this.loading.delete(id));
    this.loading.set(id, job);
    return job;
  }

  private async readSource(source: Source): Promise<string> {
    if (source.kind === 'url') return this.deps.fetchText(source.location);
    try {
      return await readFile(source.location, 'utf8');
    } catch {
      throw new Error('Datei nicht gefunden oder nicht lesbar');
    }
  }

  private async doReload(id: string): Promise<ImportResult> {
    const source = this.sources.find((s) => s.id === id);
    if (!source) return { ok: false, added: 0, removed: 0, error: 'Quelle nicht gefunden' };
    try {
      const entries = parseM3u(await this.readSource(source));
      // Während des Downloads entfernt: nichts übernehmen, sonst blieben Sender ohne Quelle zurück.
      if (!this.sources.some((s) => s.id === id)) return { ok: false, added: 0, removed: 0, error: 'Quelle wurde entfernt' };
      const { channels, added, removed } = mergeChannels(this.channels, id, entries);
      this.channels = channels;
      this.updateSource(id, { lastLoadedAt: this.deps.now().toISOString(), lastError: null });
      await this.pruneDanglingReferences();
      await Promise.all([this.saveChannels(), this.saveSources()]);
      this.emit();
      return { ok: true, added, removed, error: null };
    } catch (err) {
      const message = errorMessage(err);
      if (!this.sources.some((s) => s.id === id)) return { ok: false, added: 0, removed: 0, error: message };
      this.updateSource(id, { lastError: message });
      await this.saveSources();
      this.emit();
      return { ok: false, added: 0, removed: 0, error: message };
    }
  }

  async addSource(kind: Source['kind'], name: string, location: string): Promise<ImportResult> {
    const source: Source = { id: randomUUID(), name: name.trim() || location, kind, location: location.trim(), lastLoadedAt: null, lastError: null };
    this.sources = [...this.sources, source];
    const result = await this.reloadSource(source.id);
    if (!result.ok) {
      this.sources = this.sources.filter((s) => s.id !== source.id);
      await this.saveSources();
      this.emit();
    }
    return result;
  }

  async removeSource(id: string): Promise<void> {
    this.sources = this.sources.filter((s) => s.id !== id);
    this.channels = renumber(this.channels.filter((c) => c.sourceId !== id));
    await this.pruneDanglingReferences();
    await Promise.all([this.saveChannels(), this.saveSources()]);
    this.emit();
  }

  private updateSource(id: string, patch: Partial<Source>): void {
    this.sources = this.sources.map((s) => (s.id === id ? { ...s, ...patch } : s));
  }

  // ---- Sender --------------------------------------------------------------

  async moveChannel(id: string, position: number): Promise<void> {
    this.channels = moveToPosition(this.channels, id, position);
    await this.saveChannels();
    this.emit();
  }

  async setHidden(id: string, hidden: boolean): Promise<void> {
    await this.patchChannel(id, { hidden, hiddenReason: hidden ? 'user' : null });
  }

  async setStatus(id: string, status: ChannelStatus): Promise<void> {
    if (this.getChannel(id)?.status === status) return;
    await this.patchChannel(id, { status });
  }

  /**
   * Der Player meldet, welche Adresse läuft. Der Sender gilt dann als erreichbar; läuft eine
   * Ausweich-Adresse, wird sie gemerkt und beim nächsten Start zuerst versucht. Unbekannte Adressen
   * ändern nichts an der gemerkten Adresse.
   */
  async markPlaying(id: string, url: string): Promise<void> {
    const channel = this.getChannel(id);
    if (!channel) return;
    const known = allStreams(channel).some((v) => v.url === url);
    const preferredUrl = known ? validPreferredUrl(channel, url) : channel.preferredUrl;
    if (channel.status === 'ok' && channel.preferredUrl === preferredUrl) return;
    await this.patchChannel(id, { status: 'ok', preferredUrl });
  }

  async setEpgOverride(id: string, epgId: string | null): Promise<void> {
    await this.patchChannel(id, { epgOverride: epgId && epgId.trim() ? epgId.trim() : null });
  }

  private async patchChannel(id: string, patch: Partial<Channel>): Promise<void> {
    if (!this.getChannel(id)) return;
    this.channels = this.channels.map((c) => (c.id === id ? { ...c, ...patch } : c));
    await this.saveChannels();
    this.emit();
  }

  // ---- Favoriten -----------------------------------------------------------

  async createFavoriteList(name: string): Promise<FavoriteList> {
    const list: FavoriteList = { id: randomUUID(), name: name.trim() || 'Favoriten', channelIds: [] };
    this.favorites = [...this.favorites, list];
    await this.saveFavorites();
    this.emit();
    return list;
  }

  async renameFavoriteList(id: string, name: string): Promise<void> {
    const trimmed = name.trim();
    if (!trimmed) return;
    await this.patchFavorites((l) => (l.id === id ? { ...l, name: trimmed } : l));
  }

  async removeFavoriteList(id: string): Promise<void> {
    this.favorites = this.favorites.filter((l) => l.id !== id);
    if (this.state.activeListId === id) {
      this.state = { ...this.state, activeListId: ALL_CHANNELS };
      await this.saveState();
    }
    await this.saveFavorites();
    this.emit();
  }

  async toggleFavorite(listId: string, channelId: string): Promise<void> {
    if (!this.getChannel(channelId)) return;
    await this.patchFavorites((l) => {
      if (l.id !== listId) return l;
      const has = l.channelIds.includes(channelId);
      return { ...l, channelIds: has ? l.channelIds.filter((id) => id !== channelId) : [...l.channelIds, channelId] };
    });
  }

  async moveFavorite(listId: string, channelId: string, index: number): Promise<void> {
    await this.patchFavorites((l) => {
      if (l.id !== listId || !l.channelIds.includes(channelId)) return l;
      const ids = l.channelIds.filter((id) => id !== channelId);
      const to = Math.min(Math.max(Math.round(index), 0), ids.length);
      ids.splice(to, 0, channelId);
      return { ...l, channelIds: ids };
    });
  }

  private async patchFavorites(fn: (l: FavoriteList) => FavoriteList): Promise<void> {
    this.favorites = this.favorites.map(fn);
    await this.saveFavorites();
    this.emit();
  }

  // ---- Zustand & Einstellungen ----------------------------------------------

  async updateState(patch: Partial<AppStateFile>): Promise<void> {
    const next = { ...this.state, ...patch };
    next.volume = Math.min(Math.max(next.volume, 0), 1);
    if (next.activeListId !== ALL_CHANNELS && !this.favorites.some((l) => l.id === next.activeListId)) {
      next.activeListId = ALL_CHANNELS;
    }
    this.state = next;
    await this.saveState();
    this.emit();
  }

  async updateSettings(patch: Partial<Settings>): Promise<void> {
    this.settings = { ...this.settings, ...patch };
    await this.settingsStore.save(this.settings);
    this.emit();
  }

  /** Entfernt Verweise auf nicht mehr vorhandene Sender aus Favoriten und Zustand. */
  private async pruneDanglingReferences(): Promise<void> {
    const ids = new Set(this.channels.map((c) => c.id));
    const pruned = this.favorites.map((l) => ({ ...l, channelIds: l.channelIds.filter((id) => ids.has(id)) }));
    if (pruned.some((l, i) => l.channelIds.length !== this.favorites[i]?.channelIds.length)) {
      this.favorites = pruned;
      await this.saveFavorites();
    }
    const { lastChannelId, previousChannelId } = this.state;
    if ((lastChannelId && !ids.has(lastChannelId)) || (previousChannelId && !ids.has(previousChannelId))) {
      this.state = {
        ...this.state,
        lastChannelId: lastChannelId && ids.has(lastChannelId) ? lastChannelId : null,
        previousChannelId: previousChannelId && ids.has(previousChannelId) ? previousChannelId : null,
      };
      await this.saveState();
    }
  }

  private saveChannels(): Promise<void> {
    return this.channelsStore.save({ version: 1, channels: this.channels });
  }
  private saveSources(): Promise<void> {
    return this.sourcesStore.save({ version: 1, sources: this.sources });
  }
  private saveFavorites(): Promise<void> {
    return this.favoritesStore.save({ version: 1, lists: this.favorites });
  }
  private saveState(): Promise<void> {
    return this.stateStore.save(this.state);
  }
}
