import { app, BrowserWindow, net, protocol, session } from 'electron';
import path from 'node:path';
import { LOGO_SCHEME, parseLogoRequest } from '../shared/logo';
import type { EpgStatus, Snapshot } from '../shared/types';
import { registerIpc } from './ipc';
import { LogoCache } from './logos/cache';
import { ensureWritableDataDir, resolveDataDir } from './paths';
import { createFetchText } from './playlist/fetch';
import { AppRepository } from './repo';
import { StreamHeaderHooks } from './streams/headers';
import { IPC } from '../shared/api';
import { createMainWindow } from './window';

protocol.registerSchemesAsPrivileged([{ scheme: LOGO_SCHEME, privileges: { standard: true, secure: true } }]);

// Manche Stream-Server lehnen den Electron-User-Agent ab: wie ein normaler Chrome auftreten.
app.userAgentFallback = app.userAgentFallback.replace(/ Electron\/\S+/, '').replace(/ colintv\/\S+/i, '');

if (!app.requestSingleInstanceLock()) app.quit();

let mainWindow: BrowserWindow | null = null;
const devServerUrl = process.env.VITE_DEV_SERVER_URL;

app.on('second-instance', () => {
  if (!mainWindow) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.focus();
});

async function start(): Promise<void> {
  const userData = app.getPath('userData');
  const dataDir = await ensureWritableDataDir(resolveDataDir(process.env, userData), path.join(userData, 'data'));

  const fetchText = createFetchText((input, init) => net.fetch(input, init));
  const repo = new AppRepository(dataDir, { fetchText, now: () => new Date() });
  await repo.init();

  const epgStatus: EpgStatus = { state: 'idle', updatedAt: null, error: null, matched: 0, total: 0 };
  const snapshot = (): Snapshot => ({ ...repo.snapshot(), epg: epgStatus, dataDir, version: app.getVersion() });

  const devOrigin = devServerUrl ? new URL(devServerUrl).origin : null;
  const streams = new StreamHeaderHooks((url) => devOrigin !== null && url.startsWith(devOrigin));
  streams.install(session.defaultSession);

  const logos = new LogoCache(path.join(dataDir, 'logos'), (input, init) => net.fetch(input, init));
  protocol.handle(LOGO_SCHEME, async (request) => {
    const remote = parseLogoRequest(request.url);
    const image = remote ? await logos.get(remote) : null;
    if (!image) return new Response(null, { status: 404 });
    return new Response(new Uint8Array(image.body), { headers: { 'content-type': image.mime, 'cache-control': 'max-age=604800' } });
  });

  registerIpc({ repo, streams, snapshot, window: () => mainWindow });

  let pushTimer: NodeJS.Timeout | null = null;
  repo.onChange(() => {
    if (pushTimer) return;
    pushTimer = setTimeout(() => {
      pushTimer = null;
      mainWindow?.webContents.send(IPC.snapshot, snapshot());
    }, 30);
  });

  mainWindow = createMainWindow();
  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  void repo.refreshStaleSources();
}

app.whenReady().then(start).catch((err: unknown) => {
  console.error('ColinTV konnte nicht starten', err);
  app.quit();
});

app.on('window-all-closed', () => app.quit());
