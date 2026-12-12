import { createContext, useContext, useEffect, useState, type ReactElement, type ReactNode } from 'react';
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
  const { snapshot } = useApp();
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

  return <EpgContext.Provider value={{ now, nowNext }}>{children}</EpgContext.Provider>;
}

export function useEpg(): EpgContextValue {
  return useContext(EpgContext);
}
