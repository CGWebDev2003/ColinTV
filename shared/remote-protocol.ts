// Protokoll zwischen ColinTV (Fernseher) und ColinTV Remote (Handy).
// Diese Datei ist in beiden Repositories gleich: ColinTV/shared/remote-protocol.ts und ColinTV-Remote/lib/protocol.ts.
// Wer sie ändert, ändert beide und erhöht bei inkompatiblen Änderungen PROTOCOL_VERSION.

export const PROTOCOL_VERSION = 1;

/** Name des WebRTC-Datenkanals, den das Handy öffnet. */
export const DATA_CHANNEL_LABEL = 'colintv';

/** Öffentliche STUN-Server für den Verbindungsaufbau (im selben WLAN reichen die lokalen Adressen). */
export const ICE_SERVERS: { urls: string[] }[] = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }];

/** Gültigkeit eines Kopplungscodes in Sekunden. */
export const PAIRING_TTL_SECONDS = 600;

/** Länge des Zahlencodes. */
export const PAIRING_CODE_LENGTH = 6;

/** Tasten der Fernbedienung. ColinTV löst sie wie echte Tastendrücke aus. */
export const REMOTE_KEYS = [
  'up',
  'down',
  'left',
  'right',
  'ok',
  'back',
  'channelUp',
  'channelDown',
  'previous',
  'volumeUp',
  'volumeDown',
  'mute',
  'fullscreen',
  'mini',
  'guide',
  'list',
  '0',
  '1',
  '2',
  '3',
  '4',
  '5',
  '6',
  '7',
  '8',
  '9',
] as const;

export type RemoteKey = (typeof REMOTE_KEYS)[number];

export type PairAuth = { kind: 'code'; code: string } | { kind: 'token'; token: string };

// ── Signalisierung: Nachrichten über die Briefkästen des Remote-Servers ──

/** Handy → Fernseher (Briefkasten des Fernsehers): Verbindungsangebot mit Antwort-Briefkasten. */
export interface SignalOffer {
  type: 'offer';
  id: string;
  from: string;
  sdp: string;
}

/** Fernseher → Handy (Antwort-Briefkasten). */
export interface SignalAnswer {
  type: 'answer';
  id: string;
  sdp: string;
}

/** Fernseher → Handy: Angebot abgelehnt (z. B. zu viele gleichzeitige Verbindungen). */
export interface SignalReject {
  type: 'reject';
  id: string;
  reason: 'busy' | 'invalid';
}

export type SignalMessage = SignalOffer | SignalAnswer | SignalReject;

// ── Datenkanal ──

export interface RemoteChannel {
  id: string;
  number: number;
  name: string;
  /** Logo-Adresse aus der Playlist (http/https) oder leer */
  logo: string;
}

export interface RemoteProgramme {
  title: string;
  start: number;
  stop: number;
}

export interface RemoteList {
  id: string;
  name: string;
}

export type TvView = 'tv' | 'guide' | 'settings';

export interface TvState {
  channel: RemoteChannel | null;
  now: RemoteProgramme | null;
  next: RemoteProgramme | null;
  /** 0 … 1 */
  volume: number;
  muted: boolean;
  view: TvView;
  fullscreen: boolean;
  mini: boolean;
  /** 'all' oder die ID einer Favoritenliste */
  listId: string;
  lists: RemoteList[];
}

/** Handy → Fernseher */
export type RemoteToTv =
  | { t: 'hello'; v: number; auth: PairAuth; device: string }
  | { t: 'key'; key: RemoteKey }
  | { t: 'play'; channelId: string }
  | { t: 'list'; listId: string }
  | { t: 'volume'; value: number }
  | { t: 'forget' }
  | { t: 'ping' };

/** Fernseher → Handy */
export type TvToRemote =
  | { t: 'welcome'; v: number; tv: string; deviceId: string; token: string | null }
  | { t: 'denied'; reason: DeniedReason }
  | { t: 'state'; state: TvState }
  | { t: 'channels'; listId: string; part: number; parts: number; channels: RemoteChannel[] }
  | { t: 'revoked' }
  | { t: 'pong' };

export type DeniedReason = 'code' | 'token' | 'version' | 'busy';

/** Sender pro channels-Nachricht: hält jede Nachricht deutlich unter der Größengrenze des Datenkanals. */
export const CHANNELS_PER_MESSAGE = 150;

// ── Prüfungen (beide Seiten vertrauen nur geprüften Nachrichten) ──

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isStr = (v: unknown, max = 4096): v is string => typeof v === 'string' && v.length <= max;
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isBool = (v: unknown): v is boolean => typeof v === 'boolean';

const BOX_ID = /^[A-Za-z0-9_-]{16,64}$/;
const CODE = new RegExp(`^[0-9]{${PAIRING_CODE_LENGTH}}$`);
const KEYS: ReadonlySet<string> = new Set(REMOTE_KEYS);

/** Briefkasten- und Raum-IDs: URL-sicher, 16–64 Zeichen. */
export function isBoxId(v: unknown): v is string {
  return typeof v === 'string' && BOX_ID.test(v);
}

export function isPairingCode(v: unknown): v is string {
  return typeof v === 'string' && CODE.test(v);
}

export function isRemoteKey(v: unknown): v is RemoteKey {
  return typeof v === 'string' && KEYS.has(v);
}

export function isPairAuth(v: unknown): v is PairAuth {
  if (!isObj(v)) return false;
  if (v.kind === 'code') return isPairingCode(v.code);
  if (v.kind === 'token') return isStr(v.token, 128) && v.token.length >= 16;
  return false;
}

const SDP_MAX = 12_000;

export function isSignalMessage(v: unknown): v is SignalMessage {
  if (!isObj(v) || !isStr(v.id, 64) || v.id === '') return false;
  switch (v.type) {
    case 'offer':
      return isBoxId(v.from) && isStr(v.sdp, SDP_MAX);
    case 'answer':
      return isStr(v.sdp, SDP_MAX);
    case 'reject':
      return v.reason === 'busy' || v.reason === 'invalid';
    default:
      return false;
  }
}

export function isRemoteToTv(v: unknown): v is RemoteToTv {
  if (!isObj(v)) return false;
  switch (v.t) {
    case 'hello':
      return isNum(v.v) && isPairAuth(v.auth) && isStr(v.device, 80);
    case 'key':
      return isRemoteKey(v.key);
    case 'play':
      return isStr(v.channelId, 512);
    case 'list':
      return isStr(v.listId, 512);
    case 'volume':
      return isNum(v.value) && v.value >= 0 && v.value <= 1;
    case 'forget':
    case 'ping':
      return true;
    default:
      return false;
  }
}

function isRemoteChannel(v: unknown): v is RemoteChannel {
  return isObj(v) && isStr(v.id, 512) && isNum(v.number) && isStr(v.name, 512) && isStr(v.logo, 2048);
}

function isProgrammeOrNull(v: unknown): v is RemoteProgramme | null {
  return v === null || (isObj(v) && isStr(v.title, 1024) && isNum(v.start) && isNum(v.stop));
}

function isTvState(v: unknown): v is TvState {
  return (
    isObj(v) &&
    (v.channel === null || isRemoteChannel(v.channel)) &&
    isProgrammeOrNull(v.now) &&
    isProgrammeOrNull(v.next) &&
    isNum(v.volume) &&
    isBool(v.muted) &&
    (v.view === 'tv' || v.view === 'guide' || v.view === 'settings') &&
    isBool(v.fullscreen) &&
    isBool(v.mini) &&
    isStr(v.listId, 512) &&
    Array.isArray(v.lists) &&
    v.lists.every((l) => isObj(l) && isStr(l.id, 512) && isStr(l.name, 512))
  );
}

export function isTvToRemote(v: unknown): v is TvToRemote {
  if (!isObj(v)) return false;
  switch (v.t) {
    case 'welcome':
      return isNum(v.v) && isStr(v.tv, 200) && isStr(v.deviceId, 64) && (v.token === null || isStr(v.token, 128));
    case 'denied':
      return v.reason === 'code' || v.reason === 'token' || v.reason === 'version' || v.reason === 'busy';
    case 'state':
      return isTvState(v.state);
    case 'channels':
      return isStr(v.listId, 512) && isNum(v.part) && isNum(v.parts) && Array.isArray(v.channels) && v.channels.every(isRemoteChannel);
    case 'revoked':
    case 'pong':
      return true;
    default:
      return false;
  }
}

/** Teilt eine Senderliste in Nachrichten auf (mindestens eine, auch bei leerer Liste). */
export function channelMessages(listId: string, channels: RemoteChannel[]): TvToRemote[] {
  const parts = Math.max(1, Math.ceil(channels.length / CHANNELS_PER_MESSAGE));
  return Array.from({ length: parts }, (_, part) => ({
    t: 'channels',
    listId,
    part,
    parts,
    channels: channels.slice(part * CHANNELS_PER_MESSAGE, (part + 1) * CHANNELS_PER_MESSAGE),
  }));
}

/** Kopplungsadresse für den QR-Code: Raum und Code stehen im Fragment und erreichen nie den Server. */
export function pairingUrl(base: string, room: string, code: string): string {
  return `${base.replace(/\/+$/, '')}/#pair=${room}.${code}`;
}

/** Liest Raum und Code aus dem Fragment einer Kopplungsadresse (`#pair=<raum>.<code>`). */
export function parsePairingHash(hash: string): { room: string; code: string } | null {
  const match = /^#?pair=([A-Za-z0-9_-]{16,64})\.([0-9]+)$/.exec(hash);
  if (!match) return null;
  const [, room, code] = match;
  return isBoxId(room) && isPairingCode(code) ? { room, code } : null;
}

/** „123456“ → „123 456“ */
export function formatPairingCode(code: string): string {
  return code.length === PAIRING_CODE_LENGTH ? `${code.slice(0, 3)} ${code.slice(3)}` : code;
}
