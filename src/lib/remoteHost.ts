import type { ColinApi } from '../../shared/api';
import {
  DATA_CHANNEL_LABEL,
  ICE_SERVERS,
  PROTOCOL_VERSION,
  channelMessages,
  isRemoteToTv,
  type DeniedReason,
  type RemoteChannel,
  type RemoteKey,
  type TvState,
  type TvToRemote,
} from '../../shared/remote-protocol';
import type { RemoteOffer } from '../../shared/types';

/** Was ein verbundenes Handy auslösen darf. */
export interface RemoteCommands {
  key: (key: RemoteKey) => void;
  play: (channelId: string) => void;
  list: (listId: string) => void;
  volume: (value: number) => void;
}

export type RemoteHostApi = Pick<ColinApi['remote'], 'answer' | 'reject' | 'authenticate' | 'setConnected' | 'removeDevice'>;

/** Höchstens so viele Handys gleichzeitig. */
export const MAX_SESSIONS = 4;
/** So lange darf ein Handy nach dem Verbindungsaufbau brauchen, um sich auszuweisen. */
const HELLO_TIMEOUT_MS = 10_000;
/** Länger wird nicht auf weitere Adressen (ICE-Kandidaten) gewartet; lokale stehen sofort fest. */
const GATHER_TIMEOUT_MS = 2500;
/** Verbindung kurz weg (z. B. WLAN-Wechsel): so lange auf Rückkehr warten, dann aufräumen. */
const DISCONNECT_GRACE_MS = 8000;
const MAX_MESSAGE = 16_384;

interface Session {
  pc: RTCPeerConnection;
  channel: RTCDataChannel | null;
  deviceId: string | null;
  helloTimer: number;
  graceTimer: number | undefined;
}

/** Wartet, bis alle Adressen gesammelt sind (oder höchstens `GATHER_TIMEOUT_MS`): Die Antwort geht in einem Stück über den Server. */
function gathered(pc: RTCPeerConnection): Promise<void> {
  if (pc.iceGatheringState === 'complete') return Promise.resolve();
  return new Promise((resolve) => {
    const done = (): void => {
      window.clearTimeout(timer);
      pc.removeEventListener('icegatheringstatechange', check);
      resolve();
    };
    const check = (): void => {
      if (pc.iceGatheringState === 'complete') done();
    };
    const timer = window.setTimeout(done, GATHER_TIMEOUT_MS);
    pc.addEventListener('icegatheringstatechange', check);
  });
}

/**
 * Fernbedienung, Renderer-Teil: nimmt WebRTC-Verbindungen von Handys an, lässt sie vom Main-Prozess prüfen,
 * führt ihre Befehle aus und schickt ihnen den Zustand (Sender, Sendung, Lautstärke, Senderliste).
 */
export class RemoteHost {
  private readonly sessions = new Set<Session>();
  private stateMessage = '';
  private channelMessages: string[] = [];
  private disposed = false;

  constructor(
    private readonly api: RemoteHostApi,
    private readonly commands: RemoteCommands,
  ) {}

  /** Antwortet auf das Verbindungsangebot eines Handys. */
  async accept(offer: RemoteOffer): Promise<void> {
    if (this.disposed) return;
    if (this.sessions.size >= MAX_SESSIONS) {
      await this.api.reject(offer.from, offer.id, 'busy').catch(() => undefined);
      return;
    }
    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    const session: Session = { pc, channel: null, deviceId: null, helloTimer: 0, graceTimer: undefined };
    session.helloTimer = window.setTimeout(() => this.close(session), HELLO_TIMEOUT_MS);
    this.sessions.add(session);

    pc.addEventListener('datachannel', (e) => {
      if (e.channel.label !== DATA_CHANNEL_LABEL || session.channel) {
        e.channel.close();
        return;
      }
      session.channel = e.channel;
      e.channel.addEventListener('message', (m) => void this.onMessage(session, m.data));
      e.channel.addEventListener('close', () => this.close(session));
    });
    pc.addEventListener('connectionstatechange', () => {
      const state = pc.connectionState;
      window.clearTimeout(session.graceTimer);
      if (state === 'failed' || state === 'closed') this.close(session);
      else if (state === 'disconnected') session.graceTimer = window.setTimeout(() => this.close(session), DISCONNECT_GRACE_MS);
    });

    try {
      await pc.setRemoteDescription({ type: 'offer', sdp: offer.sdp });
      await pc.setLocalDescription(await pc.createAnswer());
      await gathered(pc);
      const sdp = pc.localDescription?.sdp;
      if (!sdp) throw new Error('Keine Antwort erzeugt');
      await this.api.answer(offer.from, offer.id, sdp);
    } catch {
      this.close(session);
      await this.api.reject(offer.from, offer.id, 'invalid').catch(() => undefined);
    }
  }

  /** Neuer Zustand von ColinTV: geht nur an Handys, wenn sich etwas geändert hat. */
  update(state: TvState, listId: string, channels: RemoteChannel[]): void {
    const stateMessage = JSON.stringify({ t: 'state', state } satisfies TvToRemote);
    if (stateMessage !== this.stateMessage) {
      this.stateMessage = stateMessage;
      for (const s of this.sessions) if (s.deviceId) this.sendRaw(s, stateMessage);
    }
    const lists = channelMessages(listId, channels).map((m) => JSON.stringify(m));
    if (lists.join('\n') !== this.channelMessages.join('\n')) {
      this.channelMessages = lists;
      for (const s of this.sessions) if (s.deviceId) for (const m of lists) this.sendRaw(s, m);
    }
  }

  /** Ein Handy wurde entfernt: Bescheid geben und trennen. */
  revoke(deviceId: string): void {
    for (const s of [...this.sessions]) {
      if (s.deviceId !== deviceId) continue;
      this.send(s, { t: 'revoked' });
      window.setTimeout(() => this.close(s), 300);
    }
  }

  dispose(): void {
    this.disposed = true;
    for (const s of [...this.sessions]) this.close(s);
  }

  private async onMessage(session: Session, data: unknown): Promise<void> {
    if (typeof data !== 'string' || data.length > MAX_MESSAGE) return;
    let msg: unknown;
    try {
      msg = JSON.parse(data);
    } catch {
      return;
    }
    if (!isRemoteToTv(msg)) return;

    if (!session.deviceId) {
      if (msg.t !== 'hello') return;
      if (msg.v !== PROTOCOL_VERSION) return this.deny(session, 'version');
      const result = await this.api.authenticate(msg.auth, msg.device).catch(() => null);
      if (!result) return this.deny(session, msg.auth.kind === 'code' ? 'code' : 'token');
      if (!result.ok) return this.deny(session, result.reason);
      if (!this.sessions.has(session)) return;
      session.deviceId = result.deviceId;
      window.clearTimeout(session.helloTimer);
      this.send(session, { t: 'welcome', v: PROTOCOL_VERSION, tv: result.tv, deviceId: result.deviceId, token: result.token });
      if (this.stateMessage) this.sendRaw(session, this.stateMessage);
      for (const m of this.channelMessages) this.sendRaw(session, m);
      this.reportConnected();
      return;
    }

    switch (msg.t) {
      case 'key':
        this.commands.key(msg.key);
        break;
      case 'play':
        this.commands.play(msg.channelId);
        break;
      case 'list':
        this.commands.list(msg.listId);
        break;
      case 'volume':
        this.commands.volume(msg.value);
        break;
      case 'ping':
        this.send(session, { t: 'pong' });
        break;
      case 'forget':
        // Das Handy meldet sich ab; removeDevice() trennt über revoke().
        await this.api.removeDevice(session.deviceId).catch(() => undefined);
        break;
      case 'hello':
        break;
    }
  }

  private deny(session: Session, reason: DeniedReason): void {
    this.send(session, { t: 'denied', reason });
    window.setTimeout(() => this.close(session), 300);
  }

  private send(session: Session, message: TvToRemote): void {
    this.sendRaw(session, JSON.stringify(message));
  }

  private sendRaw(session: Session, data: string): void {
    if (session.channel?.readyState === 'open') session.channel.send(data);
  }

  private close(session: Session): void {
    if (!this.sessions.delete(session)) return;
    window.clearTimeout(session.helloTimer);
    window.clearTimeout(session.graceTimer);
    session.channel?.close();
    session.pc.close();
    if (session.deviceId) this.reportConnected();
  }

  private reportConnected(): void {
    if (this.disposed) return;
    const ids = [...this.sessions].flatMap((s) => (s.deviceId ? [s.deviceId] : []));
    void this.api.setConnected(ids).catch(() => undefined);
  }
}
