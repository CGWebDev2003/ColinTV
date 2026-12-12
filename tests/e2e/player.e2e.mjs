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

/** Playlist mit Ausweich-Adressen: Hauptadressen kaputt, eine Ausweich-Adresse braucht einen Referer und antwortet langsam. */
const FALLBACK_ROUTES = {
  '/playlist.m3u': (_req, res, base) => {
    res.writeHead(200, { 'content-type': 'audio/x-mpegurl' });
    res.end(
      [
        '#EXTM3U',
        '#EXTINF:-1 tvg-id="Testbild.de@SD" group-title="Test",Testbild',
        `${base}/hls/index.m3u8`,
        '#EXTINF:-1 tvg-id="Ausweich.de" group-title="Test",Ausweich TV',
        `#COLINTV-FALLBACK:${base}/langsam.m3u8 http-referrer="https://ref.example/"`,
        `${base}/broken-a/index.m3u8`,
        '#EXTINF:-1 tvg-id="Doppelt.de" group-title="Test",Doppelt Kaputt',
        `#COLINTV-FALLBACK:${base}/broken-c/index.m3u8`,
        `${base}/broken-b/index.m3u8`,
        '',
      ].join('\n'),
    );
  },
  // Antwortet nach 1,5 s mit einer Weiterleitung zum Teststream – nur mit dem Referer der Ausweich-Adresse.
  '/langsam.m3u8': async (req, res, base) => {
    await new Promise((r) => setTimeout(r, 1500));
    if (req.headers.referer !== 'https://ref.example/') {
      res.writeHead(403);
      return res.end('Referer fehlt');
    }
    res.writeHead(302, { location: `${base}/hls/index.m3u8` });
    res.end();
  },
};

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
      // Status und Kennzeichen kommen über den Main-Prozess kurz nach dem Hinweis an.
      await waitFor(async () => (await readJson(dir, 'channels.json')).channels.find((c) => c.name === 'Kaputt TV').status === 'offline', { message: 'Status offline fehlt' });
      assert.ok(srv.requests.filter((r) => r.path === '/broken/index.m3u8').length >= 3, 'erwartet: Erstversuch + 2 Neuversuche');
      await waitFor(async () => (await row(win, 'Kaputt TV').getAttribute('data-offline')) === 'true', { message: 'Offline-Kennzeichen fehlt' });
    });
  },

  async 'wechselt bei kaputter Hauptadresse automatisch zur Ausweich-Adresse und merkt sie sich'() {
    await withApp(async ({ win, dir, srv }) => {
      await waitFor(async () => (await row(win, 'Ausweich TV').count()) === 1);
      await row(win, 'Ausweich TV').locator('button').first().click();
      await waitFor(async () => (await win.getByText('Ausweich TV: Adresse 2 von 2 wird versucht').count()) === 1, { message: 'Hinweis auf die Ausweich-Adresse fehlt' });
      await waitFor(async () => (await win.locator('[data-phase="playing"]').count()) === 1 && (await videoTime(win)) > 1, { timeout: 30_000, message: 'Ausweich-Adresse spielt nicht' });
      assert.ok(srv.requests.some((r) => r.path === '/broken-a/index.m3u8'), 'Hauptadresse zuerst versucht');
      assert.ok(srv.requests.some((r) => r.path === '/langsam.m3u8' && r.referer === 'https://ref.example/'), 'Referer der Ausweich-Adresse fehlt');
      assert.equal(await win.getByText('ist nicht erreichbar').count(), 0);
      const saved = await waitFor(async () => (await readJson(dir, 'channels.json')).channels.find((c) => c.name === 'Ausweich TV' && c.preferredUrl), { message: 'Ausweich-Adresse nicht gemerkt' });
      assert.equal(saved.preferredUrl, `${srv.base}/langsam.m3u8`);
      assert.equal(saved.status, 'ok');

      // Beim nächsten Einschalten kommt die gemerkte Adresse zuerst, die kaputte Hauptadresse nicht.
      await row(win, 'Testbild').locator('button').first().click();
      await waitFor(async () => (await win.locator('[data-phase="playing"]').count()) === 1 && (await videoTime(win)) > 0.5, { message: 'Testbild spielt nicht' });
      const count = (p) => srv.requests.filter((r) => r.path === p).length;
      const brokenBefore = count('/broken-a/index.m3u8');
      const slowBefore = count('/langsam.m3u8');
      await row(win, 'Ausweich TV').locator('button').first().click();
      await waitFor(async () => count('/langsam.m3u8') > slowBefore && (await win.locator('[data-phase="playing"]').count()) === 1, { timeout: 30_000, message: 'gemerkte Adresse spielt nicht' });
      assert.equal(count('/broken-a/index.m3u8'), brokenBefore, 'kaputte Hauptadresse wurde erneut zuerst versucht');
    }, { routes: FALLBACK_ROUTES });
  },

  async 'meldet einen Sender erst offline, wenn alle Adressen versagt haben'() {
    await withApp(async ({ win, dir, srv }) => {
      await waitFor(async () => (await row(win, 'Doppelt Kaputt').count()) === 1);
      await row(win, 'Doppelt Kaputt').locator('button').first().click();
      await waitFor(async () => (await win.getByText('Doppelt Kaputt ist nicht erreichbar').count()) === 1, { timeout: 40_000, message: 'Offline-Hinweis fehlt' });
      assert.equal(await win.getByText('Keine der 2 Adressen antwortet').count(), 1);
      for (const p of ['/broken-b/index.m3u8', '/broken-c/index.m3u8']) {
        assert.ok(srv.requests.filter((r) => r.path === p).length >= 3, `${p}: erwartet ein Versuch pro Runde (3 Runden)`);
      }
      await waitFor(async () => (await readJson(dir, 'channels.json')).channels.find((c) => c.name === 'Doppelt Kaputt').status === 'offline', { message: 'Status offline fehlt' });

      // Die Quelle zeigt, wie viele Sender Ausweich-Adressen haben.
      await win.getByRole('button', { name: 'Einstellungen' }).click();
      await win.getByRole('button', { name: 'Quellen', exact: true }).click();
      await waitFor(async () => (await win.getByText('3 Sender · 2 mit Ausweich-Adressen').count()) === 1, { message: 'Anzahl der Sender mit Ausweich-Adressen fehlt' });
    }, { routes: FALLBACK_ROUTES });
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
