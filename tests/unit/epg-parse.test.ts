import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import { gzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { maybeGunzip, parseXmltv } from '../../electron/epg/parse';

const fixture = path.join(import.meta.dirname, 'fixtures', 'sample.xml');
const from = Date.UTC(2026, 11, 11, 7, 0, 0);
const to = Date.UTC(2026, 11, 12, 0, 0, 0);
const wantAll = (): Set<string> => new Set(['3sat.de', 'BRFernsehen.de']);

async function sample(): Promise<string> {
  return (await readFile(fixture, 'utf8')).replace('LONG_DESC', 'x'.repeat(3000));
}

function chunked(data: string | Buffer, size = 64): Readable {
  const buf = Buffer.from(data);
  const parts: Buffer[] = [];
  for (let i = 0; i < buf.length; i += size) parts.push(buf.subarray(i, i + size));
  return Readable.from(parts);
}

describe('parseXmltv', () => {
  it('liest Sender mit mehreren display-names', async () => {
    const { channels } = await parseXmltv(chunked(await sample()), { wanted: wantAll, from, to });
    expect(channels).toEqual([
      { id: '3sat.de', names: ['3sat', '3sat HD'] },
      { id: 'BRFernsehen.de', names: ['BR Fernsehen'] },
      { id: 'Other.de', names: ['Other'] },
    ]);
  });

  it('übergibt die Senderliste an wanted und liefert nur gewünschte Sender', async () => {
    let seen: string[] = [];
    const { programmes } = await parseXmltv(chunked(await sample()), {
      wanted: (chs) => {
        seen = chs.map((c) => c.id);
        return wantAll();
      },
      from,
      to,
    });
    expect(seen).toEqual(['3sat.de', 'BRFernsehen.de', 'Other.de']);
    expect([...programmes.keys()].sort()).toEqual(['3sat.de', 'BRFernsehen.de']);
  });

  it('dekodiert Entities, bevorzugt deutsche Titel und liest Details', async () => {
    const { programmes } = await parseXmltv(chunked(await sample()), { wanted: wantAll, from, to });
    const kunst = programmes.get('3sat.de')?.[0];
    expect(kunst).toEqual({
      start: Date.UTC(2026, 11, 11, 8, 0, 0),
      stop: Date.UTC(2026, 11, 11, 9, 0, 0),
      title: 'Kultur & Kunst',
      subTitle: 'Folge "Eins"',
      desc: 'Eine Sendung über Kunst.',
      category: 'Kultur',
      episode: 'S1 E5',
      icon: 'https://example.org/kunst.jpg',
    });
  });

  it('filtert auf das Zeitfenster und sortiert nach Start', async () => {
    const { programmes } = await parseXmltv(chunked(await sample()), { wanted: wantAll, from, to });
    expect(programmes.get('3sat.de')?.map((p) => p.title)).toEqual(['Kultur & Kunst', 'Ohne Ende 1', 'Ohne Ende 2']);
    expect(programmes.get('BRFernsehen.de')?.map((p) => p.title)).toEqual(['Rundschau']);
  });

  it('ergänzt fehlendes Ende mit dem nächsten Start bzw. +60 Minuten', async () => {
    const { programmes } = await parseXmltv(chunked(await sample()), { wanted: wantAll, from, to });
    const [, eins, zwei] = programmes.get('3sat.de') ?? [];
    expect(eins?.stop).toBe(Date.UTC(2026, 11, 11, 9, 30, 0));
    expect(eins?.episode).toBe('S02 E03');
    expect(zwei?.stop).toBe(Date.UTC(2026, 11, 11, 10, 30, 0));
  });

  it('kürzt lange Beschreibungen auf 1200 Zeichen', async () => {
    const { programmes } = await parseXmltv(chunked(await sample()), { wanted: wantAll, from, to });
    const desc = programmes.get('BRFernsehen.de')?.[0]?.desc ?? '';
    expect(desc.length).toBeLessThanOrEqual(1200);
    expect(desc.length).toBeGreaterThan(1100);
    expect(desc.endsWith('…')).toBe(true);
  });

  it('liest gzip-komprimierte Eingaben über maybeGunzip', async () => {
    const { programmes } = await parseXmltv(maybeGunzip(chunked(gzipSync(await sample()))), { wanted: wantAll, from, to });
    expect(programmes.get('3sat.de')?.length).toBe(3);
  });

  it('reicht unkomprimierte Eingaben durch maybeGunzip unverändert durch', async () => {
    const { channels } = await parseXmltv(maybeGunzip(chunked(await sample())), { wanted: wantAll, from, to });
    expect(channels).toHaveLength(3);
  });

  it('lehnt einen abgebrochenen gzip-Stream ab', async () => {
    const gz = gzipSync(await sample());
    await expect(parseXmltv(maybeGunzip(chunked(gz.subarray(0, Math.floor(gz.length / 2)))), { wanted: wantAll, from, to })).rejects.toThrow('beschädigt oder unvollständig');
  });

  it('lehnt eine abgeschnittene XML-Datei ab', async () => {
    const xml = await sample();
    await expect(parseXmltv(chunked(xml.slice(0, xml.length / 2)), { wanted: wantAll, from, to })).rejects.toThrow('unvollständig');
  });

  it('lehnt HTML statt XMLTV ab', async () => {
    await expect(parseXmltv(chunked('<!doctype html><html><body>Not found</body></html>'), { wanted: wantAll, from, to })).rejects.toThrow('Keine gültige XMLTV-Datei');
  });
});
