import type { AppStateFile, ChannelStatus, FavoriteList, HiddenReason, Settings, Source, StoredChannel, StreamHeaders, StreamVariant, WindowBounds } from './types';

export function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}
export const isString = (v: unknown): v is string => typeof v === 'string';
export const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
export const isBoolean = (v: unknown): v is boolean => typeof v === 'boolean';
export const isStringOrNull = (v: unknown): v is string | null => v === null || typeof v === 'string';

export function isArrayOf<T>(v: unknown, guard: (item: unknown) => item is T): v is T[] {
  return Array.isArray(v) && v.every((item) => guard(item));
}

const optionalString = (v: unknown): boolean => v === undefined || typeof v === 'string';

export function isStreamHeaders(v: unknown): v is StreamHeaders {
  return isRecord(v) && optionalString(v.referrer) && optionalString(v.userAgent);
}

export function isStreamVariant(v: unknown): v is StreamVariant {
  return isRecord(v) && isString(v.url) && isStreamHeaders(v.headers);
}

export function isChannelStatus(v: unknown): v is ChannelStatus {
  return v === 'unknown' || v === 'ok' || v === 'offline';
}

export function isHiddenReason(v: unknown): v is HiddenReason {
  return v === 'user' || v === 'ip';
}

/** Prüft einen Sender aus channels.json; fallbacks und preferredUrl dürfen fehlen (ältere Dateien). */
export function isStoredChannel(v: unknown): v is StoredChannel {
  return (
    isRecord(v) &&
    isString(v.id) &&
    isString(v.sourceId) &&
    isString(v.name) &&
    isString(v.tvgId) &&
    isString(v.tvgName) &&
    isString(v.logo) &&
    isString(v.group) &&
    isString(v.url) &&
    isStreamHeaders(v.headers) &&
    (v.fallbacks === undefined || isArrayOf(v.fallbacks, isStreamVariant)) &&
    (v.preferredUrl === undefined || isStringOrNull(v.preferredUrl)) &&
    isNumber(v.number) &&
    isBoolean(v.hidden) &&
    (v.hiddenReason === null || isHiddenReason(v.hiddenReason)) &&
    isChannelStatus(v.status) &&
    isStringOrNull(v.epgOverride)
  );
}

export function isSource(v: unknown): v is Source {
  return (
    isRecord(v) &&
    isString(v.id) &&
    isString(v.name) &&
    (v.kind === 'url' || v.kind === 'file') &&
    isString(v.location) &&
    isStringOrNull(v.lastLoadedAt) &&
    isStringOrNull(v.lastError)
  );
}

export function isFavoriteList(v: unknown): v is FavoriteList {
  return isRecord(v) && isString(v.id) && isString(v.name) && isArrayOf(v.channelIds, isString);
}

export function isSettings(v: unknown): v is Settings {
  return isRecord(v) && isString(v.epgUrl) && isNumber(v.osdSeconds) && (v.remoteUrl === undefined || isString(v.remoteUrl));
}

export function isWindowBounds(v: unknown): v is WindowBounds {
  return isRecord(v) && isNumber(v.x) && isNumber(v.y) && isNumber(v.width) && isNumber(v.height) && v.width > 0 && v.height > 0;
}

export function isAppState(v: unknown): v is AppStateFile {
  return (
    isRecord(v) &&
    isNumber(v.volume) &&
    isBoolean(v.muted) &&
    isStringOrNull(v.lastChannelId) &&
    isStringOrNull(v.previousChannelId) &&
    isString(v.activeListId) &&
    (v.sidebarCollapsed === undefined || isBoolean(v.sidebarCollapsed)) &&
    (v.miniBounds === undefined || isWindowBounds(v.miniBounds))
  );
}
