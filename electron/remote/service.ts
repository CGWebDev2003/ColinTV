import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import path from 'node:path';
import { DEFAULT_REMOTE_URL } from '../../shared/defaults';
import { isArrayOf, isNumber, isRecord, isString, isStringOrNull } from '../../shared/guards';
import { isBoxId, isPairingCode, isSignalMessage, pairingUrl, type PairAuth, type SignalAnswer, type SignalReject } from '../../shared/remote-protocol';
import type { RemoteAuthResult, RemoteDevice, RemoteOffer, RemotePairing, RemoteStatus } from '../../shared/types';
import { JsonStore } from '../store';
import { qrPath } from './qr';

interface StoredDevice extends RemoteDevice {
  /** SHA-256 des Tokens (hex); der Token selbst liegt nur auf dem Handy. */
  tokenHash: string;
}

interface RemoteFile {
  version: 1;
  /** Raum des Fernsehers: Briefkasten-ID beim Fernbedienungs-Server */
  room: string;
  devices: StoredDevice[];
}

const isStoredDevice = (v: unknown): v is StoredDevice =>
  isRecord(v) && isString(v.id) && isString(v.name) && isString(v.tokenHash) && isString(v.pairedAt) && isStringOrNull(v.lastSeenAt);
const isRemoteFile = (v: unknown): v is RemoteFile => isRecord(v) && v.version === 1 && isString(v.room) && isArrayOf(v.devices, isStoredDevice);

export interface RemoteServiceDeps {
  dataDir: string;
  fetch: (url: string, init?: RequestInit) => Promise<Response>;
  now: () => number;
  /** Eingestellte Adresse der Fernbedienungs-App (leer/ungültig = aus) */
  serverUrl: () => string | undefined;
  /** Name des Rechners, wie ihn das Handy anzeigt */
  tvName: () => string;
  random?: (bytes: number) => Buffer;
}

/** Abfragetakt des Briefkastens: schnell beim Koppeln und kurz nach einem Verbindungsabbruch, sonst gemächlich. */
export const POLL = { fastMs: 1000, idleMs: 5000, connectedMs: 10_000, fastWindowMs: 120_000, maxBackoffMs: 30_000 } as const;
/** Ältere Angebote sind verfallen: Das Handy wartet nur so lange auf die Antwort. */
const OFFER_MAX_AGE_MS = 20_000;
const MAX_CODE_ATTEMPTS = 5;
export const MAX_DEVICES = 20;
const SDP_MAX = 12_000;

const UNREACHABLE = 'Der Fernbedienungs-Server ist nicht erreichbar. Adresse unter Einstellungen › Fernbedienung prüfen.';

const b64url = (buf: Buffer): string => buf.toString('base64url');
const sha256 = (s: string): string => createHash('sha256').update(s).digest('hex');

function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}

/** Gerätename vom Handy: eine Zeile, höchstens 60 Zeichen. */
export function cleanDeviceName(name: string): string {
  const clean = name.replace(/[\p{Cc}\p{Cf}]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
  return clean || 'Handy';
}

/** http(s)-Adresse ohne abschließenden Schrägstrich; null, wenn nichts Gültiges eingestellt ist. */
export function serverBase(url: string | undefined): string | null {
  const value = (url ?? DEFAULT_REMOTE_URL).trim();
  try {
    const u = new URL(value);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
  } catch {
    return null;
  }
  return value.replace(/\/+$/, '');
}

/** Fehlerantwort des Servers (im Unterschied zu „nicht erreichbar“). */
class ServerResponseError extends Error {}

async function serverError(res: Response): Promise<string> {
  try {
    const body: unknown = await res.json();
    if (isRecord(body) && isString(body.error)) return body.error;
  } catch {
    // kein JSON
  }
  return `Der Fernbedienungs-Server antwortet mit Fehler ${res.status}.`;
}

/**
 * Fernbedienung, Main-Prozess-Teil: Raum und gekoppelte Handys (remote.json), Kopplungscode,
 * Abfrage des Briefkastens beim Fernbedienungs-Server und Prüfung der Handys.
 * Die WebRTC-Verbindung selbst lebt im Renderer; sie bekommt hier Angebote und gibt Antworten zurück.
 */
export class RemoteService {
  private file: RemoteFile = { version: 1, room: '', devices: [] };
  private pairing: (RemotePairing & { attempts: number }) | null = null;
  private lastPaired: RemoteStatus['lastPaired'] = null;
  private connected: string[] = [];
  private error: string | null = null;
  /** Fehler der letzten Briefkasten-Abfrage; verschwindet mit der nächsten erfolgreichen. */
  private pollError: string | null = null;
  private fastUntil = 0;
  private failures = 0;
  private timer: NodeJS.Timeout | null = null;
  private inFlight = false;
  private stopped = true;
  private readonly seen = new Map<string, number>();
  private readonly listeners = new Set<() => void>();
  private readonly offerListeners = new Set<(offer: RemoteOffer) => void>();
  private readonly revokeListeners = new Set<(deviceId: string) => void>();
  private readonly store: JsonStore<RemoteFile>;
  private readonly random: (bytes: number) => Buffer;

  constructor(private readonly deps: RemoteServiceDeps) {
    this.store = new JsonStore(path.join(deps.dataDir, 'remote.json'), () => ({ version: 1, room: '', devices: [] }), isRemoteFile);
    this.random = deps.random ?? randomBytes;
  }

  async init(): Promise<void> {
    this.file = await this.store.load();
    if (!isBoxId(this.file.room)) {
      this.file = { ...this.file, room: b64url(this.random(16)) };
      await this.store.save(this.file);
    }
  }

  /** Startet die Abfrage des Briefkastens (nur solange ein Handy gekoppelt ist oder eine Kopplung läuft). */
  start(): void {
    this.stopped = false;
    this.schedule(0);
  }

  /** Nach Änderungen an den Einstellungen: Abfrage wieder aufnehmen, falls sie ruhte (z. B. neue Adresse). */
  wake(): void {
    if (!this.stopped && !this.timer && !this.inFlight) this.schedule();
  }

  stop(): void {
    this.stopped = true;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  get room(): string {
    return this.file.room;
  }

  status(): RemoteStatus {
    const p = this.pairing;
    return {
      serverUrl: this.deps.serverUrl() ?? DEFAULT_REMOTE_URL,
      devices: this.file.devices.map(({ id, name, pairedAt, lastSeenAt }) => ({ id, name, pairedAt, lastSeenAt })),
      connected: [...this.connected],
      pairing: p ? { code: p.code, url: p.url, qr: p.qr, appUrl: p.appUrl, appQr: p.appQr, expiresAt: p.expiresAt } : null,
      lastPaired: this.lastPaired,
      error: this.error,
    };
  }

  onChange(cb: () => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  onOffer(cb: (offer: RemoteOffer) => void): () => void {
    this.offerListeners.add(cb);
    return () => this.offerListeners.delete(cb);
  }

  /** Ein Handy wurde entfernt: offene Verbindungen dazu schließen. */
  onRevoke(cb: (deviceId: string) => void): () => void {
    this.revokeListeners.add(cb);
    return () => this.revokeListeners.delete(cb);
  }

  /** Holt beim Server einen Zahlencode für diesen Raum; QR-Code und Code gelten bis `expiresAt`. */
  async startPairing(): Promise<RemotePairing> {
    const base = serverBase(this.deps.serverUrl());
    if (!base) throw new Error('Keine gültige Adresse für die Fernbedienungs-App eingestellt.');
    if (this.file.devices.length >= MAX_DEVICES) throw new Error(`Es sind schon ${MAX_DEVICES} Handys gekoppelt. Bitte zuerst eines entfernen.`);
    if (this.pairing) this.cancelPairing();

    let res: Response;
    try {
      res = await this.deps.fetch(`${base}/api/pairings`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ room: this.file.room }),
      });
    } catch {
      this.setError(UNREACHABLE);
      throw new Error(UNREACHABLE);
    }
    if (!res.ok) {
      const message = await serverError(res);
      this.setError(message);
      throw new Error(message);
    }
    const body: unknown = await res.json().catch(() => null);
    if (!isRecord(body) || !isPairingCode(body.code) || !isNumber(body.ttl)) {
      this.setError('Unerwartete Antwort vom Fernbedienungs-Server.');
      throw new Error('Unerwartete Antwort vom Fernbedienungs-Server.');
    }
    const url = pairingUrl(base, this.file.room, body.code);
    const expiresAt = this.deps.now() + Math.min(Math.max(body.ttl, 30), 3600) * 1000;
    const appUrl = `${base}/`;
    this.pairing = { code: body.code, url, qr: qrPath(url), appUrl, appQr: qrPath(appUrl), expiresAt, attempts: 0 };
    this.lastPaired = null;
    this.error = null;
    this.fastUntil = expiresAt;
    this.emit();
    this.schedule(0);
    return { code: body.code, url, qr: this.pairing.qr, appUrl, appQr: this.pairing.appQr, expiresAt };
  }

  /** Beendet die laufende Kopplung; der Code verfällt auch beim Server. */
  cancelPairing(): void {
    const p = this.pairing;
    if (!p) return;
    this.pairing = null;
    this.fastUntil = 0;
    const base = serverBase(this.deps.serverUrl());
    if (base) {
      void this.deps
        .fetch(`${base}/api/pairings/${p.code}`, {
          method: 'DELETE',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ room: this.file.room }),
        })
        .catch(() => undefined);
    }
    this.emit();
    this.schedule();
  }

  /** Prüft ein Handy, das sich über den Datenkanal meldet: mit Kopplungscode (neu) oder Token (bekannt). */
  async authenticate(auth: PairAuth, deviceName: string): Promise<RemoteAuthResult> {
    const now = this.deps.now();
    const tv = this.deps.tvName();
    if (auth.kind === 'code') {
      const p = this.pairing;
      if (!p || now > p.expiresAt) return { ok: false, reason: 'code' };
      if (!safeEqual(auth.code, p.code)) {
        p.attempts++;
        if (p.attempts >= MAX_CODE_ATTEMPTS) {
          this.cancelPairing();
          this.setError('Zu viele falsche Codes – die Kopplung wurde abgebrochen.');
        }
        return { ok: false, reason: 'code' };
      }
      const token = b64url(this.random(32));
      const at = new Date(now).toISOString();
      const device: StoredDevice = { id: b64url(this.random(9)), name: cleanDeviceName(deviceName), tokenHash: sha256(token), pairedAt: at, lastSeenAt: at };
      this.file = { ...this.file, devices: [...this.file.devices, device] };
      await this.store.save(this.file);
      this.cancelPairing();
      this.lastPaired = { deviceId: device.id, name: device.name, at: now };
      this.fastUntil = now + POLL.fastWindowMs;
      this.emit();
      return { ok: true, deviceId: device.id, token, tv };
    }

    const hash = sha256(auth.token);
    const device = this.file.devices.find((d) => safeEqual(d.tokenHash, hash));
    if (!device) return { ok: false, reason: 'token' };
    const updated: StoredDevice = { ...device, lastSeenAt: new Date(now).toISOString() };
    this.file = { ...this.file, devices: this.file.devices.map((d) => (d.id === device.id ? updated : d)) };
    await this.store.save(this.file);
    this.emit();
    return { ok: true, deviceId: device.id, token: null, tv };
  }

  /** Der Renderer meldet, welche Handys gerade verbunden sind. Nach einem Abbruch wird eine Weile schneller abgefragt. */
  setConnected(ids: string[]): void {
    const known = ids.filter((id, i) => ids.indexOf(id) === i && this.file.devices.some((d) => d.id === id));
    if (known.length < this.connected.length) this.fastUntil = this.deps.now() + POLL.fastWindowMs;
    const changed = known.length !== this.connected.length || known.some((id, i) => id !== this.connected[i]);
    this.connected = known;
    if (changed) {
      this.emit();
      this.schedule();
    }
  }

  async removeDevice(id: string): Promise<void> {
    if (!this.file.devices.some((d) => d.id === id)) return;
    this.file = { ...this.file, devices: this.file.devices.filter((d) => d.id !== id) };
    await this.store.save(this.file);
    this.connected = this.connected.filter((c) => c !== id);
    if (this.lastPaired?.deviceId === id) this.lastPaired = null;
    for (const cb of this.revokeListeners) cb(id);
    this.emit();
    this.schedule();
  }

  async sendAnswer(to: string, id: string, sdp: string): Promise<void> {
    if (sdp.length > SDP_MAX) throw new Error('Antwort zu groß');
    const message: SignalAnswer = { type: 'answer', id, sdp };
    await this.post(to, message);
  }

  async reject(to: string, id: string, reason: SignalReject['reason']): Promise<void> {
    const message: SignalReject = { type: 'reject', id, reason };
    await this.post(to, message);
  }

  private async post(box: string, message: SignalAnswer | SignalReject): Promise<void> {
    const base = serverBase(this.deps.serverUrl());
    if (!base || !isBoxId(box)) throw new Error('Ungültiger Briefkasten');
    const res = await this.deps.fetch(`${base}/api/mailbox/${box}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(message),
    });
    if (!res.ok) throw new Error(await serverError(res));
  }

  private shouldPoll(): boolean {
    return !this.stopped && serverBase(this.deps.serverUrl()) !== null && (this.pairing !== null || this.file.devices.length > 0);
  }

  /** Wartezeit bis zur nächsten Abfrage. */
  interval(): number {
    if (this.failures > 0) return Math.min(POLL.idleMs * 2 ** (this.failures - 1), POLL.maxBackoffMs);
    if (this.pairing || this.deps.now() < this.fastUntil) return POLL.fastMs;
    return this.connected.length > 0 ? POLL.connectedMs : POLL.idleMs;
  }

  private schedule(delay?: number): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    if (!this.shouldPoll()) return;
    this.timer = setTimeout(() => void this.poll(), delay ?? this.interval());
  }

  private async poll(): Promise<void> {
    this.timer = null;
    if (this.inFlight) return;
    const base = serverBase(this.deps.serverUrl());
    if (!base) return;
    if (this.pairing && this.deps.now() > this.pairing.expiresAt) this.cancelPairing();
    this.inFlight = true;
    try {
      const res = await this.deps.fetch(`${base}/api/mailbox/${this.file.room}`, { cache: 'no-store' });
      if (!res.ok) throw new ServerResponseError(await serverError(res));
      const body: unknown = await res.json();
      const messages = isRecord(body) && Array.isArray(body.messages) ? body.messages : [];
      const now = this.deps.now();
      for (const entry of messages) {
        if (!isRecord(entry) || !isNumber(entry.age) || entry.age > OFFER_MAX_AGE_MS) continue;
        const message = entry.message;
        if (!isSignalMessage(message) || message.type !== 'offer' || this.seen.has(message.id)) continue;
        this.seen.set(message.id, now);
        const offer: RemoteOffer = { id: message.id, from: message.from, sdp: message.sdp };
        for (const cb of this.offerListeners) cb(offer);
      }
      for (const [id, at] of this.seen) if (now - at > 2 * OFFER_MAX_AGE_MS) this.seen.delete(id);
      this.failures = 0;
      if (this.pollError !== null && this.error === this.pollError) this.setError(null);
      this.pollError = null;
    } catch (err) {
      this.failures++;
      this.pollError = err instanceof ServerResponseError ? err.message : UNREACHABLE;
      this.setError(this.pollError);
    } finally {
      this.inFlight = false;
      this.schedule();
    }
  }

  private setError(error: string | null): void {
    if (this.error === error) return;
    this.error = error;
    this.emit();
  }

  private emit(): void {
    for (const cb of this.listeners) cb();
  }
}
