import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { checkStream, firstVariant, mapPool } from '../../scripts/fallback/probe';

let server: Server;
let base = '';
const seenHeaders: Record<string, string | undefined> = {};

const MEDIA = '#EXTM3U\n#EXT-X-TARGETDURATION:2\n#EXTINF:2,\nseg0.ts\n';

beforeAll(async () => {
  server = createServer((req, res) => {
    const url = req.url ?? '';
    seenHeaders[url] = req.headers.referer;
    const m3u8 = { 'content-type': 'application/vnd.apple.mpegurl' };
    if (url === '/media.m3u8') return res.writeHead(200, m3u8).end(MEDIA);
    if (url === '/master.m3u8') return res.writeHead(200, m3u8).end('#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=1\nlow/index.m3u8\n');
    if (url === '/low/index.m3u8') return res.writeHead(200, m3u8).end(MEDIA);
    if (url === '/broken-master.m3u8') return res.writeHead(200, m3u8).end('#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=1\nmissing.m3u8\n');
    if (url === '/plain.m3u8') return res.writeHead(200, { 'content-type': 'text/plain' }).end(MEDIA);
    if (url === '/html') return res.writeHead(200, { 'content-type': 'text/html' }).end('<html>Livestream</html>');
    if (url === '/clip.mp4') return res.writeHead(200, { 'content-type': 'video/mp4' }).end(Buffer.alloc(64));
    if (url === '/live.ts') return res.writeHead(200, { 'content-type': 'video/mp2t' }).end(Buffer.alloc(64));
    if (url === '/redirect') return res.writeHead(302, { location: '/master.m3u8' }).end();
    if (url === '/ref.m3u8') {
      if (req.headers.referer !== 'https://ref.example/') return res.writeHead(403).end();
      return res.writeHead(200, m3u8).end(MEDIA);
    }
    if (url === '/slow.m3u8') return void setTimeout(() => res.writeHead(200, m3u8).end(MEDIA), 1000);
    res.writeHead(404).end();
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => {
  server.closeAllConnections();
  server.close();
});

const check = (path: string, headers = {}, timeout = 3000) => checkStream(fetch, `${base}${path}`, headers, timeout);

describe('checkStream', () => {
  it('akzeptiert eine Media-Playlist', async () => {
    expect(await check('/media.m3u8')).toMatchObject({ ok: true, status: 200, reason: null });
  });

  it('prüft bei einer Master-Playlist auch die erste Variante (relativ aufgelöst)', async () => {
    expect((await check('/master.m3u8')).ok).toBe(true);
    expect(await check('/broken-master.m3u8')).toMatchObject({ ok: false, status: 404, reason: 'HTTP 404' });
  });

  it('folgt Weiterleitungen', async () => {
    expect((await check('/redirect')).ok).toBe(true);
  });

  it('erkennt Playlists auch ohne passenden Content-Type', async () => {
    expect((await check('/plain.m3u8')).ok).toBe(true);
  });

  it('lehnt Webseiten ab', async () => {
    expect(await check('/html')).toMatchObject({ ok: false, reason: 'Keine HLS-Playlist' });
  });

  it('akzeptiert direkte Mediendateien, aber kein rohes MPEG-TS', async () => {
    expect((await check('/clip.mp4')).ok).toBe(true);
    expect(await check('/live.ts')).toMatchObject({ ok: false, reason: 'MPEG-TS direkt wird nicht unterstützt' });
  });

  it('meldet HTTP-Fehler mit Status', async () => {
    expect(await check('/missing.m3u8')).toMatchObject({ ok: false, status: 404, reason: 'HTTP 404' });
  });

  it('sendet den Referer der Quelle', async () => {
    expect((await check('/ref.m3u8')).ok).toBe(false);
    expect((await check('/ref.m3u8', { referrer: 'https://ref.example/' })).ok).toBe(true);
    expect(seenHeaders['/ref.m3u8']).toBe('https://ref.example/');
  });

  it('bricht nach dem Zeitlimit ab', async () => {
    expect(await check('/slow.m3u8', {}, 100)).toMatchObject({ ok: false, status: null, reason: 'Zeitüberschreitung' });
  });

  it('meldet Netzwerkfehler', async () => {
    const result = await checkStream(fetch, 'http://127.0.0.1:1/none.m3u8', {}, 2000);
    expect(result).toMatchObject({ ok: false, status: null, reason: 'Netzwerkfehler' });
  });
});

describe('firstVariant', () => {
  it('löst relative und absolute Varianten auf', () => {
    expect(firstVariant('#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=1\n\nhd/index.m3u8', 'https://a.example/live/master.m3u8')).toBe('https://a.example/live/hd/index.m3u8');
    expect(firstVariant('#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=1\nhttps://b.example/x.m3u8', 'https://a.example/')).toBe('https://b.example/x.m3u8');
    expect(firstVariant(MEDIA, 'https://a.example/')).toBeNull();
  });
});

describe('mapPool', () => {
  it('begrenzt die Zahl gleichzeitiger Aufgaben und bearbeitet alle Einträge', async () => {
    let running = 0;
    let peak = 0;
    const done: number[] = [];
    await mapPool([1, 2, 3, 4, 5, 6, 7], 3, async (n) => {
      running++;
      peak = Math.max(peak, running);
      await new Promise((r) => setTimeout(r, 5));
      done.push(n);
      running--;
    });
    expect(peak).toBe(3);
    expect(done.sort()).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });
});
