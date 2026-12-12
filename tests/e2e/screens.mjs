// Manueller Praxistest: startet die App mit echten Quellen (Standard-Datenordner in .tmp) und
// speichert Screenshots bei 375, 768 und 1440 px Breite.
// Aufruf: xvfb-run -a node tests/e2e/screens.mjs <ausgabe> [tv | osd | guide | settings:<Reiter>]
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { launch, setWindowSize, tmp, videoTime, waitFor } from './harness.mjs';

const out = process.argv[2] ?? path.join(tmp, 'screens');
const scenario = process.argv[3] ?? 'tv';
const [mode, tab = 'Sender'] = scenario.split(':');
const dataDir = process.env.SCREENS_DATA_DIR ?? path.join(tmp, 'real-data');
await mkdir(out, { recursive: true });

const { app, win, errors } = await launch(dataDir);
try {
  await waitFor(async () => (await win.locator('li[data-channel-id]').count()) > 10, { timeout: 60_000, message: 'Senderliste lädt nicht' });
  const playing = await waitFor(async () => (await videoTime(win)) > 2, { timeout: 30_000 }).then(() => true, () => false);
  const epg = await waitFor(async () => (await win.evaluate(() => window.colintv.getSnapshot())).epg.updatedAt !== null, { timeout: 120_000 }).then(
    () => true,
    () => false,
  );
  const status = (await win.evaluate(() => window.colintv.getSnapshot())).epg;
  console.log('Sender:', await win.locator('li[data-channel-id]').count(), '| Wiedergabe:', playing, '| EPG:', epg, `${status.matched}/${status.total}`, status.error ?? '');
  const sizes = [
    [375, 812],
    [768, 1024],
    [1440, 900],
  ];
  if (mode === 'guide') await win.getByRole('button', { name: 'Programm (G)' }).click();
  if (mode === 'settings') {
    if (tab === 'Favoriten') {
      await win.evaluate(async () => {
        const snap = await window.colintv.getSnapshot();
        if (snap.favorites.length > 0) return;
        const list = await window.colintv.favorites.create('Nachrichten');
        for (const c of snap.channels.filter((ch) => !ch.hidden).slice(0, 6)) await window.colintv.favorites.toggle(list.id, c.id);
        await window.colintv.favorites.create('Sport');
      });
    }
    await win.getByRole('button', { name: 'Einstellungen' }).click();
    await win.getByRole('button', { name: tab, exact: true }).click();
  }
  const name = scenario.replace(':', '-').toLowerCase();
  for (const [w, h] of sizes) {
    await setWindowSize(app, w, h);
    await win.waitForTimeout(800);
    if (mode === 'osd') {
      // Umschalten auf einen anderen Sender blendet das OSD ein.
      const target = win.locator('li[data-channel-id]:not(:has([aria-current])) button').first();
      await target.scrollIntoViewIfNeeded();
      await target.click();
      await win.waitForTimeout(500);
    }
    await win.screenshot({ path: path.join(out, `${name}-${w}.png`) });
    const overflow = await win.evaluate(() =>
      [document.documentElement, ...document.querySelectorAll('main, [role="dialog"], ul, ol')].some((el) => el.scrollWidth > el.clientWidth + 1),
    );
    console.log(`${w}px: horizontaler Overflow = ${overflow}`);
  }
  console.log('Konsolenfehler:', errors.length ? errors : 'keine');
} finally {
  await app.close();
}
