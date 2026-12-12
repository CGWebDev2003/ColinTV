import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactElement, type ReactNode } from 'react';
import type { Channel, Snapshot } from '../../shared/types';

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
  view: View;
  setView: (view: View) => void;
  play: (id: string) => void;
  volume: number;
  muted: boolean;
  setVolume: (volume: number) => void;
  toggleMute: () => void;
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
  const [toasts, setToasts] = useState<Toast[]>([]);
  const currentRef = useRef<string | null>(null);
  const toastSeq = useRef(0);
  const volumeTimer = useRef<number | undefined>(undefined);

  useEffect(() => {
    let alive = true;
    void api()
      .getSnapshot()
      .then((s) => {
        if (!alive) return;
        setSnapshot(s);
        setVolumeState(s.state.volume);
        setMuted(s.state.muted);
      });
    const off = api().onSnapshot((s) => setSnapshot(s));
    return () => {
      alive = false;
      off();
    };
  }, []);

  const play = useCallback((id: string) => {
    const prev = currentRef.current;
    if (prev === id) return;
    currentRef.current = id;
    setCurrentId(id);
    void api().state.update({ lastChannelId: id, previousChannelId: prev });
  }, []);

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

  const current = useMemo(() => snapshot?.channels.find((c) => c.id === effectiveId) ?? null, [snapshot, effectiveId]);

  const value = useMemo<AppContextValue>(
    () => ({ snapshot, current, view, setView, play, volume, muted, setVolume, toggleMute, toasts, notify, dismissToast }),
    [snapshot, current, view, play, volume, muted, setVolume, toggleMute, toasts, notify, dismissToast],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}
