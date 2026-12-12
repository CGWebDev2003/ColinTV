import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanDeviceName, POLL, RemoteService, serverBase } from '../../electron/remote/service';
import { qrPath } from '../../electron/remote/qr';
import { isBoxId, parsePairingHash } from '../../shared/remote-protocol';
import type { RemoteOffer } from '../../shared/types';

const T0 = Date.UTC(2026, 11, 12, 12, 0, 0);
const BASE = 'https://remote.example';

interface Call {
  url: string;
  method: string;
  body: unknown;
}

interface Harness {
  service: RemoteService;
  calls: Call[];
  clock: { now: number };
  mailbox: { messages: unknown[]; status: number };
  settings: { remoteUrl: string | undefined };
  dir: string;
}

const json = (status: number, body: unknown): Response => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

async function harness(dir?: string): Promise<Harness> {
  const dataDir = dir ?? (await mkdtemp(path.join(tmpdir(), 'colintv-remote-')));
  const clock = { now: T0 };
  const calls: Call[] = [];
  const mailbox: Harness['mailbox'] = { messages: [], status: 200 };
  const settings: Harness['settings'] = { remoteUrl: BASE };
  let seq = 0;
  const service = new RemoteService({
    dataDir,
    now: () => clock.now,
    serverUrl: () => settings.remoteUrl,
    tvName: () => 'Wohnzimmer-PC',
    random: (n) => Buffer.alloc(n, ++seq),
    fetch: async (url, init) => {
      const method = init?.method ?? 'GET';
      const body: unknown = typeof init?.body === 'string' ? JSON.parse(init.body) : null;
      calls.push({ url, method, body });
      if (url.endsWith('/api/pairings') && method === 'POST') return json(201, { code: '482913', ttl: 600 });
      if (url.includes('/api/mailbox/') && method === 'GET') return json(mailbox.status, mailbox.status === 200 ? { messages: mailbox.messages } : { error: 'Kaputt' });
      return json(202, { ok: true });
    },
  });
  await service.init();
  return { service, calls, clock, mailbox, settings, dir: dataDir };
}

afterEach(() => {
  vi.useRealTimers();
});

describe('RemoteService', () => {
  it('legt beim ersten Start einen Raum an und behält ihn', async () => {
    const h = await harness();
    expect(isBoxId(h.service.room)).toBe(true);
    const again = await harness(h.dir);
    expect(again.service.room).toBe(h.service.room);
  });

  it('holt einen Kopplungscode und baut QR-Adresse mit Raum und Code im Fragment', async () => {
    const h = await harness();
    const pairing = await h.service.startPairing();
    expect(pairing.code).toBe('482913');
    expect(pairing.expiresAt).toBe(T0 + 600_000);
    expect(h.calls[0]).toMatchObject({ url: `${BASE}/api/pairings`, method: 'POST', body: { room: h.service.room } });
    expect(parsePairingHash(new URL(pairing.url).hash)).toEqual({ room: h.service.room, code: '482913' });
    expect(pairing.qr.size).toBeGreaterThan(20);
    expect(pairing.appUrl).toBe(`${BASE}/`);
    expect(pairing.appQr.size).toBeGreaterThan(20);
    expect(pairing.appQr.path).not.toBe(pairing.qr.path);
    expect(h.service.status().pairing?.appUrl).toBe(`${BASE}/`);
    expect(h.service.status().pairing?.code).toBe('482913');
  });

  it('koppelt ein Handy mit dem richtigen Code, speichert nur den Hash des Tokens und beendet die Kopplung', async () => {
    const h = await harness();
    await h.service.startPairing();
    const result = await h.service.authenticate({ kind: 'code', code: '482913' }, '  Pixel\n 9 ');
    expect(result).toMatchObject({ ok: true, tv: 'Wohnzimmer-PC' });
    if (!result.ok || !result.token) throw new Error('kein Token');
    const status = h.service.status();
    expect(status.pairing).toBeNull();
    expect(status.devices).toEqual([{ id: result.deviceId, name: 'Pixel 9', pairedAt: new Date(T0).toISOString(), lastSeenAt: new Date(T0).toISOString() }]);
    expect(status.lastPaired).toEqual({ deviceId: result.deviceId, name: 'Pixel 9', at: T0 });
    const file = await readFile(path.join(h.dir, 'remote.json'), 'utf8');
    expect(file).not.toContain(result.token);
    expect(h.calls.some((c) => c.method === 'DELETE' && c.url === `${BASE}/api/pairings/482913`)).toBe(true);

    // Später meldet sich das Handy mit seinem Token wieder.
    h.clock.now += 3_600_000;
    const again = await h.service.authenticate({ kind: 'token', token: result.token }, 'Pixel 9');
    expect(again).toEqual({ ok: true, deviceId: result.deviceId, token: null, tv: 'Wohnzimmer-PC' });
    expect(h.service.status().devices[0]?.lastSeenAt).toBe(new Date(T0 + 3_600_000).toISOString());
  });

  it('lehnt falsche, abgelaufene und fehlende Codes ab und bricht nach fünf Fehlversuchen ab', async () => {
    const h = await harness();
    expect(await h.service.authenticate({ kind: 'code', code: '482913' }, 'Handy')).toEqual({ ok: false, reason: 'code' });
    await h.service.startPairing();
    for (let i = 0; i < 4; i++) expect(await h.service.authenticate({ kind: 'code', code: '000000' }, 'Handy')).toEqual({ ok: false, reason: 'code' });
    expect(h.service.status().pairing).not.toBeNull();
    await h.service.authenticate({ kind: 'code', code: '000000' }, 'Handy');
    expect(h.service.status().pairing).toBeNull();
    expect(h.service.status().error).toMatch(/Zu viele falsche Codes/);
    expect(await h.service.authenticate({ kind: 'code', code: '482913' }, 'Handy')).toEqual({ ok: false, reason: 'code' });

    await h.service.startPairing();
    h.clock.now += 601_000;
    expect(await h.service.authenticate({ kind: 'code', code: '482913' }, 'Handy')).toEqual({ ok: false, reason: 'code' });
    expect(await h.service.authenticate({ kind: 'token', token: 'x'.repeat(43) }, 'Handy')).toEqual({ ok: false, reason: 'token' });
  });

  it('entfernt ein Handy: Token gilt nicht mehr, offene Verbindungen werden getrennt', async () => {
    const h = await harness();
    await h.service.startPairing();
    const result = await h.service.authenticate({ kind: 'code', code: '482913' }, 'iPhone');
    if (!result.ok || !result.token) throw new Error('kein Token');
    const revoked: string[] = [];
    h.service.onRevoke((id) => revoked.push(id));
    h.service.setConnected([result.deviceId]);
    expect(h.service.status().connected).toEqual([result.deviceId]);
    await h.service.removeDevice(result.deviceId);
    expect(revoked).toEqual([result.deviceId]);
    expect(h.service.status()).toMatchObject({ devices: [], connected: [], lastPaired: null });
    expect(await h.service.authenticate({ kind: 'token', token: result.token }, 'iPhone')).toEqual({ ok: false, reason: 'token' });
  });

  it('meldet Angebote aus dem Briefkasten genau einmal und überspringt veraltete', async () => {
    vi.useFakeTimers();
    const h = await harness();
    const offers: RemoteOffer[] = [];
    h.service.onOffer((o) => offers.push(o));
    const from = 'A'.repeat(22);
    h.mailbox.messages = [
      { age: 500, message: { type: 'offer', id: 'o1', from, sdp: 'v=0' } },
      { age: 60_000, message: { type: 'offer', id: 'alt', from, sdp: 'v=0' } },
      { age: 100, message: { type: 'offer', id: 'kaputt', from: 'zu kurz', sdp: 'v=0' } },
      { age: 100, message: { type: 'answer', id: 'a1', sdp: 'v=0' } },
    ];
    await h.service.startPairing();
    h.service.start();
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(POLL.fastMs);
    expect(offers).toEqual([{ id: 'o1', from, sdp: 'v=0' }]);
    h.service.stop();
  });

  it('fragt nur ab, solange ein Handy gekoppelt ist oder eine Kopplung läuft, und meldet Serverfehler', async () => {
    vi.useFakeTimers();
    const h = await harness();
    h.service.start();
    await vi.advanceTimersByTimeAsync(30_000);
    expect(h.calls.filter((c) => c.method === 'GET')).toHaveLength(0);

    await h.service.startPairing();
    await vi.advanceTimersByTimeAsync(0);
    expect(h.calls.filter((c) => c.method === 'GET')).toHaveLength(1);
    expect(h.service.interval()).toBe(POLL.fastMs);

    h.mailbox.status = 503;
    await vi.advanceTimersByTimeAsync(POLL.fastMs);
    expect(h.service.status().error).toBe('Kaputt');
    expect(h.service.interval()).toBe(POLL.idleMs);
    h.mailbox.status = 200;
    await vi.advanceTimersByTimeAsync(POLL.idleMs);
    expect(h.service.status().error).toBeNull();

    h.service.cancelPairing();
    const before = h.calls.filter((c) => c.method === 'GET').length;
    await vi.advanceTimersByTimeAsync(60_000);
    expect(h.calls.filter((c) => c.method === 'GET')).toHaveLength(before);
    h.service.stop();
  });

  it('fragt nach einem Verbindungsabbruch eine Weile schneller ab', async () => {
    const h = await harness();
    await h.service.startPairing();
    const result = await h.service.authenticate({ kind: 'code', code: '482913' }, 'iPhone');
    if (!result.ok) throw new Error('nicht gekoppelt');
    h.service.setConnected([result.deviceId]);
    h.clock.now += POLL.fastWindowMs + 1;
    expect(h.service.interval()).toBe(POLL.connectedMs);
    h.service.setConnected([]);
    expect(h.service.interval()).toBe(POLL.fastMs);
    h.clock.now += POLL.fastWindowMs + 1;
    expect(h.service.interval()).toBe(POLL.idleMs);
  });

  it('sendet Antworten in den Briefkasten des Handys', async () => {
    const h = await harness();
    const box = 'B'.repeat(22);
    await h.service.sendAnswer(box, 'o1', 'v=0');
    await h.service.reject(box, 'o2', 'busy');
    expect(h.calls).toEqual([
      { url: `${BASE}/api/mailbox/${box}`, method: 'POST', body: { type: 'answer', id: 'o1', sdp: 'v=0' } },
      { url: `${BASE}/api/mailbox/${box}`, method: 'POST', body: { type: 'reject', id: 'o2', reason: 'busy' } },
    ]);
    await expect(h.service.sendAnswer('../evil', 'o1', 'v=0')).rejects.toThrow();
  });

  it('meldet einen nicht erreichbaren Server verständlich', async () => {
    const dataDir = await mkdtemp(path.join(tmpdir(), 'colintv-remote-'));
    const service = new RemoteService({
      dataDir,
      now: () => T0,
      serverUrl: () => BASE,
      tvName: () => 'PC',
      fetch: () => Promise.reject(new TypeError('fetch failed')),
    });
    await service.init();
    await expect(service.startPairing()).rejects.toThrow(/nicht erreichbar/);
    expect(service.status().error).toMatch(/nicht erreichbar/);
  });
});

describe('Hilfsfunktionen', () => {
  it('serverBase nimmt http(s)-Adressen ohne Schrägstrich am Ende, sonst die Standardadresse oder nichts', () => {
    expect(serverBase('https://remote.example/')).toBe('https://remote.example');
    expect(serverBase(undefined)).toBe('https://colin-tv-remote.vercel.app');
    expect(serverBase('ftp://x')).toBeNull();
    expect(serverBase('kein url')).toBeNull();
  });

  it('cleanDeviceName macht eine Zeile daraus', () => {
    expect(cleanDeviceName('  iPhone\u0000 von\tColin  ')).toBe('iPhone von Colin');
    expect(cleanDeviceName('   ')).toBe('Handy');
    expect(cleanDeviceName('x'.repeat(100))).toHaveLength(60);
  });

  it('qrPath beschreibt jedes dunkle Modul genau einmal', () => {
    const { size, path: d } = qrPath('https://remote.example/#pair=AAAAAAAAAAAAAAAAAAAAAA.123456');
    expect(size).toBeGreaterThanOrEqual(25);
    const covered = [...d.matchAll(/M(\d+) (\d+)h(\d+)/g)].reduce((sum, m) => sum + Number(m[3]), 0);
    expect(covered).toBeGreaterThan(size * size * 0.3);
    expect(covered).toBeLessThan(size * size * 0.7);
  });
});
