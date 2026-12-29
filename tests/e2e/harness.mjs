// Gemeinsame Werkzeuge für die E2E-Tests: HLS-Fixture, lokaler Testserver, App-Start.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { _electron as electron } from 'playwright-core';

const here = path.dirname(fileURLToPath(import.meta.url));
export const root = path.resolve(here, '../..');
const tmp = path.join(here, '.tmp');
const hlsDir = path.join(tmp, 'hls');

/** Erzeugt einmalig einen 30-s-HLS-Teststream (Testbild + Ton) und ein 10-s-MP4 für direkte Wiedergabe mit ffmpeg. */
export async function ensureHlsFixture() {
  await mkdir(hlsDir, { recursive: true });
  if (!existsSync(path.join(hlsDir, 'clip.mp4'))) {
    const mp4 = spawnSync('ffmpeg', [
      '-y', '-loglevel', 'error',
      '-f', 'lavfi', '-i', 'testsrc2=size=640x360:rate=25',
      '-f', 'lavfi', '-i', 'sine=frequency=330:sample_rate=48000',
      '-t', '10', '-c:v', 'libx264', '-profile:v', 'baseline', '-pix_fmt', 'yuv420p',
      '-c:a', 'aac', '-b:a', '96k', '-movflags', '+faststart',
      path.join(hlsDir, 'clip.mp4'),
    ], { stdio: 'inherit' });
    if (mp4.status !== 0) throw new Error('ffmpeg konnte das MP4-Testvideo nicht erzeugen');
  }
  if (existsSync(path.join(hlsDir, 'index.m3u8'))) return;
  const r = spawnSync('ffmpeg', [
    '-y', '-loglevel', 'error',
    '-f', 'lavfi', '-i', 'testsrc2=size=640x360:rate=25',
    '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=48000',
    '-t', '30', '-c:v', 'libx264', '-profile:v', 'baseline', '-pix_fmt', 'yuv420p', '-g', '50',
    '-c:a', 'aac', '-b:a', '96k',
    '-f', 'hls', '-hls_time', '2', '-hls_playlist_type', 'vod',
    path.join(hlsDir, 'index.m3u8'),
  ], { stdio: 'inherit' });
  if (r.status !== 0) throw new Error('ffmpeg konnte den HLS-Teststream nicht erzeugen');
}

const MIME = { '.m3u8': 'application/vnd.apple.mpegurl', '.ts': 'video/mp2t', '.mp4': 'video/mp4', '.m3u': 'audio/x-mpegurl', '.xml': 'application/xml' };

/** Startet den Testserver. Er sendet bewusst KEINE CORS-Header. */
export async function startServer(extraRoutes = {}, port = 0) {
  const requests = [];
  const server = createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    requests.push({ path: url.pathname, referer: req.headers.referer ?? null, ua: req.headers['user-agent'] ?? null });
    // Schlüssel mit * am Ende gelten für alle Pfade mit diesem Anfang (z. B. '/api/mailbox/*').
    const prefix = Object.keys(extraRoutes).find((k) => k.endsWith('*') && url.pathname.startsWith(k.slice(0, -1)));
    const extra = extraRoutes[url.pathname] ?? (prefix ? extraRoutes[prefix] : undefined);
    if (extra) return extra(req, res, base);
    let file = null;
    if (url.pathname.startsWith('/hls/')) file = path.join(hlsDir, path.basename(url.pathname));
    if (url.pathname.startsWith('/ref/')) {
      if (req.headers.referer !== 'https://ref.example/') {
        res.writeHead(403);
        return res.end('Referer fehlt');
      }
      file = path.join(hlsDir, path.basename(url.pathname));
    }
    if (!file || !existsSync(file)) {
      res.writeHead(404);
      return res.end('not found');
    }
    res.writeHead(200, { 'content-type': MIME[path.extname(file)] ?? 'application/octet-stream' });
    res.end(await readFile(file));
  });
  await new Promise((r) => server.listen(port, '127.0.0.1', r));
  const actualPort = server.address().port;
  const base = `http://localhost:${actualPort}`;
  return { server, base, port: actualPort, requests, close: () => new Promise((r) => { server.closeAllConnections(); server.close(r); }) };
}

export function playlist(base, port) {
  return [
    '#EXTM3U',
    `#EXTINF:-1 tvg-id="Testbild.de@SD" tvg-logo="${base}/missing-logo.png" group-title="Test",Testbild`,
    `${base}/hls/index.m3u8`,
    '#EXTINF:-1 tvg-id="RefTV.de" group-title="Test",Referer TV',
    '#EXTVLCOPT:http-referrer=https://ref.example/',
    `${base}/ref/index.m3u8`,
    '#EXTINF:-1 tvg-id="Kaputt.de" group-title="Test",Kaputt TV',
    `${base}/broken/index.m3u8`,
    '#EXTINF:-1 tvg-id="PayTV.de" group-title="Sport",Pay TV',
    `http://127.0.0.1:${port}/hls/index.m3u8`,
    '',
  ].join('\n');
}

const stamp = (ms) => new Date(ms).toISOString().replace(/[-:T]/g, '').slice(0, 14) + ' +0000';

/** XMLTV mit Zeiten relativ zu `now`: Testbild läuft seit 30 min, Referer TV seit 60 min. */
export function xmltv(now = Date.now()) {
  const min = 60_000;
  const prog = (ch, from, to, title, extra = '') =>
    `<programme start="${stamp(now + from * min)}" stop="${stamp(now + to * min)}" channel="${ch}"><title lang="de">${title}</title>${extra}</programme>`;
  const series = [];
  for (let i = 0; i < 48; i++) series.push(prog('Testbild.de', 90 + i * 60, 150 + i * 60, `Programm ${i + 1}`));
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<tv>',
    '<channel id="Testbild.de"><display-name>Testbild</display-name></channel>',
    '<channel id="RefTV.de"><display-name>Referer TV</display-name></channel>',
    '<channel id="Mapping.de"><display-name>Zuordnungskanal</display-name></channel>',
    prog('Testbild.de', -30, 30, 'Testsendung Eins', '<sub-title>Pilot</sub-title><desc>Eine Sendung &amp; ein Test.</desc><category>Test</category><episode-num system="onscreen">S01 E01</episode-num>'),
    prog('Testbild.de', 30, 90, 'Testsendung Zwei'),
    ...series,
    prog('RefTV.de', -60, 60, 'Referer Magazin'),
    prog('RefTV.de', 60, 120, 'Referer Nachrichten'),
    prog('Mapping.de', -10, 50, 'Zugeordnete Show'),
    '</tv>',
  ].join('\n');
}

/** Legt einen frischen Datenordner an, dessen einzige Quelle die Test-Playlist ist. */
export async function makeDataDir(base, settings = {}) {
  const dir = await mkdtemp(path.join(tmpdir(), 'colintv-e2e-'));
  await writeFile(
    path.join(dir, 'sources.json'),
    JSON.stringify({ version: 1, sources: [{ id: 'fixture', name: 'Testliste', kind: 'url', location: `${base}/playlist.m3u`, lastLoadedAt: null, lastError: null }] }),
  );
  await writeFile(path.join(dir, 'settings.json'), JSON.stringify({ epgUrl: `${base}/epg.xml`, osdSeconds: 4, ...settings }));
  return dir;
}

const arch = process.arch === 'x64' ? '' : `-${process.arch}`;

/** Die ausgepackte App aus npm run dist:dir. */
export const executablePath = path.join(root, 'release', {
  darwin: `mac${arch}/ColinTV.app/Contents/MacOS/ColinTV`,
  linux: `linux${arch}-unpacked/colintv`,
  win32: `win${arch}-unpacked/ColinTV.exe`,
}[process.platform] ?? '');

export async function launch(dataDir) {
  const app = await electron.launch({
    executablePath,
    cwd: root,
    env: { ...process.env, COLINTV_DATA_DIR: dataDir },
  });
  const win = await app.firstWindow();
  const errors = [];
  win.on('pageerror', (e) => errors.push(String(e)));
  win.on('console', (m) => {
    if (m.type() === 'error' && !m.text().includes('Failed to load resource')) errors.push(m.text());
  });
  await win.waitForLoadState('domcontentloaded');
  return { app, win, errors };
}

export async function setWindowSize(app, width, height) {
  await app.evaluate(({ BrowserWindow }, [w, h]) => {
    const win = BrowserWindow.getAllWindows()[0];
    win?.setMinimumSize(320, 480);
    win?.setContentSize(w, h);
  }, [width, height]);
}

export async function videoTime(win) {
  return win.evaluate(() => document.querySelector('video')?.currentTime ?? 0);
}

export async function waitFor(fn, { timeout = 20_000, interval = 250, message = 'Bedingung nicht erfüllt' } = {}) {
  const end = Date.now() + timeout;
  let last;
  while (Date.now() < end) {
    try {
      last = await fn();
      if (last) return last;
    } catch (e) {
      last = e;
    }
    await new Promise((r) => setTimeout(r, interval));
  }
  throw new Error(`${message} (zuletzt: ${String(last)})`);
}

export async function readJson(dir, name) {
  return JSON.parse(await readFile(path.join(dir, name), 'utf8'));
}

export { tmp };
