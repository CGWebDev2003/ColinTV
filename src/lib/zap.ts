import { ALL_CHANNELS } from '../../shared/defaults';
import type { Channel, FavoriteList } from '../../shared/types';

/** Sichtbare Sender der aktiven Liste: „Alle“ nach Senderplatz, Favoritenlisten in eigener Reihenfolge. */
export function visibleChannels(channels: readonly Channel[], favorites: readonly FavoriteList[], listId: string): Channel[] {
  const list = listId === ALL_CHANNELS ? undefined : favorites.find((f) => f.id === listId);
  if (!list) return channels.filter((c) => !c.hidden).sort((x, y) => x.number - y.number);
  const byId = new Map(channels.map((c) => [c.id, c]));
  return list.channelIds.map((id) => byId.get(id)).filter((c): c is Channel => c !== undefined && !c.hidden);
}

/** Nächster/vorheriger Sender mit Umlauf an den Enden. */
export function neighbour(list: readonly Channel[], currentId: string | null, delta: 1 | -1): Channel | null {
  if (list.length === 0) return null;
  const index = list.findIndex((c) => c.id === currentId);
  if (index < 0) return list[0] ?? null;
  return list[(index + delta + list.length) % list.length] ?? null;
}

/** Sichtbarer Sender auf Platz `n`, sonst null. */
export function byNumber(channels: readonly Channel[], n: number): Channel | null {
  return channels.find((c) => c.number === n && !c.hidden) ?? null;
}
