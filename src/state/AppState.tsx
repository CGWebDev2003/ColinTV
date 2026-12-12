import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { ALL_CHANNELS } from '../../shared/defaults';
import type { Channel, FavoriteList, Snapshot } from '../../shared/types';
import { neighbour, visibleChannels } from '../lib/zap';
import { useOsd } from './OsdState';

export type View = 'tv' | 'guide' | 'settings';
export type ToastKind = 'info' | 'success' | 'error';

export interface Toast {
  id: number;
  kind: ToastKind;
  text: string;
}

export interface AppContextValue {
  snapshot: Snapshot | null;
  current: Channel | null;
  /** Sichtbare Sender der aktiven Liste in Anzeigereihenfolge */
  list: Channel[];
  activeList: FavoriteList | null;
  setActiveList: (id: string) => void;
  zapBy: (delta: 1 | -1) => void;
  playPrevious: () => void;
  view: View;
  setView: (view: View) => void;
  play: (id: string) => void;
  volume: number;
  muted: boolean;
  setVolume: (volume: number) => void;
  toggleMute: () => void;
  /** Senderliste eingeklappt (gilt außerhalb des Vollbilds) */
  sidebarCollapsed: boolean;
  toggleSidebar: () => void;
  toasts: Toast[];
  notify: (kind: ToastKind, text: string) => void;
  dismissToast: (id: number) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp() außerhalb von <AppProvider>');
  return ctx;
}

const api = (): Window['colintv'] => window.colintv;

export function AppProvider({ children }: { children: ReactNode }): ReactElement {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [view, setView] = useState<View>('tv');
  const [volume, setVolumeState] = useState(0.8);
  const [muted, setMuted] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const currentRef = useRef<string | null>(null);
  const toastSeq = useRef(0);
  const volumeTimer = useRef<number | undefined>(undefined);
  const { show: showOsd } = useOsd();
  const osdMs = useRef(4000);
  useEffect(() => {
    if (snapshot) osdMs.current = snapshot.settings.osdSeconds * 1000;
  }, [snapshot]);

  useEffect(() => {
    let alive = true;
    void api()
      .getSnapshot()
      .then((s) => {
        if (!alive) return;
        setSnapshot(s);
        setVolumeState(s.state.volume);
        setMuted(s.state.muted);
        setSidebarCollapsed(s.state.sidebarCollapsed ?? false);
      });
    const off = api().onSnapshot((s) => setSnapshot(s));
    return () => {
      alive = false;
      off();
    };
  }, []);

  const play = useCallback(
    (id: string) => {
      const prev = currentRef.current;
      showOsd({ kind: 'channel', channelId: id }, osdMs.current);
      if (prev === id) return;
      currentRef.current = id;
      setCurrentId(id);
      void api().state.update({ lastChannelId: id, previousChannelId: prev });
    },
    [showOsd],
  );

  const setVolume = useCallback((v: number) => {
    const next = Math.min(Math.max(v, 0), 1);
    setVolumeState(next);
    setMuted(false);
    window.clearTimeout(volumeTimer.current);
    volumeTimer.current = window.setTimeout(() => void api().state.update({ volume: next, muted: false }), 300);
  }, []);

  const toggleMute = useCallback(() => {
    setMuted((m) => {
      void api().state.update({ muted: !m });
      return !m;
    });
  }, []);

  const toggleSidebar = useCallback(() => {
    setSidebarCollapsed((c) => {
      void api().state.update({ sidebarCollapsed: !c });
      return !c;
    });
  }, []);

  const notify = useCallback((kind: ToastKind, text: string) => {
    const id = ++toastSeq.current;
    setToasts((t) => [...t.slice(-2), { id, kind, text }]);
    window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), kind === 'error' ? 7000 : 4000);
  }, []);

  const dismissToast = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), []);

  // Solange nichts gewählt wurde: zuletzt gesehener Sender, sonst Platz 1.
  const effectiveId = useMemo(() => {
    if (currentId || !snapshot) return currentId;
    const visible = snapshot.channels.filter((c) => !c.hidden);
    return (visible.find((c) => c.id === snapshot.state.lastChannelId) ?? visible[0])?.id ?? null;
  }, [currentId, snapshot]);

  useEffect(() => {
    currentRef.current = effectiveId;
  }, [effectiveId]);

  // Beim Start einmal zeigen, welcher Sender läuft – wie beim Einschalten eines Fernsehers.
  const announced = useRef(false);
  useEffect(() => {
    if (announced.current || !effectiveId || !snapshot) return;
    announced.current = true;
    showOsd({ kind: 'channel', channelId: effectiveId }, snapshot.settings.osdSeconds * 1000);
  }, [effectiveId, snapshot, showOsd]);

  const current = useMemo(() => snapshot?.channels.find((c) => c.id === effectiveId) ?? null, [snapshot, effectiveId]);

  const activeListId = snapshot?.state.activeListId ?? ALL_CHANNELS;
  const activeList = useMemo(() => snapshot?.favorites.find((f) => f.id === activeListId) ?? null, [snapshot, activeListId]);
  const list = useMemo(
    () => (snapshot ? visibleChannels(snapshot.channels, snapshot.favorites, activeListId) : []),
    [snapshot, activeListId],
  );

  const setActiveList = useCallback((id: string) => void api().state.update({ activeListId: id }), []);

  const listRef = useRef(list);
  useEffect(() => {
    listRef.current = list;
  }, [list]);

  const zapBy = useCallback(
    (delta: 1 | -1) => {
      const next = neighbour(listRef.current, currentRef.current, delta);
      if (next) play(next.id);
    },
    [play],
  );

  const previousRef = useRef<string | null>(null);
  useEffect(() => {
    previousRef.current = snapshot?.state.previousChannelId ?? null;
  }, [snapshot]);

  const playPrevious = useCallback(() => {
    const prev = previousRef.current;
    if (prev) play(prev);
  }, [play]);

  const value = useMemo<AppContextValue>(
    () => ({ snapshot, current, list, activeList, setActiveList, zapBy, playPrevious, view, setView, play, volume, muted, setVolume, toggleMute, sidebarCollapsed, toggleSidebar, toasts, notify, dismissToast }),
    [snapshot, current, list, activeList, setActiveList, zapBy, playPrevious, view, play, volume, muted, setVolume, toggleMute, sidebarCollapsed, toggleSidebar, toasts, notify, dismissToast],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}
