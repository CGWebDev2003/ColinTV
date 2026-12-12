import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { resolveDataDir } from '../../electron/paths';
import { JsonStore } from '../../electron/store';

interface Doc {
  count: number;
}
const isDoc = (v: unknown): v is Doc =>
  typeof v === 'object' && v !== null && 'count' in v && typeof v.count === 'number';

describe('resolveDataDir', () => {
  it('prefers COLINTV_DATA_DIR', () => {
    expect(resolveDataDir({ COLINTV_DATA_DIR: '/t', PORTABLE_EXECUTABLE_DIR: '/p' }, '/u')).toBe('/t');
  });
  it('uses data/ next to the portable exe', () => {
    expect(resolveDataDir({ PORTABLE_EXECUTABLE_DIR: '/p' }, '/u')).toBe(path.join('/p', 'data'));
  });
  it('uses data/ next to the AppImage', () => {
    expect(resolveDataDir({ APPIMAGE: '/home/nutzer/Apps/ColinTV-1.1.0-x86_64.AppImage' }, '/u')).toBe(path.join('/home/nutzer/Apps', 'data'));
  });
  it('falls back to userData/data', () => {
    expect(resolveDataDir({}, '/u')).toBe(path.join('/u', 'data'));
  });
});

describe('JsonStore', () => {
  let dir: string;
  let file: string;
  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), 'colintv-store-'));
    file = path.join(dir, 'doc.json');
  });
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it('returns defaults when the file is missing', async () => {
    const store = new JsonStore<Doc>(file, () => ({ count: 1 }), isDoc);
    expect(await store.load()).toEqual({ count: 1 });
  });

  it('moves corrupt JSON aside and returns defaults', async () => {
    await writeFile(file, '{"count": 4', 'utf8');
    const store = new JsonStore<Doc>(file, () => ({ count: 1 }), isDoc);
    expect(await store.load()).toEqual({ count: 1 });
    const names = await readdir(dir);
    expect(names.some((n) => n.startsWith('doc.json.corrupt-'))).toBe(true);
    expect(names).not.toContain('doc.json');
  });

  it('returns defaults when validation fails', async () => {
    await writeFile(file, '{"count": "viele"}', 'utf8');
    const store = new JsonStore<Doc>(file, () => ({ count: 1 }), isDoc);
    expect(await store.load()).toEqual({ count: 1 });
  });

  it('round-trips saved values', async () => {
    const store = new JsonStore<Doc>(file, () => ({ count: 1 }), isDoc);
    await store.save({ count: 7 });
    expect(await new JsonStore<Doc>(file, () => ({ count: 1 }), isDoc).load()).toEqual({ count: 7 });
  });

  it('ends with the last value and valid JSON after concurrent saves', async () => {
    const store = new JsonStore<Doc>(file, () => ({ count: 0 }), isDoc);
    await Promise.all(Array.from({ length: 25 }, (_, i) => store.save({ count: i })));
    expect(JSON.parse(await readFile(file, 'utf8'))).toEqual({ count: 24 });
    expect((await readdir(dir)).filter((n) => n.includes('.tmp'))).toEqual([]);
  });

  it('creates the data directory when missing', async () => {
    const nested = path.join(dir, 'a', 'b', 'doc.json');
    const store = new JsonStore<Doc>(nested, () => ({ count: 0 }), isDoc);
    await store.save({ count: 3 });
    expect(JSON.parse(await readFile(nested, 'utf8'))).toEqual({ count: 3 });
  });
});

describe('ensureWritableDataDir', () => {
  it('uses the preferred directory when writable', async () => {
    const { ensureWritableDataDir } = await import('../../electron/paths');
    const base = await mkdtemp(path.join(tmpdir(), 'colintv-dd-'));
    const preferred = path.join(base, 'data');
    expect(await ensureWritableDataDir(preferred, path.join(base, 'fallback'))).toBe(preferred);
    await rm(base, { recursive: true, force: true });
  });

  it('falls back when the preferred directory cannot be created', async () => {
    const { ensureWritableDataDir } = await import('../../electron/paths');
    const base = await mkdtemp(path.join(tmpdir(), 'colintv-dd-'));
    await writeFile(path.join(base, 'blocker'), 'x');
    const fallback = path.join(base, 'fallback');
    expect(await ensureWritableDataDir(path.join(base, 'blocker', 'data'), fallback)).toBe(fallback);
    await rm(base, { recursive: true, force: true });
  });
});
