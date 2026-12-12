import { createHash } from 'node:crypto';
import { normalizeName } from '../../shared/epg-match';
import { isBareIpUrl } from '../../shared/net';
import { renumber } from '../../shared/numbering';
import { cleanFallbacks, validPreferredUrl } from '../../shared/streams';
import type { Channel, M3uEntry } from '../../shared/types';

/** Stabile Sender-ID aus Quelle, tvg-id und Name; Duplikate erhalten -2, -3, … */
export function channelId(sourceId: string, e: M3uEntry, seen: Map<string, number>): string {
  const base = createHash('sha1').update(`${sourceId}|${e.tvgId}|${e.name}`).digest('hex').slice(0, 16);
  const count = (seen.get(base) ?? 0) + 1;
  seen.set(base, count);
  return count === 1 ? base : `${base}-${count}`;
}

export interface MergeResult {
  channels: Channel[];
  added: number;
  removed: number;
}

type Identity = Pick<Channel, 'tvgId' | 'url' | 'name'>;

/** Merkmale, an denen ein umbenannter Eintrag wiedererkannt wird – in dieser Reihenfolge. */
const PAIRING_KEYS: ((x: Identity) => string)[] = [(x) => x.tvgId, (x) => x.url, (x) => normalizeName(x.name)];

function countBy<T>(items: readonly T[], key: (item: T) => string): Map<string, number> {
  const counts = new Map<string, number>();
  for (const item of items) {
    const k = key(item);
    if (k) counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  return counts;
}

/**
 * Führt eine frisch geladene Playlist mit dem bestehenden Senderbestand zusammen.
 * Bestehende Sender behalten ID, Platz, Sichtbarkeit, Status und EPG-Zuordnung – auch wenn die
 * Quelle sie umbenennt (z. B. „(720p)“ → „(1080p)“): Nach der exakten ID werden übrige Einträge
 * über eine eindeutige tvg-id, Stream-Adresse oder den bereinigten Namen wiedererkannt.
 * Neue Sender werden hinten angehängt, neue Einträge mit nackter IP-Adresse ausgeblendet und ganz ans Ende gestellt.
 * Ausweich-Adressen werden übernommen (siehe cleanFallbacks); eine gemerkte Adresse bleibt nur, solange sie noch dazugehört.
 */
export function mergeChannels(existing: readonly Channel[], sourceId: string, entries: readonly M3uEntry[]): MergeResult {
  const byId = new Map(existing.filter((c) => c.sourceId === sourceId).map((c) => [c.id, c]));
  const seen = new Map<string, number>();
  const kept: Channel[] = [];
  let pending: { id: string; data: Omit<Channel, 'id' | 'sourceId' | 'number' | 'hidden' | 'hiddenReason' | 'status' | 'epgOverride' | 'preferredUrl'> }[] = [];
  const update = (prev: Channel, data: (typeof pending)[number]['data']): Channel => {
    const next = { ...prev, ...data };
    return { ...next, preferredUrl: validPreferredUrl(next, prev.preferredUrl) };
  };

  for (const e of entries) {
    const id = channelId(sourceId, e, seen);
    const data = { name: e.name, tvgId: e.tvgId, tvgName: e.tvgName, logo: e.tvgLogo, group: e.groupTitle, url: e.url, headers: e.headers, fallbacks: cleanFallbacks(e.url, e.fallbacks) };
    const prev = byId.get(id);
    if (prev) {
      kept.push(update(prev, data));
      byId.delete(id);
    } else {
      pending.push({ id, data });
    }
  }

  // Umbenannte Einträge: nur eindeutige Paare (je Merkmal genau ein alter und ein neuer Kandidat).
  for (const key of PAIRING_KEYS) {
    if (pending.length === 0 || byId.size === 0) break;
    const oldCounts = countBy([...byId.values()], key);
    const newCounts = countBy(pending.map((p) => p.data), key);
    const oldByKey = new Map([...byId.values()].map((c) => [key(c), c]));
    pending = pending.filter((p) => {
      const k = key(p.data);
      const prev = oldByKey.get(k);
      if (!k || !prev || oldCounts.get(k) !== 1 || newCounts.get(k) !== 1) return true;
      kept.push(update(prev, p.data));
      byId.delete(prev.id);
      return false;
    });
  }

  const fresh: Channel[] = [];
  const freshHidden: Channel[] = [];
  for (const { id, data } of pending) {
    const hide = isBareIpUrl(data.url);
    const ch: Channel = { id, sourceId, ...data, preferredUrl: null, number: 0, hidden: hide, hiddenReason: hide ? 'ip' : null, status: 'unknown', epgOverride: null };
    (hide ? freshHidden : fresh).push(ch);
  }

  const removed = byId.size;
  const others = existing.filter((c) => c.sourceId !== sourceId);
  const base = renumber([...others, ...kept]);
  let next = base.length;
  const appended = [...fresh, ...freshHidden].map((c) => ({ ...c, number: ++next }));
  return { channels: [...base, ...appended], added: appended.length, removed };
}
