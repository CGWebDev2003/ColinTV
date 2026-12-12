import { createContext, useContext, useEffect, useRef, useState, type ReactElement, type ReactNode } from 'react';
import type { NowNext } from '../../shared/types';
import { useNow } from '../hooks/useNow';
import { useApp } from './AppState';

export interface EpgContextValue {
  /** Minutengenaue aktuelle Zeit (gemeinsamer Takt für Fortschrittsbalken). */
  now: number;
  /** Jetzt/Danach pro Sender-ID; Sender ohne Programmdaten fehlen. */
  nowNext: Record<string, NowNext>;
}

const EpgContext = createContext<EpgContextValue>({ now: 0, nowNext: {} });

export function EpgProvider({ children }: { children: ReactNode }): ReactElement {
  const { snapshot, notify } = useApp();
  const now = useNow(60_000);
  const [nowNext, setNowNext] = useState<Record<string, NowNext>>({});
  const updatedAt = snapshot?.epg.updatedAt ?? null;
  const channels = snapshot?.channels;

  useEffect(() => {
    let cancelled = false;
    void window.colintv.epg.nowNext(now).then((result) => {
      if (!cancelled) setNowNext(result);
    });
    return () => {
      cancelled = true;
    };
  }, [now, updatedAt, channels]);

  // Hintergrund-Aktualisierung fehlgeschlagen: einmal pro Fehlerphase melden (Details stehen unter Einstellungen → Programm).
  const epgState = snapshot?.epg.state;
  const epgError = snapshot?.epg.error ?? null;
  const lastState = useRef(epgState);
  useEffect(() => {
    const prev = lastState.current;
    lastState.current = epgState;
    if (epgState === 'error' && prev !== 'error') notify('error', `Programmdaten konnten nicht geladen werden: ${epgError ?? 'Unbekannter Fehler'}`);
  }, [epgState, epgError, notify]);

  return <EpgContext.Provider value={{ now, nowNext }}>{children}</EpgContext.Provider>;
}

export function useEpg(): EpgContextValue {
  return useContext(EpgContext);
}
