import { useEffect, useEffectEvent, useMemo, useRef } from 'react';
import { ALL_CHANNELS } from '../../shared/defaults';
import type { RemoteChannel, RemoteProgramme, TvState } from '../../shared/remote-protocol';
import type { Channel, Programme } from '../../shared/types';
import { RemoteHost } from '../lib/remoteHost';
import { useApp } from '../state/AppState';
import { useEpg } from '../state/EpgState';
import { useOsd } from '../state/OsdState';

export interface RemoteHostOptions {
  isFullscreen: boolean;
  isMini: boolean;
}

const MESSAGE_MS = 2000;

const toRemote = (c: Channel): RemoteChannel => ({ id: c.id, number: c.number, name: c.name, logo: c.logo });
const toProgramme = (p: Programme | null | undefined): RemoteProgramme | null => (p ? { title: p.title, start: p.start, stop: p.stop } : null);

/**
 * Handy als Fernbedienung: nimmt Verbindungen an, die der Main-Prozess vom Fernbedienungs-Server holt,
 * und hält verbundene Handys auf dem Laufenden. Tasten kommen über den Main-Prozess als echte Tastendrücke zurück.
 */
export function useRemoteHost({ isFullscreen, isMini }: RemoteHostOptions): void {
  const { snapshot, current, list, view, setView, play, setActiveList, volume, muted, setVolume } = useApp();
  const { nowNext } = useEpg();
  const { show } = useOsd();
  const hostRef = useRef<RemoteHost | null>(null);

  const onPlay = useEffectEvent((channelId: string) => {
    const channel = snapshot?.channels.find((c) => c.id === channelId && !c.hidden);
    if (!channel) return;
    // Liegt der Sender nicht in der aktiven Favoritenliste, zurück zu „Alle Sender“, damit ↑/↓ danach stimmen.
    if (!list.some((c) => c.id === channel.id)) setActiveList(ALL_CHANNELS);
    if (view !== 'tv') setView('tv');
    play(channel.id);
  });

  const onList = useEffectEvent((listId: string) => {
    if (listId === ALL_CHANNELS || snapshot?.favorites.some((f) => f.id === listId)) setActiveList(listId);
  });

  const onVolume = useEffectEvent((value: number) => {
    setVolume(value);
    show({ kind: 'message', text: `Lautstärke ${Math.round(value * 100)} %` }, MESSAGE_MS);
  });

  useEffect(() => {
    const api = window.colintv.remote;
    const host = new RemoteHost(api, {
      key: (key) => void api.key(key),
      play: (id) => onPlay(id),
      list: (id) => onList(id),
      volume: (value) => onVolume(value),
    });
    hostRef.current = host;
    const offOffer = api.onOffer((offer) => void host.accept(offer));
    const offRevoke = api.onRevoke((deviceId) => host.revoke(deviceId));
    return () => {
      offOffer();
      offRevoke();
      host.dispose();
      hostRef.current = null;
    };
  }, []);

  const listId = snapshot?.state.activeListId ?? ALL_CHANNELS;
  const favorites = snapshot?.favorites;
  const entry = current ? nowNext[current.id] : undefined;
  const state = useMemo<TvState>(
    () => ({
      channel: current ? toRemote(current) : null,
      now: toProgramme(entry?.now),
      next: toProgramme(entry?.next),
      volume,
      muted,
      view,
      fullscreen: isFullscreen,
      mini: isMini,
      listId,
      lists: (favorites ?? []).map((f) => ({ id: f.id, name: f.name })),
    }),
    [current, entry, volume, muted, view, isFullscreen, isMini, listId, favorites],
  );
  const channels = useMemo(() => list.map(toRemote), [list]);

  useEffect(() => {
    hostRef.current?.update(state, listId, channels);
  }, [state, listId, channels]);
}
