import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactElement, type ReactNode } from 'react';

export type OsdContent = { kind: 'channel'; channelId: string } | { kind: 'digits'; digits: string } | { kind: 'message'; text: string };

export interface OsdState {
  content: OsdContent;
  visible: boolean;
  /** Steigt bei jedem show(): erneutes Einblenden derselben Karte startet die Animation neu. */
  seq: number;
}

export interface OsdContextValue {
  osd: OsdState | null;
  /** Zeigt die Karte; `durationMs` 0 = bis zum nächsten show()/hide(). */
  show: (content: OsdContent, durationMs: number) => void;
  hide: () => void;
}

const OsdContext = createContext<OsdContextValue | null>(null);

export function OsdProvider({ children }: { children: ReactNode }): ReactElement {
  const [osd, setOsd] = useState<OsdState | null>(null);
  const timer = useRef<number | undefined>(undefined);

  const hide = useCallback(() => {
    window.clearTimeout(timer.current);
    setOsd((s) => (s ? { ...s, visible: false } : s));
  }, []);

  const show = useCallback(
    (content: OsdContent, durationMs: number) => {
      window.clearTimeout(timer.current);
      setOsd((s) => ({ content, visible: true, seq: (s?.seq ?? 0) + 1 }));
      if (durationMs > 0) timer.current = window.setTimeout(hide, durationMs);
    },
    [hide],
  );

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const value = useMemo(() => ({ osd, show, hide }), [osd, show, hide]);
  return <OsdContext.Provider value={value}>{children}</OsdContext.Provider>;
}

export function useOsd(): OsdContextValue {
  const ctx = useContext(OsdContext);
  if (!ctx) throw new Error('useOsd() außerhalb von <OsdProvider>');
  return ctx;
}
