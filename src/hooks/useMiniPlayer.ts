import { useCallback, useRef, useState } from 'react';

export interface MiniPlayerState {
  isMini: boolean;
  toggle: () => void;
  exit: () => void;
}

/**
 * Miniplayer: Der Main-Prozess verkleinert das Fenster, der Renderer zeigt nur noch das Bild.
 * Beim Einschalten wechselt die Ansicht zuerst, beim Ausschalten erst nach dem Vergrößern –
 * so ist nie die große Oberfläche in einem kleinen Fenster zu sehen.
 */
export function useMiniPlayer(): MiniPlayerState {
  const [isMini, setIsMini] = useState(false);
  const state = useRef(false);
  const busy = useRef(false);

  const apply = useCallback((on: boolean) => {
    state.current = on;
    setIsMini(on);
  }, []);

  const set = useCallback(
    async (on: boolean): Promise<void> => {
      if (busy.current || on === state.current) return;
      busy.current = true;
      try {
        if (on) {
          if (document.fullscreenElement) await document.exitFullscreen();
          apply(true);
        }
        apply(await window.colintv.mini.set(on));
      } catch {
        // Fehlgeschlagen: Beim Einschalten zurück zur großen Ansicht, beim Ausschalten bleibt das Fenster klein.
        if (on) apply(false);
      } finally {
        busy.current = false;
      }
    },
    [apply],
  );

  const toggle = useCallback(() => void set(!state.current), [set]);
  const exit = useCallback(() => void set(false), [set]);

  return { isMini, toggle, exit };
}
