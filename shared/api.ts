import type { PairAuth, RemoteKey } from './remote-protocol';
import type { AppStateFile, ChannelStatus, FavoriteList, ImportResult, NowNext, Programme, RemoteAuthResult, RemoteOffer, RemotePairing, Settings, Snapshot, XmltvChannelInfo } from './types';

/** Die einzige Schnittstelle des Renderers zum Main-Prozess (window.colintv). */
export interface ColinApi {
  getSnapshot(): Promise<Snapshot>;
  onSnapshot(cb: (snapshot: Snapshot) => void): () => void;
  sources: {
    addUrl(url: string, name: string): Promise<ImportResult>;
    addFile(): Promise<ImportResult | null>;
    reload(id: string): Promise<ImportResult>;
    remove(id: string): Promise<void>;
  };
  channels: {
    move(id: string, position: number): Promise<void>;
    setHidden(id: string, hidden: boolean): Promise<void>;
    setStatus(id: string, status: ChannelStatus): Promise<void>;
    /** Meldet die Adresse, die gerade läuft: Der Sender gilt als erreichbar, eine Ausweich-Adresse wird für den nächsten Start gemerkt. */
    markPlaying(id: string, url: string): Promise<void>;
    setEpgOverride(id: string, epgId: string | null): Promise<void>;
  };
  favorites: {
    create(name: string): Promise<FavoriteList>;
    rename(id: string, name: string): Promise<void>;
    remove(id: string): Promise<void>;
    toggle(listId: string, channelId: string): Promise<void>;
    move(listId: string, channelId: string, index: number): Promise<void>;
  };
  player: {
    /** Setzt Referer und User-Agent der Adresse, die der Player gleich lädt. */
    prepare(channelId: string, url: string): Promise<void>;
  };
  state: {
    update(patch: Partial<AppStateFile>): Promise<void>;
  };
  mini: {
    /** Schaltet das Fenster in den Miniplayer oder zurück und liefert den Zustand danach. */
    set(on: boolean): Promise<boolean>;
    /** Ziehen am Bild: merkt sich die Fensterposition beim Drücken. */
    dragStart(): Promise<void>;
    /** Verschiebt das Fenster um den Zeigerversatz seit dragStart() (Bildschirmkoordinaten). */
    dragMove(dx: number, dy: number): Promise<void>;
    dragEnd(): Promise<void>;
  };
  settings: {
    update(patch: Partial<Settings>): Promise<void>;
  };
  epg: {
    /** Jetzt/Danach pro Sender-ID (nur Sender mit Programmdaten). */
    nowNext(at: number): Promise<Record<string, NowNext>>;
    /** Sendungen pro Sender-ID, die den Zeitraum berühren (höchstens 26 h). */
    range(from: number, to: number): Promise<Record<string, Programme[]>>;
    refresh(): Promise<void>;
    /** Alle Sender der XMLTV-Quelle, für die manuelle Zuordnung. */
    channels(): Promise<XmltvChannelInfo[]>;
    /** Sender-ID → zugeordnete XMLTV-ID. */
    assignments(): Promise<Record<string, string>>;
  };
  remote: {
    /** Holt einen Kopplungscode beim Fernbedienungs-Server (QR-Code und Zahlencode). */
    startPairing(): Promise<RemotePairing>;
    cancelPairing(): Promise<void>;
    removeDevice(id: string): Promise<void>;
    /** Verbindungsangebote von Handys (WebRTC-SDP), vom Main-Prozess aus dem Briefkasten geholt. */
    onOffer(cb: (offer: RemoteOffer) => void): () => void;
    /** Ein Handy wurde entfernt: Verbindung trennen. */
    onRevoke(cb: (deviceId: string) => void): () => void;
    answer(to: string, id: string, sdp: string): Promise<void>;
    reject(to: string, id: string, reason: 'busy' | 'invalid'): Promise<void>;
    /** Prüft ein Handy, das sich über den Datenkanal meldet. */
    authenticate(auth: PairAuth, device: string): Promise<RemoteAuthResult>;
    /** Meldet die IDs der verbundenen Handys. */
    setConnected(ids: string[]): Promise<void>;
    /** Löst eine Taste der Fernbedienung wie einen echten Tastendruck aus. */
    key(key: RemoteKey): Promise<void>;
  };
}

export const IPC = {
  getSnapshot: 'colintv:getSnapshot',
  snapshot: 'colintv:snapshot',
  sourcesAddUrl: 'colintv:sources:addUrl',
  sourcesAddFile: 'colintv:sources:addFile',
  sourcesReload: 'colintv:sources:reload',
  sourcesRemove: 'colintv:sources:remove',
  channelsMove: 'colintv:channels:move',
  channelsSetHidden: 'colintv:channels:setHidden',
  channelsSetStatus: 'colintv:channels:setStatus',
  channelsMarkPlaying: 'colintv:channels:markPlaying',
  channelsSetEpgOverride: 'colintv:channels:setEpgOverride',
  favoritesCreate: 'colintv:favorites:create',
  favoritesRename: 'colintv:favorites:rename',
  favoritesRemove: 'colintv:favorites:remove',
  favoritesToggle: 'colintv:favorites:toggle',
  favoritesMove: 'colintv:favorites:move',
  playerPrepare: 'colintv:player:prepare',
  stateUpdate: 'colintv:state:update',
  miniSet: 'colintv:mini:set',
  miniDragStart: 'colintv:mini:dragStart',
  miniDragMove: 'colintv:mini:dragMove',
  miniDragEnd: 'colintv:mini:dragEnd',
  settingsUpdate: 'colintv:settings:update',
  epgNowNext: 'colintv:epg:nowNext',
  epgRange: 'colintv:epg:range',
  epgRefresh: 'colintv:epg:refresh',
  epgChannels: 'colintv:epg:channels',
  epgAssignments: 'colintv:epg:assignments',
  remoteStartPairing: 'colintv:remote:startPairing',
  remoteCancelPairing: 'colintv:remote:cancelPairing',
  remoteRemoveDevice: 'colintv:remote:removeDevice',
  remoteOffer: 'colintv:remote:offer',
  remoteRevoke: 'colintv:remote:revoke',
  remoteAnswer: 'colintv:remote:answer',
  remoteReject: 'colintv:remote:reject',
  remoteAuthenticate: 'colintv:remote:authenticate',
  remoteSetConnected: 'colintv:remote:setConnected',
  remoteKey: 'colintv:remote:key',
} as const;
