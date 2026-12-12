import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';
import { launch, makeDataDir, playlist, readJson, startServer, videoTime, waitFor, xmltv } from './harness.mjs';

export async function withApp(fn, { routes = {}, dataDir, port = 0, settings = () => ({}) } = {}) {
  const srv = await startServer({
    '/playlist.m3u': (_req, res, base) => {
      res.writeHead(200, { 'content-type': 'audio/x-mpegurl' });
      res.end(playlist(base, new URL(base).port));
    },
    '/epg.xml': (_req, res) => {
      res.writeHead(200, { 'content-type': 'application/xml' });
      res.end(xmltv());
    },
    '/epg.xml.gz': (_req, res) => {
      res.writeHead(200, { 'content-type': 'application/gzip' });
      res.end(gzipSync(xmltv()));
    },
    '/second.m3u': (_req, res, base) => {
      res.writeHead(200);
      res.end(`#EXTM3U\n#EXTINF:-1 group-title="Extra",Zweiter Sender\n${base}/hls/index.m3u8\n`);
    },
    ...routes,
  }, port);
  const dir = dataDir ?? (await makeDataDir(srv.base, settings(srv.base)));
  const { app, win, errors } = await launch(dir);
  try {
    await fn({ app, win, srv, dir, errors });
  } finally {
    await app.close().catch(() => undefined);
    await srv.close();
  }
  return { dir, port: srv.port };
}

export const row = (win, name) => win.locator('li[data-channel-id]', { hasText: name });

export const tests = {
  async 'spielt beim ersten Start Platz 1 ab'() {
    await withApp(async ({ win, errors }) => {
      await waitFor(async () => (await videoTime(win)) > 1, { message: 'Video läuft nicht' });
      assert.equal(await row(win, 'Testbild').getAttribute('data-active'), 'true');
      assert.deepEqual(errors, []);
    });
  },

  async 'blendet Einträge mit IP-Adresse aus'() {
    await withApp(async ({ win, dir }) => {
      await waitFor(async () => (await win.locator('li[data-channel-id]').count()) === 3, { message: 'Senderliste nicht geladen' });
      assert.equal(await row(win, 'Pay TV').count(), 0);
      const { channels } = await readJson(dir, 'channels.json');
      const pay = channels.find((c) => c.name === 'Pay TV');
      assert.equal(pay.hidden, true);
      assert.equal(pay.hiddenReason, 'ip');
    });
  },

  async 'sendet den Referer aus #EXTVLCOPT'() {
    await withApp(async ({ win, srv }) => {
      await row(win, 'Referer TV').locator('button').first().click();
      await waitFor(async () => (await videoTime(win)) > 1, { message: 'Referer-Stream läuft nicht' });
      assert.ok(srv.requests.some((r) => r.path.startsWith('/ref/') && r.referer === 'https://ref.example/'));
    });
  },

  async 'markiert einen defekten Stream nach Neuversuchen als offline'() {
    await withApp(async ({ win, dir, srv }) => {
      await waitFor(async () => (await row(win, 'Kaputt TV').count()) === 1);
      await row(win, 'Kaputt TV').locator('button').first().click();
      await waitFor(async () => (await win.getByText('Kaputt TV ist nicht erreichbar').count()) === 1, { timeout: 25_000, message: 'Offline-Hinweis fehlt' });
      const { channels } = await readJson(dir, 'channels.json');
      assert.equal(channels.find((c) => c.name === 'Kaputt TV').status, 'offline');
      assert.ok(srv.requests.filter((r) => r.path === '/broken/index.m3u8').length >= 3, 'erwartet: Erstversuch + 2 Neuversuche');
      assert.equal(await row(win, 'Kaputt TV').getAttribute('data-offline'), 'true');
    });
  },

  async 'schneller Senderwechsel markiert den neuen Sender nicht offline'() {
    await withApp(async ({ win, dir }) => {
      await waitFor(async () => (await row(win, 'Kaputt TV').count()) === 1);
      await row(win, 'Kaputt TV').locator('button').first().click();
      await row(win, 'Testbild').locator('button').first().click();
      await waitFor(async () => (await videoTime(win)) > 1);
      await new Promise((r) => setTimeout(r, 6000));
      const { channels } = await readJson(dir, 'channels.json');
      assert.notEqual(channels.find((c) => c.name === 'Testbild').status, 'offline');
      assert.equal(await win.getByText('ist nicht erreichbar').count(), 0);
    });
  },

  async 'importiert eine Playlist per URL'() {
    await withApp(async ({ win, srv }) => {
      await win.getByRole('button', { name: 'Einstellungen' }).click();
      await win.getByRole('button', { name: 'Quellen', exact: true }).click();
      await win.getByLabel('Adresse').fill(`${srv.base}/second.m3u`);
      await win.getByRole('button', { name: 'Hinzufügen', exact: true }).click();
      await waitFor(async () => (await win.getByText('1 neue Sender importiert.').count()) > 0, { message: 'Import-Meldung fehlt' });
      await win.getByRole('button', { name: 'Schließen (Esc)' }).click();
      await waitFor(async () => (await row(win, 'Zweiter Sender').count()) === 1, { message: 'Neuer Sender fehlt in der Liste' });
      assert.equal(await row(win, 'Zweiter Sender').locator('[class*="number"]').innerText(), '5', 'Platz 4 belegt der ausgeblendete IP-Sender');
    });
  },

  async 'zeigt einen Fehler bei ungültiger Playlist-Adresse'() {
    await withApp(async ({ win, srv }) => {
      await win.getByRole('button', { name: 'Einstellungen' }).click();
      await win.getByRole('button', { name: 'Quellen', exact: true }).click();
      await win.getByLabel('Adresse').fill(`${srv.base}/gibt-es-nicht.m3u`);
      await win.getByRole('button', { name: 'Hinzufügen', exact: true }).click();
      await waitFor(async () => (await win.getByText('Download fehlgeschlagen (HTTP 404)').count()) > 0, { message: 'Fehlermeldung fehlt' });
    });
  },

  async 'startet mit dem zuletzt gesehenen Sender'() {
    const { dir, port } = await withApp(async ({ win }) => {
      await row(win, 'Referer TV').locator('button').first().click();
      await waitFor(async () => (await videoTime(win)) > 1);
    });
    await withApp(
      async ({ win }) => {
        await waitFor(async () => (await row(win, 'Referer TV').getAttribute('data-active')) === 'true', { message: 'Letzter Sender nicht aktiv' });
        await waitFor(async () => (await videoTime(win)) > 1, { message: 'Letzter Sender spielt nicht' });
      },
      { dataDir: dir, port },
    );
  },

  async 'spielt direkte Mediendateien (MP4) ohne HLS ab'() {
    await withApp(
      async ({ win, errors }) => {
        await waitFor(async () => (await row(win, 'Direkt MP4').count()) === 1, { message: 'Playlist nicht geladen' });
        await row(win, 'Direkt MP4').locator('button').first().click();
        await waitFor(async () => (await videoTime(win)) > 1, { message: 'MP4 spielt nicht' });
        assert.notEqual(await row(win, 'Direkt MP4').getAttribute('data-offline'), 'true');
        assert.deepEqual(errors, []);
      },
      {
        routes: {
          '/playlist.m3u': (_req, res, base) => {
            res.writeHead(200);
            res.end(`#EXTM3U\n#EXTINF:-1 group-title="Test",Testbild\n${base}/hls/index.m3u8\n#EXTINF:-1 group-title="Test",Direkt MP4\n${base}/hls/clip.mp4\n`);
          },
        },
      },
    );
  },
};
