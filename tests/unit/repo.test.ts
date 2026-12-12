import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { AppRepository, DEFAULT_SOURCE_ID } from '../../electron/repo';
import { DEFAULT_PLAYLIST_URL } from '../../shared/defaults';

const PLAYLIST = [
  '#EXTM3U',
  '#EXTINF:-1 tvg-id="DasErste.de",Das Erste',
  'https://erste.example/live.m3u8',
  '#EXTINF:-1 tvg-id="ZDF.de",ZDF',
  'https://zdf.example/live.m3u8',
  '#EXTINF:-1 tvg-id="DAZN1.de",DAZN 1',
  'http://45.142.104.86/stream/25/index.m3u8',
].join('\n');

let dir: string;
let responses: Map<string, string | Error>;
const fetchText = async (url: string): Promise<string> => {
  const r = responses.get(url);
  if (r === undefined) throw new Error('Download fehlgeschlagen (HTTP 404)');
  if (r instanceof Error) throw r;
  return r;
};
const make = async (): Promise<AppRepository> => {
  const repo = new AppRepository(dir, { fetchText, now: () => new Date('2026-12-12T12:00:00Z') });
  await repo.init();
  return repo;
};

beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), 'colintv-repo-'));
  responses = new Map([[DEFAULT_PLAYLIST_URL, PLAYLIST]]);
});
afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe('AppRepository', () => {
  it('starts with the iptv-org Germany source and no channels', async () => {
    const repo = await make();
    const snap = repo.snapshot();
    expect(snap.sources).toEqual([
      { id: DEFAULT_SOURCE_ID, name: 'iptv-org Deutschland', kind: 'url', location: DEFAULT_PLAYLIST_URL, lastLoadedAt: null, lastError: null },
    ]);
    expect(snap.channels).toEqual([]);
    expect(snap.state.activeListId).toBe('all');
  });

  it('loads stale sources and hides bare-IP entries', async () => {
    const repo = await make();
    await repo.refreshStaleSources();
    const snap = repo.snapshot();
    expect(snap.channels.map((c) => [c.number, c.name, c.hidden])).toEqual([
      [1, 'Das Erste', false],
      [2, 'ZDF', false],
      [3, 'DAZN 1', true],
    ]);
    expect(snap.sources[0]?.lastLoadedAt).toBe('2026-12-12T12:00:00.000Z');
  });

  it('keeps channels and records the error when a reload fails', async () => {
    const repo = await make();
    await repo.reloadSource(DEFAULT_SOURCE_ID);
    responses.set(DEFAULT_PLAYLIST_URL, '<html>Fehler</html>');
    const result = await repo.reloadSource(DEFAULT_SOURCE_ID);
    expect(result).toEqual({ ok: false, added: 0, removed: 0, error: 'Keine gültige M3U-Playlist' });
    expect(repo.snapshot().channels).toHaveLength(3);
    expect(repo.snapshot().sources[0]?.lastError).toBe('Keine gültige M3U-Playlist');
  });

  it('persists changes across instances', async () => {
    const repo = await make();
    await repo.reloadSource(DEFAULT_SOURCE_ID);
    const zdf = repo.snapshot().channels.find((c) => c.name === 'ZDF');
    if (!zdf) throw new Error('ZDF fehlt');
    await repo.moveChannel(zdf.id, 1);
    await repo.setHidden(zdf.id, true);
    await repo.updateState({ lastChannelId: zdf.id, volume: 0.4 });
    const again = await make();
    const snap = again.snapshot();
    expect(snap.channels[0]).toMatchObject({ name: 'ZDF', number: 1, hidden: true, hiddenReason: 'user' });
    expect(snap.state).toMatchObject({ lastChannelId: zdf.id, volume: 0.4 });
    JSON.parse(await readFile(path.join(dir, 'channels.json'), 'utf8'));
  });

  it('remembers a collapsed channel list', async () => {
    const repo = await make();
    expect(repo.snapshot().state.sidebarCollapsed).toBe(false);
    await repo.updateState({ sidebarCollapsed: true });
    const again = await make();
    expect(again.snapshot().state.sidebarCollapsed).toBe(true);
  });

  it('remembers the miniplayer position and size', async () => {
    const repo = await make();
    expect(repo.snapshot().state.miniBounds).toBeUndefined();
    await repo.updateState({ miniBounds: { x: 1200, y: 700, width: 416, height: 264 } });
    const again = await make();
    expect(again.snapshot().state.miniBounds).toEqual({ x: 1200, y: 700, width: 416, height: 264 });
  });

  it('keeps an older state.json without sidebarCollapsed instead of resetting it', async () => {
    await writeFile(
      path.join(dir, 'state.json'),
      JSON.stringify({ volume: 0.3, muted: true, lastChannelId: 'abc', previousChannelId: null, activeListId: 'all' }),
    );
    const repo = await make();
    expect(repo.snapshot().state).toMatchObject({ volume: 0.3, muted: true, lastChannelId: 'abc' });
    expect(repo.snapshot().state.sidebarCollapsed).toBeUndefined();
    expect((await readdir(dir)).some((f) => f.includes('corrupt'))).toBe(false);
  });

  describe('fallback addresses', () => {
    const WITH_FALLBACK = [
      '#EXTM3U',
      '#EXTINF:-1 tvg-id="ZDF.de",ZDF',
      '#COLINTV-FALLBACK:https://alt.example/zdf.m3u8 http-referrer="https://alt.example/"',
      'https://zdf.example/live.m3u8',
    ].join('\n');

    it('markPlaying marks the channel ok and remembers a playing fallback across restarts', async () => {
      responses.set(DEFAULT_PLAYLIST_URL, WITH_FALLBACK);
      const repo = await make();
      await repo.reloadSource(DEFAULT_SOURCE_ID);
      const zdf = repo.snapshot().channels[0];
      if (!zdf) throw new Error('ZDF fehlt');
      expect(zdf.fallbacks).toEqual([{ url: 'https://alt.example/zdf.m3u8', headers: { referrer: 'https://alt.example/' } }]);

      await repo.markPlaying(zdf.id, 'https://alt.example/zdf.m3u8');
      expect((await make()).getChannel(zdf.id)).toMatchObject({ status: 'ok', preferredUrl: 'https://alt.example/zdf.m3u8' });

      await repo.markPlaying(zdf.id, 'https://fremd.example/x.m3u8');
      expect(repo.getChannel(zdf.id)?.preferredUrl).toBe('https://alt.example/zdf.m3u8');
      await repo.markPlaying(zdf.id, 'https://zdf.example/live.m3u8');
      expect(repo.getChannel(zdf.id)?.preferredUrl).toBeNull();
    });

    it('loads a channels.json from before fallbacks existed without resetting it', async () => {
      const old = { id: 'abc', sourceId: DEFAULT_SOURCE_ID, name: 'ZDF', tvgId: 'ZDF.de', tvgName: '', logo: '', group: '', url: 'https://zdf.example/live.m3u8', headers: {}, number: 1, hidden: false, hiddenReason: null, status: 'ok', epgOverride: 'ZDF.de' };
      await writeFile(path.join(dir, 'channels.json'), JSON.stringify({ version: 1, channels: [old] }));
      const repo = await make();
      expect(repo.getChannel('abc')).toEqual({ ...old, fallbacks: [], preferredUrl: null });
      expect((await readdir(dir)).some((f) => f.includes('.corrupt'))).toBe(false);
    });
  });

  it('unhiding clears the hidden reason', async () => {
    const repo = await make();
    await repo.reloadSource(DEFAULT_SOURCE_ID);
    const dazn = repo.snapshot().channels.find((c) => c.name === 'DAZN 1');
    if (!dazn) throw new Error('DAZN fehlt');
    await repo.setHidden(dazn.id, false);
    expect(repo.snapshot().channels.find((c) => c.id === dazn.id)).toMatchObject({ hidden: false, hiddenReason: null });
  });

  it('adds a URL source and imports it', async () => {
    responses.set('https://local.example/list.m3u', '#EXTM3U\n#EXTINF:-1,Lokal TV\nhttps://lokal.example/x.m3u8\n');
    const repo = await make();
    await repo.reloadSource(DEFAULT_SOURCE_ID);
    const result = await repo.addSource('url', 'Lokal', 'https://local.example/list.m3u');
    expect(result).toEqual({ ok: true, added: 1, removed: 0, error: null });
    expect(repo.snapshot().channels.at(-1)).toMatchObject({ name: 'Lokal TV', number: 4 });
  });

  it('does not keep a new source whose first import fails', async () => {
    const repo = await make();
    const result = await repo.addSource('url', 'Kaputt', 'https://broken.example/list.m3u');
    expect(result.ok).toBe(false);
    expect(result.error).toBe('Download fehlgeschlagen (HTTP 404)');
    expect(repo.snapshot().sources.map((s) => s.name)).toEqual(['iptv-org Deutschland']);
  });

  it('removing a source removes its channels and renumbers the rest', async () => {
    responses.set('https://local.example/list.m3u', '#EXTM3U\n#EXTINF:-1,Lokal TV\nhttps://lokal.example/x.m3u8\n');
    const repo = await make();
    await repo.addSource('url', 'Lokal', 'https://local.example/list.m3u');
    await repo.reloadSource(DEFAULT_SOURCE_ID);
    await repo.removeSource(DEFAULT_SOURCE_ID);
    expect(repo.snapshot().channels.map((c) => [c.number, c.name])).toEqual([[1, 'Lokal TV']]);
  });

  it('favorites, last channel and EPG mapping survive an upstream rename', async () => {
    const repo = await make();
    await repo.refreshStaleSources();
    const zdf = repo.snapshot().channels.find((c) => c.name === 'ZDF');
    if (!zdf) throw new Error('ZDF fehlt');
    const list = await repo.createFavoriteList('Abends');
    await repo.toggleFavorite(list.id, zdf.id);
    await repo.updateState({ lastChannelId: zdf.id });
    await repo.setEpgOverride(zdf.id, 'ZDFinfo.de');
    await repo.moveChannel(zdf.id, 1);
    responses.set(DEFAULT_PLAYLIST_URL, PLAYLIST.replace(',ZDF\n', ',ZDF (1080p) [Geo-blocked]\n'));
    await repo.reloadSource(DEFAULT_SOURCE_ID);
    const snap = repo.snapshot();
    expect(snap.channels.find((c) => c.id === zdf.id)).toMatchObject({ name: 'ZDF (1080p) [Geo-blocked]', number: 1, epgOverride: 'ZDFinfo.de' });
    expect(snap.favorites[0]?.channelIds).toEqual([zdf.id]);
    expect(snap.state.lastChannelId).toBe(zdf.id);
  });

  it('removing a source while it is still loading leaves no channels behind', async () => {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const repo = new AppRepository(dir, {
      fetchText: async (url) => {
        await gate;
        return fetchText(url);
      },
      now: () => new Date('2026-12-12T12:00:00Z'),
    });
    await repo.init();
    const job = repo.reloadSource(DEFAULT_SOURCE_ID);
    await repo.removeSource(DEFAULT_SOURCE_ID);
    release();
    const result = await job;
    expect(result.ok).toBe(false);
    expect(repo.snapshot().sources).toEqual([]);
    expect(repo.snapshot().channels).toEqual([]);
  });

  it('notifies listeners after changes', async () => {
    const repo = await make();
    let calls = 0;
    repo.onChange(() => calls++);
    await repo.reloadSource(DEFAULT_SOURCE_ID);
    expect(calls).toBeGreaterThan(0);
  });

  describe('favorites', () => {
    it('toggle twice restores the list', async () => {
      const repo = await make();
      await repo.reloadSource(DEFAULT_SOURCE_ID);
      const list = await repo.createFavoriteList('Favoriten');
      const [a] = repo.snapshot().channels;
      if (!a) throw new Error('kein Sender');
      await repo.toggleFavorite(list.id, a.id);
      expect(repo.snapshot().favorites[0]?.channelIds).toEqual([a.id]);
      await repo.toggleFavorite(list.id, a.id);
      expect(repo.snapshot().favorites[0]?.channelIds).toEqual([]);
    });

    it('moves a channel within a favorite list', async () => {
      const repo = await make();
      await repo.reloadSource(DEFAULT_SOURCE_ID);
      const list = await repo.createFavoriteList('Abends');
      const ids = repo.snapshot().channels.map((c) => c.id);
      for (const id of ids) await repo.toggleFavorite(list.id, id);
      await repo.moveFavorite(list.id, ids[2] ?? '', 0);
      expect(repo.snapshot().favorites[0]?.channelIds).toEqual([ids[2], ids[0], ids[1]]);
    });

    it('removing a source removes its channels from all favorite lists', async () => {
      responses.set('https://local.example/list.m3u', '#EXTM3U\n#EXTINF:-1,Lokal TV\nhttps://lokal.example/x.m3u8\n');
      const repo = await make();
      await repo.reloadSource(DEFAULT_SOURCE_ID);
      await repo.addSource('url', 'Lokal', 'https://local.example/list.m3u');
      const list = await repo.createFavoriteList('Favoriten');
      for (const c of repo.snapshot().channels) await repo.toggleFavorite(list.id, c.id);
      await repo.removeSource(DEFAULT_SOURCE_ID);
      const lokal = repo.snapshot().channels[0];
      expect(repo.snapshot().favorites[0]?.channelIds).toEqual([lokal?.id]);
    });

    it('deleting the active list falls back to all channels', async () => {
      const repo = await make();
      const list = await repo.createFavoriteList('Sport');
      await repo.updateState({ activeListId: list.id });
      await repo.removeFavoriteList(list.id);
      expect(repo.snapshot().state.activeListId).toBe('all');
      expect(repo.snapshot().favorites).toEqual([]);
    });

    it('renames a list and trims the name', async () => {
      const repo = await make();
      const list = await repo.createFavoriteList('  Sport ');
      await repo.renameFavoriteList(list.id, ' Fußball ');
      expect(repo.snapshot().favorites[0]?.name).toBe('Fußball');
    });
  });
});
