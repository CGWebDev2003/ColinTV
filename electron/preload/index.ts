import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron';
import { IPC, type ColinApi } from '../../shared/api';
import type { RemoteOffer, Snapshot } from '../../shared/types';

const invoke = <T>(channel: string, ...args: unknown[]): Promise<T> => ipcRenderer.invoke(channel, ...args);

const api: ColinApi = {
  getSnapshot: () => invoke(IPC.getSnapshot),
  onSnapshot: (cb) => {
    const listener = (_event: IpcRendererEvent, snapshot: Snapshot): void => cb(snapshot);
    ipcRenderer.on(IPC.snapshot, listener);
    return () => ipcRenderer.removeListener(IPC.snapshot, listener);
  },
  sources: {
    addUrl: (url, name) => invoke(IPC.sourcesAddUrl, url, name),
    addFile: () => invoke(IPC.sourcesAddFile),
    reload: (id) => invoke(IPC.sourcesReload, id),
    remove: (id) => invoke(IPC.sourcesRemove, id),
  },
  channels: {
    move: (id, position) => invoke(IPC.channelsMove, id, position),
    setHidden: (id, hidden) => invoke(IPC.channelsSetHidden, id, hidden),
    setStatus: (id, status) => invoke(IPC.channelsSetStatus, id, status),
    markPlaying: (id, url) => invoke(IPC.channelsMarkPlaying, id, url),
    setEpgOverride: (id, epgId) => invoke(IPC.channelsSetEpgOverride, id, epgId),
  },
  favorites: {
    create: (name) => invoke(IPC.favoritesCreate, name),
    rename: (id, name) => invoke(IPC.favoritesRename, id, name),
    remove: (id) => invoke(IPC.favoritesRemove, id),
    toggle: (listId, channelId) => invoke(IPC.favoritesToggle, listId, channelId),
    move: (listId, channelId, index) => invoke(IPC.favoritesMove, listId, channelId, index),
  },
  player: {
    prepare: (channelId, url) => invoke(IPC.playerPrepare, channelId, url),
  },
  state: {
    update: (patch) => invoke(IPC.stateUpdate, patch),
  },
  mini: {
    set: (on) => invoke(IPC.miniSet, on),
    dragStart: () => invoke(IPC.miniDragStart),
    dragMove: (dx, dy) => invoke(IPC.miniDragMove, dx, dy),
    dragEnd: () => invoke(IPC.miniDragEnd),
  },
  settings: {
    update: (patch) => invoke(IPC.settingsUpdate, patch),
  },
  epg: {
    nowNext: (at) => invoke(IPC.epgNowNext, at),
    range: (from, to) => invoke(IPC.epgRange, from, to),
    refresh: () => invoke(IPC.epgRefresh),
    channels: () => invoke(IPC.epgChannels),
    assignments: () => invoke(IPC.epgAssignments),
  },
  remote: {
    startPairing: () => invoke(IPC.remoteStartPairing),
    cancelPairing: () => invoke(IPC.remoteCancelPairing),
    removeDevice: (id) => invoke(IPC.remoteRemoveDevice, id),
    onOffer: (cb) => {
      const listener = (_event: IpcRendererEvent, offer: RemoteOffer): void => cb(offer);
      ipcRenderer.on(IPC.remoteOffer, listener);
      return () => ipcRenderer.removeListener(IPC.remoteOffer, listener);
    },
    onRevoke: (cb) => {
      const listener = (_event: IpcRendererEvent, deviceId: string): void => cb(deviceId);
      ipcRenderer.on(IPC.remoteRevoke, listener);
      return () => ipcRenderer.removeListener(IPC.remoteRevoke, listener);
    },
    answer: (to, id, sdp) => invoke(IPC.remoteAnswer, to, id, sdp),
    reject: (to, id, reason) => invoke(IPC.remoteReject, to, id, reason),
    authenticate: (auth, device) => invoke(IPC.remoteAuthenticate, auth, device),
    setConnected: (ids) => invoke(IPC.remoteSetConnected, ids),
    key: (key) => invoke(IPC.remoteKey, key),
  },
};

contextBridge.exposeInMainWorld('colintv', api);
