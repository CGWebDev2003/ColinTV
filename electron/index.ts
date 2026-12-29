import { app, BrowserWindow, net, protocol, session } from 'electron';
import os from 'node:os';
import path from 'node:path';
import { LOGO_SCHEME, parseLogoRequest } from '../shared/logo';
import type { Snapshot } from '../shared/types';
import { EpgService } from './epg/service';
import { registerIpc } from './ipc';
import { LogoCache } from './logos/cache';
import { installMacMenu } from './menu';
import { MiniPlayerWindow } from './mini/window';
import { ensureWritableDataDir, resolveDataDir } from './paths';
import { createFetchStream, createFetchText } from './playlist/fetch';
import { RemoteService } from './remote/service';
import { AppRepository } from './repo';
import { StreamHeaderHooks } from './streams/headers';
import { IPC } from '../shared/api';
import { createMainWindow, RENDERER_ORIGIN } from './window';

protocol.registerSchemesAsPrivileged([{ scheme: LOGO_SCHEME, privileges: { standard: true, secure: true } }]);

// `vitron dev` startet Electron ohne package.json: Name und Datenordner wie in der gepackten App setzen.
if (!app.isPackaged) {
  app.setName('ColinTV');
  app.setPath('userData', path.join(app.getPath('appData'), app.name));
}

// Fernbedienung (WebRTC): echte LAN-Adressen statt mDNS-Namen anbieten, damit Handys im selben WLAN
// ColinTV auch dann direkt erreichen, wenn das Netz keine mDNS-Auflösung erlaubt.
app.commandLine.appendSwitch('disable-features', 'WebRtcHideLocalIpsWithMdns');

// Manche Stream-Server lehnen den Electron-User-Agent ab: wie ein normaler Chrome auftreten.
app.userAgentFallback = app.userAgentFallback.replace(/ Electron\/\S+/, '').replace(/ colintv\/\S+/i, '');

// app.quit() beendet erst asynchron: Die zweite Instanz darf start() gar nicht erst erreichen,
// sonst legt sie Dateien im Datenordner an (Schreibprobe, Standarddateien).
const isFirstInstance = app.requestSingleInstanceLock();
if (!isFirstInstance) app.quit();

let mainWindow: BrowserWindow | null = null;

app.on('second-instance', () => {
  if (!mainWindow) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.focus();
});

async function start(): Promise<void> {
  const userData = app.getPath('userData');
  const dataDir = await ensureWritableDataDir(resolveDataDir(process.env, userData), path.join(userData, 'data'));

  const fetchFn = (input: string, init?: RequestInit): Promise<Response> => net.fetch(input, init);
  const repo = new AppRepository(dataDir, { fetchText: createFetchText(fetchFn), now: () => new Date() });
  await repo.init();

  const epg = new EpgService({
    dataDir,
    now: () => Date.now(),
    getChannels: () => repo.snapshot().channels,
    getUrl: () => repo.snapshot().settings.epgUrl,
    fetchStream: createFetchStream(fetchFn),
  });
  await epg.init();

  const remote = new RemoteService({
    dataDir,
    fetch: fetchFn,
    now: () => Date.now(),
    serverUrl: () => repo.snapshot().settings.remoteUrl,
    tvName: () => os.hostname() || 'ColinTV',
  });
  await remote.init();

  const snapshot = (): Snapshot => ({ ...repo.snapshot(), epg: epg.status(), remote: remote.status(), dataDir, version: app.getVersion() });

  const streams = new StreamHeaderHooks((url) => url.startsWith(`${RENDERER_ORIGIN}/`));
  streams.install(session.defaultSession);

  const logos = new LogoCache(path.join(dataDir, 'logos'), fetchFn);
  protocol.handle(LOGO_SCHEME, async (request) => {
    const remote = parseLogoRequest(request.url);
    const image = remote ? await logos.get(remote) : null;
    if (!image) return new Response(null, { status: 404 });
    return new Response(new Uint8Array(image.body), { headers: { 'content-type': image.mime, 'cache-control': 'max-age=604800' } });
  });

  const mini = new MiniPlayerWindow({
    window: () => mainWindow,
    savedBounds: () => repo.snapshot().state.miniBounds,
    saveBounds: (miniBounds) => void repo.updateState({ miniBounds }).catch(() => undefined),
  });

  registerIpc({ repo, epg, streams, mini, remote, snapshot, window: () => mainWindow });

  let pushTimer: NodeJS.Timeout | null = null;
  const pushSnapshot = (): void => {
    if (pushTimer) return;
    pushTimer = setTimeout(() => {
      pushTimer = null;
      mainWindow?.webContents.send(IPC.snapshot, snapshot());
    }, 30);
  };
  repo.onChange(() => {
    pushSnapshot();
    void epg.sync();
    remote.wake();
  });
  epg.onChange(pushSnapshot);
  remote.onChange(pushSnapshot);
  remote.onOffer((offer) => mainWindow?.webContents.send(IPC.remoteOffer, offer));
  remote.onRevoke((deviceId) => mainWindow?.webContents.send(IPC.remoteRevoke, deviceId));

  installMacMenu(app.name);
  mainWindow = createMainWindow();
  mainWindow.on('closed', () => {
    mainWindow = null;
    remote.stop();
  });
  // Angebote erst abholen, wenn der Renderer sie annehmen kann.
  mainWindow.webContents.once('did-finish-load', () => remote.start());

  // EPG erst starten, wenn die Sender stehen: sonst würde ohne Senderliste geladen.
  void repo
    .refreshStaleSources()
    .catch(() => undefined)
    .then(() => epg.start());
}

if (isFirstInstance) {
  app.whenReady().then(start).catch((err: unknown) => {
    console.error('ColinTV konnte nicht starten', err);
    app.quit();
  });
}

app.on('window-all-closed', () => app.quit());
