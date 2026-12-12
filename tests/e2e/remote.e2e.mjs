// Fernbedienung: Ein „Handy“ (verstecktes zweites Fenster) koppelt sich über einen nachgebauten
// Fernbedienungs-Server per WebRTC mit ColinTV und steuert es.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { waitFor } from './harness.mjs';
import { row, withApp } from './player.e2e.mjs';

const CODE = '246810';

/** Nachgebauter Fernbedienungs-Server: Kopplungscodes und Briefkästen wie ColinTV Remote (/api/…). */
function fakeServer() {
  const boxes = new Map();
  const state = { room: null, pairings: 0, deleted: 0 };
  const readBody = (req) =>
    new Promise((resolve) => {
      let data = '';
      req.on('data', (c) => (data += c));
      req.on('end', () => resolve(data ? JSON.parse(data) : null));
    });
  const send = (res, status, body) => {
    res.writeHead(status, { 'content-type': 'application/json' });
    res.end(JSON.stringify(body));
  };
  const routes = {
    '/api/pairings': async (req, res) => {
      const body = await readBody(req);
      state.room = body.room;
      state.pairings++;
      send(res, 201, { code: CODE, ttl: 600 });
    },
    '/api/pairings/*': async (req, res) => {
      if (req.method === 'DELETE') {
        state.deleted++;
        return send(res, 202, { ok: true });
      }
      const code = req.url.split('/').pop();
      if (code === CODE && state.room) return send(res, 200, { room: state.room });
      send(res, 404, { error: 'Code unbekannt' });
    },
    '/api/mailbox/*': async (req, res) => {
      const box = new URL(req.url, 'http://x').pathname.split('/').pop();
      const list = boxes.get(box) ?? [];
      if (req.method === 'POST') {
        list.push({ at: Date.now(), message: await readBody(req) });
        boxes.set(box, list);
        return send(res, 202, { ok: true });
      }
      const now = Date.now();
      send(res, 200, { messages: list.map((m) => ({ age: now - m.at, message: m.message })) });
    },
    '/phone.html': (_req, res) => {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      res.end(PHONE_HTML);
    },
  };
  return { routes, state };
}

/** Minimaler Handy-Client: Angebot in den Briefkasten des Fernsehers, Antwort aus dem eigenen holen, dann Datenkanal. */
const PHONE_HTML = `<!doctype html><meta charset="utf-8"><script>
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rid = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('').slice(0, 24);
window.phone = { messages: [], state: null, channels: [], welcome: null, denied: null, revoked: false, dc: null, pc: null };
window.connect = async (auth, room) => {
  if (!room) room = (await (await fetch('/api/pairings/' + auth.code)).json()).room;
  const pc = new RTCPeerConnection({ iceServers: [] });
  const dc = pc.createDataChannel('colintv');
  const open = new Promise((resolve, reject) => { dc.onopen = resolve; setTimeout(() => reject(new Error('Datenkanal öffnet nicht')), 15000); });
  Object.assign(phone, { pc, dc, messages: [], welcome: null, denied: null, revoked: false, channels: [] });
  dc.onmessage = (e) => {
    const m = JSON.parse(e.data);
    phone.messages.push(m);
    if (m.t === 'welcome') phone.welcome = m;
    if (m.t === 'denied') phone.denied = m.reason;
    if (m.t === 'state') phone.state = m.state;
    if (m.t === 'channels') phone.channels = m.part === 0 ? m.channels : phone.channels.concat(m.channels);
    if (m.t === 'revoked') phone.revoked = true;
  };
  await pc.setLocalDescription(await pc.createOffer());
  await new Promise((r) => { if (pc.iceGatheringState === 'complete') r(); pc.onicegatheringstatechange = () => pc.iceGatheringState === 'complete' && r(); setTimeout(r, 2000); });
  const box = rid();
  const id = rid();
  await fetch('/api/mailbox/' + room, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ type: 'offer', id, from: box, sdp: pc.localDescription.sdp }) });
  for (let i = 0; ; i++) {
    if (i > 80) throw new Error('keine Antwort vom Fernseher');
    const { messages } = await (await fetch('/api/mailbox/' + box)).json();
    const answer = messages.map((m) => m.message).find((m) => m.id === id);
    if (answer) {
      if (answer.type !== 'answer') throw new Error('abgelehnt: ' + answer.reason);
      await pc.setRemoteDescription({ type: 'answer', sdp: answer.sdp });
      break;
    }
    await sleep(250);
  }
  await open;
  dc.send(JSON.stringify({ t: 'hello', v: 1, auth, device: 'Testhandy' }));
  return room;
};
window.send = (m) => phone.dc.send(JSON.stringify(m));
window.hangUp = () => { phone.dc?.close(); phone.pc?.close(); };
</script>`;

/** Öffnet das „Handy“ als verstecktes Fenster in derselben App und gibt eine Funktion zum Auswerten darin zurück. */
async function openPhone(app, base) {
  const id = await app.evaluate(async ({ BrowserWindow }, url) => {
    const w = new BrowserWindow({ show: false, webPreferences: { sandbox: true, contextIsolation: true } });
    await w.loadURL(url);
    return w.id;
  }, `${base}/phone.html`);
  return (code) => app.evaluate(({ BrowserWindow }, [winId, js]) => BrowserWindow.fromId(winId).webContents.executeJavaScript(js), [id, code]);
}

const phoneValue = (phone, expr) => phone(`JSON.stringify(${expr})`).then((s) => (s === undefined ? undefined : JSON.parse(s)));

export const tests = {
  async 'Fernbedienung: Handy koppelt per Code, schaltet um, regelt Lautstärke, verbindet sich mit Token neu und wird entfernt'() {
    const server = fakeServer();
    await withApp(
      async ({ app, win, srv, dir, errors }) => {
        await waitFor(async () => (await row(win, 'Testbild').getAttribute('data-active')) === 'true', { message: 'Startsender läuft nicht' });

        // Kopplungsdialog mit QR-Code und Zahlencode
        await win.getByRole('button', { name: 'Handy als Fernbedienung' }).click();
        const dialog = win.getByRole('dialog', { name: 'Handy als Fernbedienung' });
        await waitFor(async () => (await dialog.getByTestId('remote-code').innerText()) === '246 810', { message: 'Code erscheint nicht' });
        assert.equal(await dialog.getByRole('img', { name: 'QR-Code zum Koppeln' }).count(), 1);
        // Zweiter QR-Code öffnet nur die Fernbedienungs-App (ohne Kopplungsdaten)
        assert.equal(await dialog.getByRole('img', { name: 'QR-Code für die Fernbedienungs-App' }).count(), 1);
        assert.ok(await dialog.getByText(new URL(srv.base).host).isVisible(), 'Adresse der Fernbedienungs-App fehlt');
        const room = server.state.room;
        assert.match(room, /^[A-Za-z0-9_-]{16,64}$/);

        // Handy koppelt sich mit dem Zahlencode
        const phone = await openPhone(app, srv.base);
        await phone(`connect({ kind: 'code', code: '${CODE}' })`);
        const welcome = await waitFor(() => phoneValue(phone, 'phone.welcome'), { message: 'Handy bekommt kein welcome' });
        assert.equal(typeof welcome.token, 'string');
        await waitFor(() => dialog.getByText('Testhandy ist gekoppelt').isVisible(), { message: 'Dialog meldet keinen Erfolg' });
        assert.ok(server.state.deleted >= 1, 'Code wurde beim Server nicht beendet');
        await dialog.getByRole('button', { name: 'Fertig' }).click();
        await waitFor(async () => (await win.getByRole('dialog').count()) === 0, { message: 'Dialog schließt nicht' });

        // Zustand und Senderliste kommen auf dem Handy an
        const state = await waitFor(() => phoneValue(phone, 'phone.state'), { message: 'kein Zustand' });
        assert.equal(state.channel.name, 'Testbild');
        assert.equal(state.now.title, 'Testsendung Eins');
        const channels = await waitFor(async () => {
          const list = await phoneValue(phone, 'phone.channels');
          return list.length >= 2 ? list : null;
        }, { message: 'keine Senderliste' });
        assert.deepEqual(channels.slice(0, 2).map((c) => c.name), ['Testbild', 'Referer TV']);

        // Sender + schaltet weiter (wie ↓), Wahl aus der Liste schaltet direkt
        await phone(`send({ t: 'key', key: 'channelUp' })`);
        await waitFor(async () => (await row(win, 'Referer TV').getAttribute('data-active')) === 'true', { message: 'Sender + schaltet nicht um' });
        await waitFor(async () => (await phoneValue(phone, 'phone.state.channel.name')) === 'Referer TV', { message: 'Handy erfährt den neuen Sender nicht' });
        await phone(`send({ t: 'play', channelId: ${JSON.stringify(channels[0].id)} })`);
        await waitFor(async () => (await row(win, 'Testbild').getAttribute('data-active')) === 'true', { message: 'Senderwahl vom Handy schaltet nicht' });

        // Lautstärke und Ziffern
        await phone(`send({ t: 'volume', value: 0.3 })`);
        await waitFor(async () => (await phoneValue(phone, 'phone.state.volume')) === 0.3, { message: 'Lautstärke kommt nicht an' });
        await phone(`send({ t: 'key', key: '2' }); send({ t: 'key', key: 'ok' })`);
        await waitFor(async () => (await row(win, 'Referer TV').getAttribute('data-active')) === 'true', { message: 'Ziffer 2 + OK schaltet nicht auf Platz 2' });

        // Vollbild über die Fernbedienung (echter Tastendruck, darum erlaubt) und zurück
        await phone(`send({ t: 'key', key: 'fullscreen' })`);
        await waitFor(() => win.evaluate(() => document.fullscreenElement !== null), { message: 'Vollbild startet nicht' });
        await waitFor(async () => (await phoneValue(phone, 'phone.state.fullscreen')) === true, { message: 'Handy erfährt Vollbild nicht' });
        await phone(`send({ t: 'key', key: 'back' })`);
        await waitFor(() => win.evaluate(() => document.fullscreenElement === null), { message: 'Zurück verlässt das Vollbild nicht' });

        // Neu verbinden mit dem Token (wie beim nächsten Öffnen der App)
        await phone('hangUp()');
        await phone(`connect({ kind: 'token', token: ${JSON.stringify(welcome.token)} }, ${JSON.stringify(room)})`);
        const again = await waitFor(() => phoneValue(phone, 'phone.welcome'), { message: 'Neuverbindung mit Token klappt nicht' });
        assert.equal(again.token, null);
        assert.equal(again.deviceId, welcome.deviceId);

        // Ein falscher Token wird abgewiesen
        const intruder = await openPhone(app, srv.base);
        await intruder(`connect({ kind: 'token', token: '${'x'.repeat(43)}' }, ${JSON.stringify(room)})`);
        await waitFor(async () => (await phoneValue(intruder, 'phone.denied')) === 'token', { message: 'falscher Token wird nicht abgewiesen' });

        // Einstellungen › Fernbedienung: Handy ist verbunden; Entfernen trennt es
        await win.getByRole('button', { name: 'Einstellungen' }).click();
        await win.getByRole('button', { name: 'Fernbedienung', exact: true }).click();
        const device = win.locator('li', { hasText: 'Testhandy' });
        await waitFor(() => device.getByText('Verbunden').isVisible(), { message: 'Handy erscheint nicht als verbunden' });
        await device.getByRole('button', { name: 'Testhandy entfernen' }).click();
        await device.getByRole('button', { name: 'Testhandy wirklich entfernen?' }).click();
        await waitFor(() => phoneValue(phone, 'phone.revoked'), { message: 'Handy erfährt nicht, dass es entfernt wurde' });
        await waitFor(() => win.getByText('Noch kein Handy gekoppelt.').isVisible(), { message: 'Handy steht noch in der Liste' });

        const file = await readFile(path.join(dir, 'remote.json'), 'utf8');
        assert.ok(!file.includes(welcome.token), 'Token steht im Klartext in remote.json');
        assert.deepEqual(errors, []);
      },
      { routes: server.routes, settings: (base) => ({ remoteUrl: base }) },
    );
  },
};
