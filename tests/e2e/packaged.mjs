// Praxistest des gepackten Builds. Startet die App wie ein Nutzer und prüft, dass data/ neben der Programmdatei entsteht.
//   xvfb-run -a node tests/e2e/packaged.mjs            nach npm run dist:dir: release/linux-unpacked wie die portable .exe
//                                                      (mit PORTABLE_EXECUTABLE_DIR statt COLINTV_DATA_DIR)
//   xvfb-run -a node tests/e2e/packaged.mjs appimage   nach npm run dist:linux: das AppImage aus einem eigenen Ordner
import { copyFile, mkdtemp, readdir, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { _electron as electron } from 'playwright-core';
import { root, waitFor } from './harness.mjs';

const mode = process.argv[2] === 'appimage' ? 'appimage' : 'portable';
const appDir = await mkdtemp(path.join(tmpdir(), `colintv-${mode}-`));
const env = { ...process.env };
delete env.COLINTV_DATA_DIR;
delete env.VITE_DEV_SERVER_URL;

let exe;
if (mode === 'appimage') {
  const { version } = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'));
  exe = path.join(appDir, `ColinTV-${version}-x86_64.AppImage`);
  await copyFile(path.join(root, 'release', path.basename(exe)), exe);
  // Ohne FUSE (Container, CI) entpackt die AppImage-Laufzeit sich selbst in ein temporäres Verzeichnis.
  env.APPIMAGE_EXTRACT_AND_RUN = '1';
} else {
  exe = path.join(root, 'release', 'linux-unpacked', 'colintv');
  env.PORTABLE_EXECUTABLE_DIR = appDir;
}

const app = await electron.launch({ executablePath: exe, env });
try {
  const win = await app.firstWindow();
  await win.waitForLoadState('domcontentloaded');
  const snapshot = await waitFor(() => win.evaluate(() => window.colintv.getSnapshot()), { timeout: 30_000, message: 'Keine Verbindung zum Main-Prozess' });
  const dataDir = path.join(appDir, 'data');
  if (snapshot.dataDir !== dataDir) throw new Error(`Datenordner ist ${snapshot.dataDir}, erwartet ${dataDir}`);
  await waitFor(async () => (await readdir(dataDir)).includes('sources.json'), { message: 'sources.json wird nicht geschrieben' });
  const security = await win.evaluate(() => ({ require: typeof window.require, process: typeof window.process }));
  if (security.require !== 'undefined' || security.process !== 'undefined') throw new Error(`Node im Renderer sichtbar: ${JSON.stringify(security)}`);
  console.log('Variante:', mode, '| Programm:', path.basename(exe));
  console.log('Titel:', await win.title(), '| Version:', snapshot.version, '| Datenordner:', snapshot.dataDir);
  console.log('Dateien:', (await readdir(dataDir)).sort().join(', '));
  console.log('Renderer ohne Node-Zugriff:', JSON.stringify(security));
} finally {
  await app.close();
}
