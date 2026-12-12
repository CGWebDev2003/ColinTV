import { useCallback, useEffect, useState } from 'react';

export interface FullscreenState {
  isFullscreen: boolean;
  toggle: () => void;
  exit: () => void;
}

/** Vollbild über die Fullscreen-API des Dokuments (Electron schaltet das Fenster mit). */
export function useFullscreen(): FullscreenState {
  const [isFullscreen, setIsFullscreen] = useState(() => document.fullscreenElement !== null);

  useEffect(() => {
    const onChange = (): void => setIsFullscreen(document.fullscreenElement !== null);
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  const toggle = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void document.documentElement.requestFullscreen();
  }, []);

  const exit = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen();
  }, []);

  return { isFullscreen, toggle, exit };
}
