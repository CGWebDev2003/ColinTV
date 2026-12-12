// Praxistest des gepackten Builds. Startet die App wie ein Nutzer und prüft, dass data/ im Benutzerprofil entsteht.
//   xvfb-run -a node tests/e2e/packaged.mjs       nach npm run dist:dir: die ausgepackte App release/linux-unpacked
//   xvfb-run -a node tests/e2e/packaged.mjs deb   nach npm run dist:linux: das Programm aus dem .deb-Paket
// XDG_CONFIG_HOME zeigt auf einen leeren Ordner, damit der Test nichts im echten Profil anlegt.
import { execFileSync } from 'node:child_process';
import { mkdtemp, readdir, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { _electron as electron } from 'playwright-core';
import { root, waitFor } from './harness.mjs';

const mode = process.argv[2] === 'deb' ? 'deb' : 'unpacked';
const profile = await mkdtemp(path.join(tmpdir(), `colintv-${mode}-`));
const env = { ...process.env, XDG_CONFIG_HOME: profile };
delete env.COLINTV_DATA_DIR;
delete env.VITE_DEV_SERVER_URL;

let exe;
if (mode === 'deb') {
  const { version } = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'));
  const installDir = path.join(profile, 'root');
  execFileSync('dpkg-deb', ['-x', path.join(root, 'release', `ColinTV-${version}-amd64.deb`), installDir]);
  exe = path.join(installDir, 'opt', 'ColinTV', 'colintv');
} else {
  exe = path.join(root, 'release', 'linux-unpacked', 'colintv');
}

const app = await electron.launch({ executablePath: exe, env });
try {
  const win = await app.firstWindow();
  await win.waitForLoadState('domcontentloaded');
  const snapshot = await waitFor(() => win.evaluate(() => window.colintv.getSnapshot()), { timeout: 30_000, message: 'Keine Verbindung zum Main-Prozess' });
  const dataDir = path.join(profile, 'ColinTV', 'data');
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
