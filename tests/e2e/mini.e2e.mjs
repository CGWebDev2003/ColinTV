import assert from 'node:assert/strict';
import { readJson, videoTime, waitFor } from './harness.mjs';
import { row, withApp } from './player.e2e.mjs';

const windowState = (app) =>
  app.evaluate(({ BrowserWindow }) => {
    const w = BrowserWindow.getAllWindows()[0];
    const [width, height] = w.getContentSize();
    return { bounds: w.getBounds(), content: { width, height }, onTop: w.isAlwaysOnTop() };
  });
const isMini = async (app) => (await windowState(app)).onTop;
const osdText = async (win) => {
  const osd = win.locator('[role="status"][data-visible]');
  return (await osd.count()) === 1 ? osd.innerText() : '';
};
const topBar = (win) => win.locator('header:has(button[aria-controls="senderliste"])');
const playlistRequests = (srv) => srv.requests.filter((r) => r.path === '/hls/index.m3u8').length;

async function playing(win) {
  await waitFor(async () => (await row(win, 'Testbild').getAttribute('data-active')) === 'true', { message: 'Startsender läuft nicht' });
  await waitFor(async () => (await videoTime(win)) > 1, { message: 'Video läuft nicht' });
  await win.evaluate(() => (document.activeElement instanceof HTMLElement ? document.activeElement.blur() : undefined));
}

export const tests = {
  async 'Miniplayer: Taste verkleinert das Fenster, das Bild läuft ohne Neuladen weiter, P holt das große Fenster zurück'() {
    await withApp(async ({ app, win, srv, dir, errors }) => {
      await playing(win);
      const before = await windowState(app);
      const requests = playlistRequests(srv);

      await win.getByRole('button', { name: 'Miniplayer (P)' }).click();
      await waitFor(isMini.bind(null, app), { message: 'Fenster bleibt nicht obenauf' });
      const small = await windowState(app);
      assert.deepEqual(small.content, { width: 400, height: 225 });
      assert.equal(await topBar(win).count(), 0, 'Kopfzeile ist im Miniplayer sichtbar');
      assert.equal(await win.locator('#senderliste').isVisible(), false, 'Senderliste ist im Miniplayer sichtbar');
      assert.equal(await win.getByRole('button', { name: /^Vollbild/ }).count(), 0, 'Vollbild-Taste im Miniplayer');

      const t = await videoTime(win);
      await waitFor(async () => (await videoTime(win)) > t + 1, { message: 'Bild steht im Miniplayer' });
      assert.equal(playlistRequests(srv), requests, 'Stream wurde neu geladen');

      // Zappen geht weiter, F/G/S tun nichts.
      await win.keyboard.press('ArrowDown');
      await waitFor(async () => (await osdText(win)).includes('Referer TV'), { message: '↓ zappt im Miniplayer nicht' });
      for (const key of ['f', 'g', 's']) await win.keyboard.press(key);
      assert.equal(await win.evaluate(() => document.fullscreenElement), null);
      assert.equal(await topBar(win).count(), 0);
      assert.equal(await win.getByRole('dialog').count(), 0, 'Guide öffnet im Miniplayer');

      await win.keyboard.press('p');
      await waitFor(async () => !(await isMini(app)), { message: 'P holt das große Fenster nicht zurück' });
      const after = await windowState(app);
      assert.deepEqual(after.bounds, before.bounds);
      await waitFor(() => topBar(win).isVisible(), { message: 'Kopfzeile fehlt danach' });
      await waitFor(() => win.locator('#senderliste').isVisible(), { message: 'Senderliste fehlt danach' });
      await waitFor(async () => (await readJson(dir, 'state.json')).miniBounds?.width === small.bounds.width, { message: 'Mini-Bounds nicht gespeichert' });
      assert.deepEqual(errors, []);
    });
  },

  async 'Miniplayer: am Bild verschieben, Position bleibt bis zum nächsten Start, Esc und Doppelklick führen zurück'() {
    const { dir, port } = await withApp(async ({ app, win }) => {
      await playing(win);
      await win.keyboard.press('p');
      await waitFor(isMini.bind(null, app), { message: 'P schaltet nicht in den Miniplayer' });
      const start = (await windowState(app)).bounds;

      await win.mouse.move(200, 110);
      await win.mouse.down();
      await win.mouse.move(140, 80);
      await win.mouse.up();
      const moved = await waitFor(async () => {
        const b = (await windowState(app)).bounds;
        return b.x !== start.x ? b : null;
      }, { message: 'Ziehen am Bild verschiebt das Fenster nicht' });
      assert.deepEqual({ dx: moved.x - start.x, dy: moved.y - start.y, width: moved.width, height: moved.height }, { dx: -60, dy: -30, width: start.width, height: start.height });

      await win.keyboard.press('Escape');
      await waitFor(async () => !(await isMini(app)), { message: 'Esc verlässt den Miniplayer nicht' });

      await win.keyboard.press('p');
      await waitFor(isMini.bind(null, app));
      assert.deepEqual((await windowState(app)).bounds, moved, 'Position nicht gemerkt');
      await win.locator('video').dblclick({ position: { x: 200, y: 110 } });
      await waitFor(async () => !(await isMini(app)), { message: 'Doppelklick verlässt den Miniplayer nicht' });
    });

    await withApp(
      async ({ app, win }) => {
        await playing(win);
        assert.equal(await isMini(app), false, 'Start im Miniplayer');
        const saved = (await readJson(dir, 'state.json')).miniBounds;
        await win.keyboard.press('p');
        await waitFor(isMini.bind(null, app));
        assert.deepEqual((await windowState(app)).bounds, saved, 'Position nach Neustart vergessen');
      },
      { dataDir: dir, port },
    );
  },

  async 'Miniplayer aus dem Vollbild: verlässt das Vollbild und kehrt zur alten Fenstergröße zurück'() {
    await withApp(async ({ app, win }) => {
      await playing(win);
      const before = await windowState(app);
      await win.keyboard.press('f');
      await waitFor(() => win.evaluate(() => document.fullscreenElement !== null), { message: 'F schaltet nicht ins Vollbild' });
      await win.keyboard.press('p');
      await waitFor(isMini.bind(null, app), { message: 'P schaltet aus dem Vollbild nicht in den Miniplayer' });
      assert.equal(await win.evaluate(() => document.fullscreenElement), null);
      assert.deepEqual((await windowState(app)).content, { width: 400, height: 225 });
      await win.keyboard.press('p');
      await waitFor(async () => !(await isMini(app)));
      assert.deepEqual((await windowState(app)).bounds, before.bounds);
    });
  },
};
