import { useEffect, useState } from 'react';

/** Aktuelle Zeit, auf ganze Intervalle ausgerichtet aktualisiert (Standard: jede Minute). */
export function useNow(intervalMs = 60_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    let timer = 0;
    const schedule = (): void => {
      timer = window.setTimeout(() => {
        setNow(Date.now());
        schedule();
      }, intervalMs - (Date.now() % intervalMs));
    };
    schedule();
    return () => window.clearTimeout(timer);
  }, [intervalMs]);
  return now;
}
