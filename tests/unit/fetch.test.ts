import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { createFetchStream, createFetchText } from '../../electron/playlist/fetch';

let server: Server;
let base = '';

beforeAll(async () => {
  server = createServer((req, res) => {
    if (req.url === '/ok.m3u') {
      res.writeHead(200, { 'content-type': 'audio/x-mpegurl' });
      res.end('#EXTM3U\n#EXTINF:-1,A\nhttps://a.example/a.m3u8\n');
    } else if (req.url === '/half') {
      res.writeHead(200, { 'content-length': '100000' });
      res.write('x'.repeat(1000));
      setTimeout(() => res.destroy(), 50);
    } else if (req.url === '/slow') {
      setTimeout(() => res.end('#EXTM3U'), 2000);
    } else {
      res.writeHead(404);
      res.end('nope');
    }
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => {
  server.closeAllConnections();
  server.close();
});

describe('fetchText', () => {
  const fetchText = createFetchText(fetch);

  it('returns the body on success', async () => {
    expect(await fetchText(`${base}/ok.m3u`)).toContain('#EXTINF');
  });

  it('reports HTTP errors in German', async () => {
    await expect(fetchText(`${base}/missing`)).rejects.toThrow('Download fehlgeschlagen (HTTP 404)');
  });

  it('times out', async () => {
    await expect(fetchText(`${base}/slow`, 200)).rejects.toThrow('Zeitüberschreitung beim Download');
  });

  it('reports network errors', async () => {
    await expect(fetchText('http://127.0.0.1:1/x')).rejects.toThrow('Download fehlgeschlagen (Netzwerkfehler)');
  });

  it('rejects unsupported URL schemes', async () => {
    await expect(fetchText('ftp://example.org/x.m3u')).rejects.toThrow('Nur http- und https-Adressen');
  });
});

describe('fetchStream', () => {
  const fetchStream = createFetchStream(fetch);

  async function drain(url: string): Promise<number> {
    let n = 0;
    for await (const chunk of await fetchStream(url)) n += chunk.length;
    return n;
  }

  it('liefert den Inhalt als Byte-Stream', async () => {
    expect(await drain(`${base}/ok.m3u`)).toBeGreaterThan(10);
  });

  it('meldet HTTP-Fehler auf Deutsch', async () => {
    await expect(drain(`${base}/missing`)).rejects.toThrow('Download fehlgeschlagen (HTTP 404)');
  });

  it('meldet einen Abbruch mitten im Download', async () => {
    await expect(drain(`${base}/half`)).rejects.toThrow('Download fehlgeschlagen (Verbindung abgebrochen)');
  });

  it('lehnt andere Protokolle ab', async () => {
    await expect(drain('file:///etc/passwd')).rejects.toThrow('Nur http- und https-Adressen werden unterstützt');
  });
});
