import { isBareIpUrl } from './net';
import type { Channel, StreamVariant } from './types';

/** Höchstzahl an Ausweich-Adressen pro Sender, damit eine riesige Playlist channels.json nicht aufbläht. */
export const MAX_FALLBACKS = 10;

type StreamFields = Pick<Channel, 'url' | 'headers' | 'fallbacks'>;

/** Alle Adressen eines Senders in Playlist-Reihenfolge: Hauptadresse, dann Ausweich-Adressen. */
export function allStreams(channel: StreamFields): StreamVariant[] {
  return [{ url: channel.url, headers: channel.headers }, ...channel.fallbacks];
}

/** Abspielreihenfolge: die zuletzt funktionierende Adresse zuerst, die übrigen wie in der Playlist. */
export function playOrder(channel: StreamFields & Pick<Channel, 'preferredUrl'>): StreamVariant[] {
  const all = allStreams(channel);
  const index = channel.preferredUrl === null ? -1 : all.findIndex((v) => v.url === channel.preferredUrl);
  const preferred = all[index];
  if (index <= 0 || !preferred) return all;
  return [preferred, ...all.slice(0, index), ...all.slice(index + 1)];
}

/**
 * Bereinigt die Ausweich-Adressen eines Eintrags: ohne nackte IP-Adressen (wie beim Import der
 * Hauptadresse), ohne Doppelte und ohne die Hauptadresse selbst, höchstens MAX_FALLBACKS.
 */
export function cleanFallbacks(primaryUrl: string, fallbacks: readonly StreamVariant[]): StreamVariant[] {
  const seen = new Set([primaryUrl]);
  const out: StreamVariant[] = [];
  for (const v of fallbacks) {
    if (out.length >= MAX_FALLBACKS) break;
    if (seen.has(v.url) || isBareIpUrl(v.url)) continue;
    seen.add(v.url);
    out.push({ url: v.url, headers: { ...v.headers } });
  }
  return out;
}

/** Die gemerkte Adresse, solange sie noch zum Sender gehört und nicht die Hauptadresse ist; sonst null. */
export function validPreferredUrl(channel: StreamFields, url: string | null): string | null {
  if (url === null || url === channel.url) return null;
  return channel.fallbacks.some((v) => v.url === url) ? url : null;
}
