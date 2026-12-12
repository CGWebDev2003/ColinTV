import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { FetchFn } from '../playlist/fetch';
import { sniffImageType } from './sniff';

const MAX_BYTES = 2 * 1024 * 1024;
const MIME_BY_EXT: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  ico: 'image/x-icon',
  svg: 'image/svg+xml',
};

export interface CachedImage {
  body: Buffer;
  mime: string;
}

/** Lädt Sender-Logos einmalig herunter und hält sie in data/logos vor. */
export class LogoCache {
  private index: Map<string, string> | null = null;
  private readonly failed = new Set<string>();
  private readonly inflight = new Map<string, Promise<CachedImage | null>>();

  constructor(private readonly dir: string, private readonly fetchFn: FetchFn) {}

  async get(remote: string): Promise<CachedImage | null> {
    const key = createHash('sha1').update(remote).digest('hex');
    const index = await this.loadIndex();
    const ext = index.get(key);
    if (ext) {
      try {
        return { body: await readFile(path.join(this.dir, `${key}.${ext}`)), mime: MIME_BY_EXT[ext] ?? 'application/octet-stream' };
      } catch {
        index.delete(key);
      }
    }
    if (this.failed.has(key)) return null;
    const running = this.inflight.get(key);
    if (running) return running;
    const job = this.download(key, remote).finally(() => this.inflight.delete(key));
    this.inflight.set(key, job);
    return job;
  }

  private async loadIndex(): Promise<Map<string, string>> {
    if (this.index) return this.index;
    const index = new Map<string, string>();
    try {
      for (const name of await readdir(this.dir)) {
        const [key, ext] = name.split('.');
        if (key && ext && MIME_BY_EXT[ext]) index.set(key, ext);
      }
    } catch {
      // Ordner existiert noch nicht.
    }
    this.index = index;
    return index;
  }

  private async download(key: string, remote: string): Promise<CachedImage | null> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15_000);
    try {
      const res = await this.fetchFn(remote, { signal: controller.signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const body = Buffer.from(await res.arrayBuffer());
      if (body.length === 0 || body.length > MAX_BYTES) throw new Error('Größe');
      const type = sniffImageType(body);
      if (!type) throw new Error('Kein Bild');
      await mkdir(this.dir, { recursive: true });
      await writeFile(path.join(this.dir, `${key}.${type.ext}`), body);
      (await this.loadIndex()).set(key, type.ext);
      return { body, mime: type.mime };
    } catch {
      this.failed.add(key);
      return null;
    } finally {
      clearTimeout(timer);
    }
  }
}
