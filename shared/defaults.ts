import type { AppStateFile, Settings } from './types';

export const DEFAULT_PLAYLIST_URL = 'https://iptv-org.github.io/iptv/countries/de.m3u';
export const DEFAULT_PLAYLIST_NAME = 'iptv-org Deutschland';
export const DEFAULT_EPG_URL = 'https://iptv-epg.org/files/epg-de.xml.gz';
export const ALL_CHANNELS = 'all';
/** Standardadresse der Fernbedienungs-App (ColinTV Remote, PWA); in Einstellungen › Fernbedienung änderbar. */
export const DEFAULT_REMOTE_URL = 'https://colin-tv-remote.vercel.app';

export const DEFAULT_SETTINGS: Settings = {
  epgUrl: DEFAULT_EPG_URL,
  osdSeconds: 4,
};

export const DEFAULT_STATE: AppStateFile = {
  volume: 0.8,
  muted: false,
  lastChannelId: null,
  previousChannelId: null,
  activeListId: ALL_CHANNELS,
  sidebarCollapsed: false,
};
