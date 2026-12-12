import type { Channel, XmltvChannelInfo } from './types';

export interface EpgIndex {
  ids: Set<string>;
  byNoFeed: Map<string, string>;
  byNormId: Map<string, string>;
  byName: Map<string, string>;
}

const UMLAUTS: Record<string, string> = { ä: 'ae', ö: 'oe', ü: 'ue', ß: 'ss' };

function squash(value: string): string {
  return value
    .toLowerCase()
    .replace(/[äöüß]/g, (c) => UMLAUTS[c] ?? c)
    .replace(/[^a-z0-9]/g, '');
}

const withoutFeed = (id: string): string => id.replace(/@.*$/, '');

/** `3sat.de@SD` → `3sat`, `Das.Erste.de` → `daserste`. */
export function normalizeId(id: string): string {
  return squash(withoutFeed(id).replace(/\.[a-z]{2}$/i, ''));
}

/** `BR Fernsehen (1080p)` → `brfernsehen`; Klammerzusätze und das Wort „HD“ fallen weg. */
export function normalizeName(name: string): string {
  return squash(name.replace(/\([^)]*\)|\[[^\]]*\]/g, ' ').replace(/\bhd\b/gi, ' '));
}

function setFirst(map: Map<string, string>, key: string, id: string): void {
  if (key && !map.has(key)) map.set(key, id);
}

export function buildEpgIndex(channels: readonly XmltvChannelInfo[]): EpgIndex {
  const index: EpgIndex = { ids: new Set(), byNoFeed: new Map(), byNormId: new Map(), byName: new Map() };
  for (const ch of channels) {
    index.ids.add(ch.id);
    setFirst(index.byNoFeed, withoutFeed(ch.id), ch.id);
    setFirst(index.byNormId, normalizeId(ch.id), ch.id);
    for (const name of ch.names) setFirst(index.byName, normalizeName(name), ch.id);
  }
  return index;
}

/** Reihenfolge: manuelle Zuordnung → exakte tvg-id → tvg-id ohne Feed → normalisierte ID → normalisierter Name. */
export function matchEpgId(ch: Pick<Channel, 'tvgId' | 'tvgName' | 'name' | 'epgOverride'>, index: EpgIndex): string | null {
  if (ch.epgOverride) return ch.epgOverride;
  const tvgId = ch.tvgId.trim();
  if (tvgId) {
    if (index.ids.has(tvgId)) return tvgId;
    const byFeed = index.byNoFeed.get(withoutFeed(tvgId));
    if (byFeed) return byFeed;
    const byId = index.byNormId.get(normalizeId(tvgId));
    if (byId) return byId;
  }
  const name = normalizeName(ch.tvgName || ch.name);
  if (!name) return null;
  return index.byNormId.get(name) ?? index.byName.get(name) ?? null;
}
