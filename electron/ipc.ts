import { BrowserWindow, dialog, ipcMain } from 'electron';
import path from 'node:path';
import { IPC } from '../shared/api';
import { allStreams } from '../shared/streams';
import { isPairAuth, isRemoteKey } from '../shared/remote-protocol';
import type { ImportResult, RemoteAuthResult, Snapshot } from '../shared/types';
import type { EpgService } from './epg/service';
import type { MiniPlayerWindow } from './mini/window';
import { KEY_CODES } from './remote/keys';
import type { RemoteService } from './remote/service';
import type { AppRepository } from './repo';
import type { StreamHeaderHooks } from './streams/headers';
import { bool, httpUrl, num, settingsPatch, statePatch, status, str, strOrNull } from './validate';

/** Größter Zeitraum, den der Renderer auf einmal abfragen darf (ein Guide-Tag plus Rand). */
const MAX_RANGE_MS = 26 * 3_600_000;

export interface IpcDeps {
  repo: AppRepository;
  epg: EpgService;
  streams: StreamHeaderHooks;
  mini: MiniPlayerWindow;
  remote: RemoteService;
  snapshot: () => Snapshot;
  window: () => BrowserWindow | null;
}

export function registerIpc({ repo, epg, streams, mini, remote, snapshot, window }: IpcDeps): void {
  ipcMain.handle(IPC.getSnapshot, () => snapshot());

  ipcMain.handle(IPC.sourcesAddUrl, async (_e, url: unknown, name: unknown): Promise<ImportResult> => {
    let location: string;
    try {
      location = httpUrl(url);
    } catch (err) {
      return { ok: false, added: 0, removed: 0, error: err instanceof Error ? err.message : 'Ungültige Adresse' };
    }
    return repo.addSource('url', str(name, 200), location);
  });
  ipcMain.handle(IPC.sourcesAddFile, async (): Promise<ImportResult | null> => {
    const win = window();
    const options = { properties: ['openFile' as const], filters: [{ name: 'M3U-Playlists', extensions: ['m3u', 'm3u8'] }] };
    const result = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options);
    const file = result.filePaths[0];
    if (result.canceled || !file) return null;
    return repo.addSource('file', path.basename(file), file);
  });
  ipcMain.handle(IPC.sourcesReload, (_e, id: unknown) => repo.reloadSource(str(id)));
  ipcMain.handle(IPC.sourcesRemove, (_e, id: unknown) => repo.removeSource(str(id)));

  ipcMain.handle(IPC.channelsMove, (_e, id: unknown, position: unknown) => repo.moveChannel(str(id), num(position)));
  ipcMain.handle(IPC.channelsSetHidden, (_e, id: unknown, hidden: unknown) => repo.setHidden(str(id), bool(hidden)));
  ipcMain.handle(IPC.channelsSetStatus, (_e, id: unknown, s: unknown) => repo.setStatus(str(id), status(s)));
  ipcMain.handle(IPC.channelsMarkPlaying, (_e, id: unknown, url: unknown) => repo.markPlaying(str(id), str(url)));
  ipcMain.handle(IPC.channelsSetEpgOverride, (_e, id: unknown, epgId: unknown) => repo.setEpgOverride(str(id), strOrNull(epgId)));

  ipcMain.handle(IPC.favoritesCreate, (_e, name: unknown) => repo.createFavoriteList(str(name, 200)));
  ipcMain.handle(IPC.favoritesRename, (_e, id: unknown, name: unknown) => repo.renameFavoriteList(str(id), str(name, 200)));
  ipcMain.handle(IPC.favoritesRemove, (_e, id: unknown) => repo.removeFavoriteList(str(id)));
  ipcMain.handle(IPC.favoritesToggle, (_e, listId: unknown, channelId: unknown) => repo.toggleFavorite(str(listId), str(channelId)));
  ipcMain.handle(IPC.favoritesMove, (_e, listId: unknown, channelId: unknown, index: unknown) =>
    repo.moveFavorite(str(listId), str(channelId), num(index)),
  );

  ipcMain.handle(IPC.playerPrepare, (_e, channelId: unknown, url: unknown) => {
    const channel = repo.getChannel(str(channelId));
    const wanted = str(url);
    // Nur Adressen, die zum Sender gehören, bekommen dessen Header.
    const variant = channel ? allStreams(channel).find((v) => v.url === wanted) : undefined;
    streams.setActive(variant?.headers ?? {});
  });

  ipcMain.handle(IPC.stateUpdate, (_e, patch: unknown) => repo.updateState(statePatch(patch)));
  ipcMain.handle(IPC.miniSet, (_e, on: unknown) => mini.set(bool(on)));
  ipcMain.handle(IPC.miniDragStart, () => mini.dragStart());
  ipcMain.handle(IPC.miniDragMove, (_e, dx: unknown, dy: unknown) => mini.dragMove(num(dx), num(dy)));
  ipcMain.handle(IPC.miniDragEnd, () => mini.dragEnd());
  ipcMain.handle(IPC.settingsUpdate, (_e, patch: unknown) => repo.updateSettings(settingsPatch(patch)));

  ipcMain.handle(IPC.epgNowNext, (_e, at: unknown) => epg.nowNext(num(at)));
  ipcMain.handle(IPC.epgRange, (_e, from: unknown, to: unknown) => {
    const start = num(from);
    return epg.range(start, Math.min(num(to), start + MAX_RANGE_MS));
  });
  ipcMain.handle(IPC.epgRefresh, () => epg.refresh());
  ipcMain.handle(IPC.epgChannels, () => epg.channels());
  ipcMain.handle(IPC.epgAssignments, () => epg.assignments());

  ipcMain.handle(IPC.remoteStartPairing, () => remote.startPairing());
  ipcMain.handle(IPC.remoteCancelPairing, () => remote.cancelPairing());
  ipcMain.handle(IPC.remoteRemoveDevice, (_e, id: unknown) => remote.removeDevice(str(id, 64)));
  ipcMain.handle(IPC.remoteAnswer, (_e, to: unknown, id: unknown, sdp: unknown) => remote.sendAnswer(str(to, 64), str(id, 64), str(sdp, 12_000)));
  ipcMain.handle(IPC.remoteReject, (_e, to: unknown, id: unknown, reason: unknown) =>
    remote.reject(str(to, 64), str(id, 64), reason === 'busy' ? 'busy' : 'invalid'),
  );
  ipcMain.handle(IPC.remoteAuthenticate, (_e, auth: unknown, device: unknown): Promise<RemoteAuthResult> => {
    if (!isPairAuth(auth)) throw new Error('Ungültige Eingabe');
    return remote.authenticate(auth, str(device, 200));
  });
  ipcMain.handle(IPC.remoteSetConnected, (_e, ids: unknown) => {
    if (!Array.isArray(ids) || ids.length > 50) throw new Error('Ungültige Eingabe');
    remote.setConnected(ids.map((id) => str(id, 64)));
  });
  ipcMain.handle(IPC.remoteKey, (_e, key: unknown) => {
    if (!isRemoteKey(key)) throw new Error('Ungültige Eingabe');
    const contents = window()?.webContents;
    if (!contents) return;
    // Echte Eingabe-Ereignisse: Der Renderer behandelt sie wie die Tastatur, und Vollbild ist erlaubt.
    contents.sendInputEvent({ type: 'keyDown', keyCode: KEY_CODES[key] });
    contents.sendInputEvent({ type: 'keyUp', keyCode: KEY_CODES[key] });
  });
}
