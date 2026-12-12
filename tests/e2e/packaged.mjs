// Praxistest des gepackten Builds (npm run dist:dir): startet release/linux-unpacked wie die portable
// .exe – mit PORTABLE_EXECUTABLE_DIR statt COLINTV_DATA_DIR – und prüft, dass data/ daneben entsteht.
// Aufruf: xvfb-run -a node tests/e2e/packaged.mjs
import { mkdtemp, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { _electron as electron } from 'playwright-core';
import { root, waitFor } from './harness.mjs';

const exe = path.join(root, 'release', 'linux-unpacked', 'colintv');
const portableDir = await mkdtemp(path.join(tmpdir(), 'colintv-portable-'));
const env = { ...process.env, PORTABLE_EXECUTABLE_DIR: portableDir };
delete env.COLINTV_DATA_DIR;
delete env.VITE_DEV_SERVER_URL;

const app = await electron.launch({ executablePath: exe, env });
try {
  const win = await app.firstWindow();
  await win.waitForLoadState('domcontentloaded');
  const snapshot = await waitFor(() => win.evaluate(() => window.colintv.getSnapshot()), { timeout: 30_000, message: 'Keine Verbindung zum Main-Prozess' });
  const dataDir = path.join(portableDir, 'data');
  if (snapshot.dataDir !== dataDir) throw new Error(`Datenordner ist ${snapshot.dataDir}, erwartet ${dataDir}`);
  await waitFor(async () => (await readdir(dataDir)).includes('sources.json'), { message: 'sources.json wird nicht geschrieben' });
  const security = await win.evaluate(() => ({ require: typeof window.require, process: typeof window.process }));
  if (security.require !== 'undefined' || security.process !== 'undefined') throw new Error(`Node im Renderer sichtbar: ${JSON.stringify(security)}`);
  console.log('Titel:', await win.title(), '| Version:', snapshot.version, '| Datenordner:', snapshot.dataDir);
  console.log('Dateien:', (await readdir(dataDir)).sort().join(', '));
  console.log('Renderer ohne Node-Zugriff:', JSON.stringify(security));
} finally {
  await app.close();
}
