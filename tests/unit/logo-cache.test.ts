import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { LogoCache } from '../../electron/logos/cache';

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
let server: Server;
let base = '';
let hits = 0;
let dir = '';

beforeAll(async () => {
  dir = await mkdtemp(path.join(tmpdir(), 'colintv-logos-'));
  server = createServer((req, res) => {
    hits++;
    if (req.url === '/logo.png') res.end(PNG);
    else if (req.url === '/page.html') res.end('<!doctype html><html></html>');
    else {
      res.writeHead(404);
      res.end();
    }
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(async () => {
  server.close();
  await rm(dir, { recursive: true, force: true });
});

describe('LogoCache', () => {
  it('downloads once and serves later requests from disk', async () => {
    const cache = new LogoCache(dir, fetch);
    const first = await cache.get(`${base}/logo.png`);
    expect(first).toEqual({ body: PNG, mime: 'image/png' });
    const before = hits;
    const fresh = new LogoCache(dir, fetch);
    expect(await fresh.get(`${base}/logo.png`)).toEqual({ body: PNG, mime: 'image/png' });
    expect(hits).toBe(before);
    expect((await readdir(dir)).some((n) => n.endsWith('.png'))).toBe(true);
  });

  it('refuses non-image responses and remembers failures', async () => {
    const cache = new LogoCache(dir, fetch);
    expect(await cache.get(`${base}/page.html`)).toBeNull();
    const before = hits;
    expect(await cache.get(`${base}/page.html`)).toBeNull();
    expect(hits).toBe(before);
  });

  it('returns null for missing logos', async () => {
    expect(await new LogoCache(dir, fetch).get(`${base}/missing.png`)).toBeNull();
  });
});
