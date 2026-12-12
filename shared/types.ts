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
  /** Adresse der Fernbedienungs-App (ColinTV Remote); fehlt in älteren settings.json = Standardadresse */
  remoteUrl?: string;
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

/** Ein gekoppeltes Handy (ohne Geheimnis: der Token steht nur als Hash in remote.json). */
export interface RemoteDevice {
  id: string;
  name: string;
  pairedAt: string;
  lastSeenAt: string | null;
}

/** QR-Code als SVG-Pfad in Modulen, Kantenlänge `size` (ohne Rand). */
export interface QrCodeData {
  size: number;
  path: string;
}

/** Laufende Kopplung: Zahlencode, Kopplungs-QR-Code und QR-Code der Fernbedienungs-App selbst. */
export interface RemotePairing {
  code: string;
  url: string;
  qr: QrCodeData;
  /** Adresse der Fernbedienungs-App ohne Kopplungsdaten, zum Öffnen und Installieren auf dem Handy */
  appUrl: string;
  appQr: QrCodeData;
  /** Ablaufzeit in ms seit 1970 (Uhr des Rechners) */
  expiresAt: number;
}

export interface RemoteStatus {
  /** Eingestellte Adresse der Fernbedienungs-App */
  serverUrl: string;
  devices: RemoteDevice[];
  /** IDs der Handys mit offener Verbindung */
  connected: string[];
  pairing: RemotePairing | null;
  /** Zuletzt erfolgreich gekoppeltes Handy (für die Erfolgsmeldung im Dialog) */
  lastPaired: { deviceId: string; name: string; at: number } | null;
  /** Letzter Fehler bei der Verbindung zum Fernbedienungs-Server */
  error: string | null;
}

/** Verbindungsangebot eines Handys, vom Main-Prozess aus dem Briefkasten geholt. */
export interface RemoteOffer {
  id: string;
  from: string;
  sdp: string;
}

export type RemoteAuthResult = { ok: true; deviceId: string; token: string | null; tv: string } | { ok: false; reason: 'code' | 'token' };

export interface Snapshot {
  channels: Channel[];
  sources: Source[];
  favorites: FavoriteList[];
  settings: Settings;
  state: AppStateFile;
  epg: EpgStatus;
  remote: RemoteStatus;
  dataDir: string;
  version: string;
}
