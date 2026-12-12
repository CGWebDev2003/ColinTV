import { describe, expect, it } from 'vitest';
import {
  CHANNELS_PER_MESSAGE,
  channelMessages,
  formatPairingCode,
  isRemoteToTv,
  isSignalMessage,
  isTvToRemote,
  pairingUrl,
  parsePairingHash,
  type RemoteChannel,
  type TvState,
} from '../../shared/remote-protocol';

const room = 'r'.repeat(22);

describe('Fernbedienungs-Protokoll', () => {
  it('Kopplungsadresse: Raum und Code stehen im Fragment und lassen sich zurücklesen', () => {
    const url = pairingUrl('https://remote.example/', room, '123456');
    expect(url).toBe(`https://remote.example/#pair=${room}.123456`);
    expect(parsePairingHash(new URL(url).hash)).toEqual({ room, code: '123456' });
    expect(parsePairingHash('#pair=kurz.123456')).toBeNull();
    expect(parsePairingHash(`#pair=${room}.12345`)).toBeNull();
    expect(parsePairingHash('')).toBeNull();
  });

  it('formatiert den Code in zwei Dreiergruppen', () => {
    expect(formatPairingCode('123456')).toBe('123 456');
  });

  it('prüft Nachrichten vom Handy', () => {
    expect(isRemoteToTv({ t: 'hello', v: 1, auth: { kind: 'code', code: '123456' }, device: 'iPhone' })).toBe(true);
    expect(isRemoteToTv({ t: 'hello', v: 1, auth: { kind: 'code', code: '12' }, device: 'iPhone' })).toBe(false);
    expect(isRemoteToTv({ t: 'hello', v: 1, auth: { kind: 'token', token: 'kurz' }, device: 'iPhone' })).toBe(false);
    expect(isRemoteToTv({ t: 'key', key: 'channelUp' })).toBe(true);
    expect(isRemoteToTv({ t: 'key', key: 'reboot' })).toBe(false);
    expect(isRemoteToTv({ t: 'volume', value: 1.5 })).toBe(false);
    expect(isRemoteToTv({ t: 'play', channelId: 'abc' })).toBe(true);
    expect(isRemoteToTv('key')).toBe(false);
  });

  it('prüft Nachrichten vom Fernseher und Signalisierung', () => {
    const state: TvState = {
      channel: { id: 'a', number: 1, name: 'Eins', logo: '' },
      now: { title: 'Nachrichten', start: 0, stop: 1 },
      next: null,
      volume: 0.5,
      muted: false,
      view: 'tv',
      fullscreen: false,
      mini: false,
      listId: 'all',
      lists: [{ id: 'f1', name: 'Favoriten' }],
    };
    expect(isTvToRemote({ t: 'state', state })).toBe(true);
    expect(isTvToRemote({ t: 'state', state: { ...state, view: 'kino' } })).toBe(false);
    expect(isTvToRemote({ t: 'welcome', v: 1, tv: 'PC', deviceId: 'd1', token: null })).toBe(true);
    expect(isSignalMessage({ type: 'offer', id: 'x', from: room, sdp: 'v=0' })).toBe(true);
    expect(isSignalMessage({ type: 'offer', id: 'x', from: 'a/b', sdp: 'v=0' })).toBe(false);
    expect(isSignalMessage({ type: 'answer', id: '', sdp: 'v=0' })).toBe(false);
  });

  it('teilt lange Senderlisten auf mehrere Nachrichten auf', () => {
    const channels: RemoteChannel[] = Array.from({ length: CHANNELS_PER_MESSAGE * 2 + 1 }, (_, i) => ({ id: `c${i}`, number: i + 1, name: `Sender ${i + 1}`, logo: '' }));
    const messages = channelMessages('all', channels);
    expect(messages).toHaveLength(3);
    expect(messages.every(isTvToRemote)).toBe(true);
    expect(channelMessages('all', [])).toEqual([{ t: 'channels', listId: 'all', part: 0, parts: 1, channels: [] }]);
  });
});
