import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { beforeEach, describe, expect, it } from 'vitest';
import { EpgService } from '../../electron/epg/service';
import type { Channel } from '../../shared/types';
import { channel } from './fixtures';

const HOUR = 3_600_000;
const T0 = Date.UTC(2026, 11, 12, 12, 0, 0);

function stamp(ms: number): string {
  const d = new Date(ms);
  const p = (n: number): string => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}${p(d.getUTCHours())}${p(d.getUTCMinutes())}00 +0000`;
}

function xmltv(base: number, title = 'Nachrichten'): string {
  const prog = (ch: string, from: number, to: number, t: string): string =>
    `<programme start="${stamp(base + from * HOUR)}" stop="${stamp(base + to * HOUR)}" channel="${ch}"><title>${t}</title></programme>`;
  return `<?xml version="1.0"?><tv>
    <channel id="Eins.de"><display-name>Eins</display-name></channel>
    <channel id="Zwei.de"><display-name>Zwei</display-name></channel>
    <channel id="Drei.de"><display-name>Drei</display-name></channel>
    ${prog('Eins.de', -1, 0.5, title)}${prog('Eins.de', 0.5, 2, 'Film')}${prog('Eins.de', 2, 3, 'Sport')}
    ${prog('Zwei.de', -2, 1, 'Doku')}${prog('Zwei.de', 1, 2, 'Talk')}
    ${prog('Drei.de', 0, 1, 'Quiz')}
  </tv>`;
}

interface Harness {
  service: EpgService;
  fetches: string[];
  clock: { now: number };
  channels: Channel[];
  settings: { epgUrl: string };
  body: { xml: string | Error };
  dir: string;
}

async function harness(dir?: string): Promise<Harness> {
  const dataDir = dir ?? (await mkdtemp(path.join(tmpdir(), 'colintv-epg-')));
  const clock = { now: T0 };
  const fetches: string[] = [];
  const body: { xml: string | Error } = { xml: xmltv(T0) };
  const channels = [channel('a', 1, { tvgId: 'Eins.de' }), channel('b', 2, { tvgId: 'zwei.de@SD' }), channel('c', 3, { name: 'Ohne EPG' }), channel('d', 4, { tvgId: 'Eins.de', hidden: true })];
  const settings = { epgUrl: 'https://epg.example/de.xml' };
  const service = new EpgService({
    dataDir,
    now: () => clock.now,
    getChannels: () => channels,
    getUrl: () => settings.epgUrl,
    fetchStream: async (url) => {
      fetches.push(url);
      if (body.xml instanceof Error) throw body.xml;
      return Readable.from([Buffer.from(body.xml)]);
    },
  });
  await service.init();
  return { service, fetches, clock, channels, settings, body, dir: dataDir };
}

describe('EpgService', () => {
  let h: Harness;
  beforeEach(async () => {
    h = await harness();
  });

  it('lädt, ordnet zu und cacht nur Sender der Senderliste', async () => {
    await h.service.refresh();
    const cache = JSON.parse(await readFile(path.join(h.dir, 'epg-cache.json'), 'utf8'));
    expect(Object.keys(cache.byEpgId).sort()).toEqual(['Eins.de', 'Zwei.de']);
    expect(cache.sourceUrl).toBe('https://epg.example/de.xml');
    expect([...cache.wanted].sort()).toEqual(['Eins.de', 'Zwei.de']);
    const channels = JSON.parse(await readFile(path.join(h.dir, 'epg-channels.json'), 'utf8'));
    expect(channels.channels.map((c: { id: string }) => c.id)).toEqual(['Eins.de', 'Zwei.de', 'Drei.de']);
    expect(h.service.status()).toEqual({ state: 'idle', updatedAt: new Date(T0).toISOString(), error: null, matched: 2, total: 3 });
  });

  it('liefert Jetzt und Danach pro Sender', async () => {
    await h.service.refresh();
    const nn = h.service.nowNext(T0);
    expect(nn.a?.now?.title).toBe('Nachrichten');
    expect(nn.a?.next?.title).toBe('Film');
    expect(nn.b?.now?.title).toBe('Doku');
    expect(nn.b?.next?.title).toBe('Talk');
    expect(nn.c).toBeUndefined();
    expect(h.service.nowNext(T0 + 2.5 * HOUR).a).toEqual({ now: expect.objectContaining({ title: 'Sport' }), next: null });
  });

  it('liefert Sendungen eines Zeitraums', async () => {
    await h.service.refresh();
    const r = h.service.range(T0 + HOUR, T0 + 2 * HOUR);
    expect(r.a?.map((p) => p.title)).toEqual(['Film']);
    expect(r.b?.map((p) => p.title)).toEqual(['Talk']);
  });

  it('behält bei einem Fehler den alten Cache und meldet den Fehler', async () => {
    await h.service.refresh();
    h.body.xml = new Error('EPG-Download fehlgeschlagen (HTTP 404)');
    await h.service.refresh();
    expect(h.service.status()).toMatchObject({ state: 'error', error: 'EPG-Download fehlgeschlagen (HTTP 404)', matched: 2 });
    expect(h.service.nowNext(T0).a?.now?.title).toBe('Nachrichten');
    h.body.xml = '<html><body>Fehler</body></html>';
    await h.service.refresh();
    expect(h.service.status().error).toBe('Keine gültige XMLTV-Datei');
    expect(h.service.nowNext(T0).a?.now?.title).toBe('Nachrichten');
  });

  it('liest den Cache beim nächsten Start von der Platte', async () => {
    await h.service.refresh();
    const again = await harness(h.dir);
    expect(again.service.nowNext(T0).a?.now?.title).toBe('Nachrichten');
    expect(again.service.channels()).toHaveLength(3);
    expect(again.service.status().updatedAt).toBe(new Date(T0).toISOString());
  });

  it('aktualisiert beim Start nur, wenn der Cache fehlt oder älter als 24 h ist', async () => {
    await h.service.start();
    expect(h.fetches).toHaveLength(1);
    const again = await harness(h.dir);
    again.clock.now = T0 + 23 * HOUR;
    await again.service.start();
    expect(again.fetches).toHaveLength(0);
    again.clock.now = T0 + 25 * HOUR;
    await again.service.start();
    expect(again.fetches).toHaveLength(1);
    h.service.stop();
    again.service.stop();
  });

  it('fasst gleichzeitige Aktualisierungen zusammen', async () => {
    await Promise.all([h.service.refresh(), h.service.refresh()]);
    expect(h.fetches).toHaveLength(1);
  });

  it('lädt neu, wenn sich die EPG-Adresse ändert', async () => {
    await h.service.start();
    h.settings.epgUrl = 'https://other.example/epg.xml.gz';
    await h.service.sync();
    expect(h.fetches).toEqual(['https://epg.example/de.xml', 'https://other.example/epg.xml.gz']);
    h.service.stop();
  });

  it('lädt einmal neu, wenn eine manuelle Zuordnung auf einen nicht gecachten Sender zeigt', async () => {
    await h.service.start();
    const c = h.channels[2];
    if (!c) throw new Error('fixture');
    c.epgOverride = 'Drei.de';
    await h.service.sync();
    expect(h.fetches).toHaveLength(2);
    expect(h.service.nowNext(T0).c?.now?.title).toBe('Quiz');
    await h.service.sync();
    expect(h.fetches).toHaveLength(2);
    h.service.stop();
  });

  it('lädt einmal nach, wenn neue Sender mit Programmdaten hinzukommen', async () => {
    await h.service.start();
    h.channels.push(channel('e', 5, { tvgId: 'Drei.de' }));
    await h.service.sync();
    expect(h.fetches).toHaveLength(2);
    expect(h.service.nowNext(T0).e?.now?.title).toBe('Quiz');
    await h.service.sync();
    expect(h.fetches).toHaveLength(2);
    h.service.stop();
  });

  it('lädt weder vor start() noch ohne Sender', async () => {
    await h.service.sync();
    expect(h.fetches).toHaveLength(0);
    h.channels.length = 0;
    await h.service.start();
    expect(h.fetches).toHaveLength(0);
    h.service.stop();
  });

  it('lädt eine Quelle ohne Sendungen nicht bei jeder Änderung erneut', async () => {
    h.body.xml = '<tv><channel id="Eins.de"><display-name>Eins</display-name></channel></tv>';
    await h.service.start();
    await h.service.sync();
    expect(h.fetches).toHaveLength(1);
    expect(h.service.status().state).toBe('idle');
    h.service.stop();
  });

  it('versucht es nach einem Fehler nicht bei jeder Änderung erneut', async () => {
    h.body.xml = new Error('Download fehlgeschlagen (Netzwerkfehler)');
    await h.service.start();
    await h.service.sync();
    await h.service.sync();
    expect(h.fetches).toHaveLength(1);
    h.clock.now += 61 * 60_000;
    await h.service.sync();
    expect(h.fetches).toHaveLength(2);
    h.service.stop();
  });

  it('meldet die aktuelle Zuordnung pro Sender', async () => {
    await h.service.refresh();
    expect(h.service.assignments()).toEqual({ a: 'Eins.de', b: 'Zwei.de', d: 'Eins.de' });
  });

  it('übersteht eine kaputte Cache-Datei', async () => {
    await writeFile(path.join(h.dir, 'epg-cache.json'), '{"byEpgId": [');
    const again = await harness(h.dir);
    expect(again.service.nowNext(T0)).toEqual({});
    expect(again.service.status().updatedAt).toBeNull();
  });
});
