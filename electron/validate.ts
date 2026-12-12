import { isBoolean, isChannelStatus, isNumber, isRecord, isString, isStringOrNull } from '../shared/guards';
import type { AppStateFile, ChannelStatus, Settings } from '../shared/types';

// Eingaben aus dem Renderer werden im Main-Prozess immer geprüft.

export function str(v: unknown, max = 4096): string {
  if (!isString(v) || v.length > max) throw new Error('Ungültige Eingabe');
  return v;
}

export function num(v: unknown): number {
  if (!isNumber(v)) throw new Error('Ungültige Eingabe');
  return v;
}

export function bool(v: unknown): boolean {
  if (!isBoolean(v)) throw new Error('Ungültige Eingabe');
  return v;
}

export function strOrNull(v: unknown): string | null {
  if (!isStringOrNull(v)) throw new Error('Ungültige Eingabe');
  return v;
}

export function status(v: unknown): ChannelStatus {
  if (!isChannelStatus(v)) throw new Error('Ungültige Eingabe');
  return v;
}

export function httpUrl(v: unknown): string {
  const s = str(v).trim();
  let u: URL;
  try {
    u = new URL(s);
  } catch {
    throw new Error('Bitte eine gültige Adresse eingeben (http:// oder https://)');
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new Error('Nur http- und https-Adressen werden unterstützt');
  return s;
}

export function statePatch(v: unknown): Partial<AppStateFile> {
  if (!isRecord(v)) throw new Error('Ungültige Eingabe');
  const out: Partial<AppStateFile> = {};
  if (v.volume !== undefined) out.volume = num(v.volume);
  if (v.muted !== undefined) out.muted = bool(v.muted);
  if (v.lastChannelId !== undefined) out.lastChannelId = strOrNull(v.lastChannelId);
  if (v.previousChannelId !== undefined) out.previousChannelId = strOrNull(v.previousChannelId);
  if (v.activeListId !== undefined) out.activeListId = str(v.activeListId);
  if (v.sidebarCollapsed !== undefined) out.sidebarCollapsed = bool(v.sidebarCollapsed);
  return out;
}

export function settingsPatch(v: unknown): Partial<Settings> {
  if (!isRecord(v)) throw new Error('Ungültige Eingabe');
  const out: Partial<Settings> = {};
  if (v.epgUrl !== undefined) out.epgUrl = httpUrl(v.epgUrl);
  if (v.osdSeconds !== undefined) out.osdSeconds = Math.min(Math.max(Math.round(num(v.osdSeconds)), 1), 15);
  if (v.remoteUrl !== undefined) out.remoteUrl = httpUrl(v.remoteUrl).replace(/\/+$/, '');
  return out;
}
