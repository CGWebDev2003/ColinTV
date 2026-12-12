import type { Programme } from '../../shared/types';

type Span = Pick<Programme, 'start' | 'stop'>;
const MIN = 60_000;

/** Lokale Mitternacht von `base` plus `offsetDays` Tage (sommerzeitfest). */
export function dayStart(base: number, offsetDays: number): number {
  const d = new Date(base);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + offsetDays).getTime();
}

/** Position einer Sendung im Tagesraster in Minuten, an den Grenzen abgeschnitten; null außerhalb. */
export function blockLayout(p: Span, from: number, to: number): { offset: number; duration: number } | null {
  const start = Math.max(p.start, from);
  const stop = Math.min(p.stop, to);
  if (stop <= start) return null;
  return { offset: Math.round((start - from) / MIN), duration: Math.round((stop - start) / MIN) };
}

export interface RowWindow {
  scrollTop: number;
  viewport: number;
  rowHeight: number;
  count: number;
}

/** Zu rendernde Zeilen [first, last) für ein Fenster plus `overscan` Zeilen davor und danach. */
export function visibleRows({ scrollTop, viewport, rowHeight, count }: RowWindow, overscan = 5): { first: number; last: number } {
  if (rowHeight <= 0 || viewport <= 0) return { first: 0, last: Math.min(count, overscan * 3) };
  const first = Math.max(0, Math.floor(scrollTop / rowHeight) - overscan);
  const last = Math.min(count, Math.ceil((scrollTop + viewport) / rowHeight) + overscan);
  return { first, last };
}

/** Index der Sendung, die zu `at` läuft, sonst der zeitlich nächsten; -1 bei leerer Liste. */
export function nearestIndex(list: readonly Span[], at: number): number {
  let best = -1;
  let bestDistance = Number.POSITIVE_INFINITY;
  list.forEach((p, i) => {
    const distance = at < p.start ? p.start - at : at >= p.stop ? at - p.stop : -1;
    if (distance < bestDistance) {
      best = i;
      bestDistance = distance;
    }
  });
  return best;
}
