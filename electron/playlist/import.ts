import { createHash } from 'node:crypto';
import { isBareIpUrl } from '../../shared/net';
import { renumber } from '../../shared/numbering';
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

/**
 * Führt eine frisch geladene Playlist mit dem bestehenden Senderbestand zusammen.
 * Bestehende Sender behalten Platz, Sichtbarkeit, Status und EPG-Zuordnung; neue werden
 * hinten angehängt, neue Einträge mit nackter IP-Adresse ausgeblendet und ganz ans Ende gestellt.
 */
export function mergeChannels(existing: readonly Channel[], sourceId: string, entries: readonly M3uEntry[]): MergeResult {
  const byId = new Map(existing.filter((c) => c.sourceId === sourceId).map((c) => [c.id, c]));
  const seen = new Map<string, number>();
  const kept: Channel[] = [];
  const fresh: Channel[] = [];
  const freshHidden: Channel[] = [];

  for (const e of entries) {
    const id = channelId(sourceId, e, seen);
    const streamData = {
      name: e.name,
      tvgId: e.tvgId,
      tvgName: e.tvgName,
      logo: e.tvgLogo,
      group: e.groupTitle,
      url: e.url,
      headers: e.headers,
    };
    const prev = byId.get(id);
    if (prev) {
      kept.push({ ...prev, ...streamData });
      byId.delete(id);
      continue;
    }
    const hide = isBareIpUrl(e.url);
    const ch: Channel = {
      id,
      sourceId,
      ...streamData,
      number: 0,
      hidden: hide,
      hiddenReason: hide ? 'ip' : null,
      status: 'unknown',
      epgOverride: null,
    };
    (hide ? freshHidden : fresh).push(ch);
  }

  const removed = byId.size;
  const others = existing.filter((c) => c.sourceId !== sourceId);
  const base = renumber([...others, ...kept]);
  let next = base.length;
  const appended = [...fresh, ...freshHidden].map((c) => ({ ...c, number: ++next }));
  return { channels: [...base, ...appended], added: appended.length, removed };
}
