// Manueller Praxistest: startet die App mit echten Quellen (Standard-Datenordner in .tmp) und
// speichert Screenshots bei 375, 768 und 1440 px Breite. Aufruf: xvfb-run -a node tests/e2e/screens.mjs <ausgabe> [szenario]
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { launch, setWindowSize, tmp, videoTime, waitFor } from './harness.mjs';

const out = process.argv[2] ?? path.join(tmp, 'screens');
const scenario = process.argv[3] ?? 'tv';
const dataDir = process.env.SCREENS_DATA_DIR ?? path.join(tmp, 'real-data');
await mkdir(out, { recursive: true });

const { app, win, errors } = await launch(dataDir);
try {
  await waitFor(async () => (await win.locator('li[data-channel-id]').count()) > 10, { timeout: 60_000, message: 'Senderliste lädt nicht' });
  const playing = await waitFor(async () => (await videoTime(win)) > 2, { timeout: 30_000 }).then(() => true, () => false);
  console.log('Sender:', await win.locator('li[data-channel-id]').count(), '| Wiedergabe:', playing);
  const sizes = [
    [375, 812],
    [768, 1024],
    [1440, 900],
  ];
  for (const [w, h] of sizes) {
    await setWindowSize(app, w, h);
    await win.waitForTimeout(800);
    if (scenario === 'settings') {
      await win.getByRole('button', { name: 'Einstellungen' }).click().catch(() => undefined);
      await win.waitForTimeout(400);
    }
    await win.screenshot({ path: path.join(out, `${scenario}-${w}.png`) });
    if (scenario === 'settings') await win.keyboard.press('Escape');
    const overflow = await win.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    console.log(`${w}px: horizontaler Overflow = ${overflow}`);
  }
  console.log('Konsolenfehler:', errors.length ? errors : 'keine');
} finally {
  await app.close();
}
