// Erzeugt die Screenshots für die README in docs/screenshots/ (WebP, doppelte Pixeldichte).
// Senderliste, Logos und Programmdaten sind echt (iptv-org Deutschland, iptv-epg.org). Alle Streams zeigen aber
// das lokale Testbild, damit keine urheberrechtlich geschützten Sendungen in den Bildern landen.
// Aufruf: xvfb-run -a node tests/e2e/readme-screens.mjs   (braucht Netz, ffmpeg und ImageMagick)
import { spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { _electron as electron } from 'playwright-core';
import { ensureHlsFixture, executablePath, root, setWindowSize, startServer, tmp, videoTime, waitFor } from './harness.mjs';

const PLAYLIST_URL = 'https://iptv-org.github.io/iptv/countries/de.m3u';
const EPG_URL = 'https://iptv-epg.org/files/epg-de.xml.gz';
const out = path.join(root, 'docs', 'screenshots');
/** Diese Sender stehen vorn – wie man es von einem Fernseher kennt. */
const FIRST = ['DasErste.de', 'ZDF.de', '3sat.de', 'arte.de', 'phoenix.de', 'KiKA.de', 'ZDFneo.de', 'ZDFinfo.de', 'tagesschau24.de', 'ONE.de', 'ARDalpha.de', 'BRFernsehen.de', 'hrfernsehen.de', 'MDRFernsehen.de', 'NDRFernsehen.de', 'rbbFernsehen.de', 'SRFernsehen.de', 'WDRFernsehen.de', 'WELT.de', 'DWDeutsch.de'];

/** Liest die Playlist, ersetzt jede Stream-Adresse durch das lokale Testbild und stellt bekannte Sender nach vorn. */
function demoPlaylist(text, streamUrl) {
  const entries = [];
  let info = null;
  for (const line of text.split(/\r?\n/)) {
    if (line.startsWith('#EXTINF')) info = line;
    else if (info && line.trim() && !line.startsWith('#')) {
      entries.push({ info, id: /tvg-id="([^"@]*)/.exec(info)?.[1] ?? '' });
      info = null;
    }
  }
  const rank = (id) => {
    const i = FIRST.findIndex((f) => f.toLowerCase() === id.toLowerCase());
    return i < 0 ? FIRST.length : i;
  };
  const seen = new Set();
  const first = [];
  const rest = [];
  for (const e of entries) {
    const r = rank(e.id);
    if (r < FIRST.length) {
      if (seen.has(r)) continue;
      seen.add(r);
      first[r] = e;
    } else rest.push(e);
  }
  const ordered = [...first.filter(Boolean), ...rest];
  return ['#EXTM3U', ...ordered.flatMap((e) => [e.info, streamUrl]), ''].join('\n');
}

async function shoot(win, name) {
  const png = path.join(out, `${name}.png`);
  await win.screenshot({ path: png });
  const r = spawnSync('convert', [png, '-quality', '82', path.join(out, `${name}.webp`)], { stdio: 'inherit' });
  if (r.status !== 0) throw new Error('ImageMagick konnte das Bild nicht umwandeln');
  await rm(png);
  console.log('  ✓', `${name}.webp`);
}

await ensureHlsFixture();
await mkdir(out, { recursive: true });
const source = await (await fetch(PLAYLIST_URL)).text();
const srv = await startServer({
  '/playlist.m3u': (_req, res, base) => {
    res.writeHead(200, { 'content-type': 'audio/x-mpegurl' });
    res.end(demoPlaylist(source, `${base}/hls/index.m3u8`));
  },
});
const dataDir = await mkdtemp(path.join(tmpdir(), 'colintv-readme-'));
await writeFile(
  path.join(dataDir, 'sources.json'),
  JSON.stringify({ version: 1, sources: [{ id: 'iptv-org-de', name: 'iptv-org Deutschland', kind: 'url', location: `${srv.base}/playlist.m3u`, lastLoadedAt: null, lastError: null }] }),
);
await writeFile(path.join(dataDir, 'settings.json'), JSON.stringify({ epgUrl: EPG_URL, osdSeconds: 4 }));

const app = await electron.launch({
  executablePath,
  args: ['--force-device-scale-factor=2'],
  cwd: root,
  env: { ...process.env, COLINTV_DATA_DIR: dataDir },
});
try {
  const win = await app.firstWindow();
  await win.waitForLoadState('domcontentloaded');
  await setWindowSize(app, 1440, 900);
  await waitFor(async () => (await win.locator('li[data-channel-id]').count()) > 20, { timeout: 60_000, message: 'Senderliste lädt nicht' });
  await waitFor(async () => (await videoTime(win)) > 2, { timeout: 30_000, message: 'Testbild spielt nicht' });
  await waitFor(async () => (await win.evaluate(() => window.colintv.getSnapshot())).epg.updatedAt !== null, { timeout: 240_000, message: 'EPG lädt nicht' });
  const epg = (await win.evaluate(() => window.colintv.getSnapshot())).epg;
  console.log(`EPG: ${epg.matched}/${epg.total} Sender zugeordnet`);
  // Eine Favoritenliste, damit die Listenwahl in der Kopfzeile zu sehen ist.
  await win.evaluate(async () => {
    const snap = await window.colintv.getSnapshot();
    const list = await window.colintv.favorites.create('Nachrichten');
    for (const c of snap.channels.filter((ch) => /^(tagesschau24|phoenix|welt|n-tv|ntv|euronews)\b/i.test(ch.name)).slice(0, 4)) await window.colintv.favorites.toggle(list.id, c.id);
  });
  await win.waitForTimeout(5000); // Einblendung vom Start abwarten, Logos laden

  await shoot(win, 'fernsehen');

  // Umschalten blendet das OSD ein.
  await win.keyboard.press('ArrowDown');
  await win.waitForTimeout(900);
  await shoot(win, 'umschalten');
  await win.waitForTimeout(4500);

  await win.keyboard.press('s');
  await win.waitForTimeout(600);
  await shoot(win, 'senderliste-eingeklappt');
  await win.keyboard.press('s');

  await win.getByRole('button', { name: 'Programm (G)' }).click();
  await win.waitForTimeout(1500);
  await shoot(win, 'programmguide');
  await win.keyboard.press('Escape');

  await win.getByRole('button', { name: 'Einstellungen' }).click();
  await win.getByRole('button', { name: 'Sender', exact: true }).click();
  await win.waitForTimeout(1000);
  await shoot(win, 'einstellungen-sender');
  await win.getByRole('button', { name: 'Favoriten', exact: true }).click();
  await win.waitForTimeout(800);
  await shoot(win, 'einstellungen-favoriten');
  await win.keyboard.press('Escape');

  await setWindowSize(app, 390, 844);
  await win.waitForTimeout(1200);
  await shoot(win, 'schmales-fenster');
} finally {
  await app.close();
  await srv.close();
  await rm(dataDir, { recursive: true, force: true });
}
console.log('Fertig:', path.relative(root, out), '| Testdaten:', path.relative(root, tmp));
