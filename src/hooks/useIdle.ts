import { useEffect, useState, type RefObject } from 'react';

/** true, wenn sich die Maus im Element `delayMs` lang nicht bewegt hat. */
export function useIdle(ref: RefObject<HTMLElement | null>, delayMs = 3000): boolean {
  const [idle, setIdle] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let timer = window.setTimeout(() => setIdle(true), delayMs);
    const wake = (): void => {
      setIdle(false);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setIdle(true), delayMs);
    };
    el.addEventListener('pointermove', wake);
    el.addEventListener('pointerdown', wake);
    el.addEventListener('focusin', wake);
    return () => {
      window.clearTimeout(timer);
      el.removeEventListener('pointermove', wake);
      el.removeEventListener('pointerdown', wake);
      el.removeEventListener('focusin', wake);
    };
  }, [ref, delayMs]);

  return idle;
}
