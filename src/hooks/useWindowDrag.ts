import { useEffect, useState, type RefObject } from 'react';

/** Ab dieser Zeigerbewegung (px) wird aus einem Klick ein Ziehen. */
const DRAG_THRESHOLD = 4;
/** Bedienelemente behalten ihre Maus: Ziehen startet nur auf dem Bild. */
const INTERACTIVE = 'button, input, select, textarea, a, [role="menu"]';

interface Pointer {
  id: number;
  x: number;
  y: number;
  dragging: boolean;
}

/**
 * Miniplayer am Bild verschieben: meldet den Zeigerversatz seit dem Drücken in Bildschirmkoordinaten
 * an den Main-Prozess, der das Fenster bewegt. Liefert true, solange gezogen wird.
 */
export function useWindowDrag(ref: RefObject<HTMLElement | null>, enabled: boolean): boolean {
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || !enabled) return;
    const mini = window.colintv.mini;
    let pointer: Pointer | null = null;
    let frame = 0;
    let offset = { dx: 0, dy: 0 };

    const send = (): void => {
      frame = 0;
      void mini.dragMove(offset.dx, offset.dy);
    };

    const onDown = (e: PointerEvent): void => {
      if (e.button !== 0 || pointer || (e.target instanceof Element && e.target.closest(INTERACTIVE))) return;
      pointer = { id: e.pointerId, x: e.screenX, y: e.screenY, dragging: false };
    };

    const onMove = (e: PointerEvent): void => {
      if (!pointer || e.pointerId !== pointer.id) return;
      offset = { dx: e.screenX - pointer.x, dy: e.screenY - pointer.y };
      if (!pointer.dragging) {
        if (Math.hypot(offset.dx, offset.dy) < DRAG_THRESHOLD) return;
        pointer.dragging = true;
        el.setPointerCapture(e.pointerId);
        setDragging(true);
        void mini.dragStart();
      }
      if (!frame) frame = requestAnimationFrame(send);
    };

    const onUp = (e: PointerEvent): void => {
      if (!pointer || e.pointerId !== pointer.id) return;
      const wasDragging = pointer.dragging;
      pointer = null;
      if (!wasDragging) return;
      if (frame) {
        cancelAnimationFrame(frame);
        send();
      }
      if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
      setDragging(false);
      void mini.dragEnd();
    };

    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerup', onUp);
    el.addEventListener('pointercancel', onUp);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      if (pointer?.dragging) void mini.dragEnd();
      setDragging(false);
      el.removeEventListener('pointerdown', onDown);
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerup', onUp);
      el.removeEventListener('pointercancel', onUp);
    };
  }, [ref, enabled]);

  return dragging;
}
