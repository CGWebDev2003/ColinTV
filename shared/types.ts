// Gemeinsame Datentypen für Main-Prozess, Preload und Renderer.

export interface StreamHeaders {
  referrer?: string;
  userAgent?: string;
}

/** Eine Stream-Adresse mit den Headern, die ihr Server erwartet. */
export interface StreamVariant {
  url: string;
  headers: StreamHeaders;
}

export interface M3uEntry {
  name: string;
  url: string;
  tvgId: string;
  tvgName: string;
  tvgLogo: string;
  groupTitle: string;
  headers: StreamHeaders;
  /** Ausweich-Adressen aus #COLINTV-FALLBACK-Zeilen, in Rangfolge */
  fallbacks: StreamVariant[];
}

export interface Source {
  id: string;
  name: string;
  kind: 'url' | 'file';
  location: string;
  lastLoadedAt: string | null;
  lastError: string | null;
}

export type ChannelStatus = 'unknown' | 'ok' | 'offline';

export type HiddenReason = 'user' | 'ip';

export interface Channel {
  id: string;
  sourceId: string;
  name: string;
  tvgId: string;
  tvgName: string;
  logo: string;
  group: string;
  url: string;
  headers: StreamHeaders;
  /** Ausweich-Adressen in Rangfolge; der Player wechselt dorthin, wenn die Hauptadresse ausfällt. */
  fallbacks: StreamVariant[];
  /** Adresse, die zuletzt lief, wenn es nicht die Hauptadresse war; wird beim nächsten Start zuerst versucht. */
  preferredUrl: string | null;
  /** Senderplatz, eindeutig, 1..n */
  number: number;
  hidden: boolean;
  hiddenReason: HiddenReason | null;
  status: ChannelStatus;
  /** Manuelle EPG-Zuordnung (XMLTV-Kanal-ID); null = automatisch */
  epgOverride: string | null;
}

/** Sender, wie er in channels.json steht: Dateien vor Version 1.1 kennen fallbacks und preferredUrl noch nicht. */
export type StoredChannel = Omit<Channel, 'fallbacks' | 'preferredUrl'> & Partial<Pick<Channel, 'fallbacks' | 'preferredUrl'>>;

export interface FavoriteList {
  id: string;
  name: string;
  channelIds: string[];
}

export interface Settings {
  epgUrl: string;
  osdSeconds: number;
}

export interface AppStateFile {
  volume: number;
  muted: boolean;
  lastChannelId: string | null;
  previousChannelId: string | null;
  /** 'all' oder FavoriteList.id */
  activeListId: string;
  /** Senderliste eingeklappt (außerhalb des Vollbilds); fehlt in älteren state.json = ausgeklappt */
  sidebarCollapsed?: boolean;
  /** Zuletzt genutzte Position und Größe des Miniplayers (Fensterbounds); fehlt = Standardplatz */
  miniBounds?: WindowBounds;
}

/** Position und Größe eines Fensters in Bildschirmkoordinaten (DIP). */
export interface WindowBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Programme {
  start: number;
  stop: number;
  title: string;
  subTitle: string;
  desc: string;
  category: string;
  episode: string;
  icon: string;
}

export interface NowNext {
  now: Programme | null;
  next: Programme | null;
}

export interface EpgStatus {
  state: 'idle' | 'loading' | 'error';
  updatedAt: string | null;
  error: string | null;
  matched: number;
  total: number;
}

export interface XmltvChannelInfo {
  id: string;
  names: string[];
}

export interface ImportResult {
  ok: boolean;
  added: number;
  removed: number;
  error: string | null;
}

export interface Snapshot {
  channels: Channel[];
  sources: Source[];
  favorites: FavoriteList[];
  settings: Settings;
  state: AppStateFile;
  epg: EpgStatus;
  dataDir: string;
  version: string;
}
