import type { Programme } from '../../shared/types';

type Span = Pick<Programme, 'start' | 'stop'>;

/** Anteil der abgelaufenen Sendezeit (0 … 1). */
export function progressOf(p: Span, at: number): number {
  const length = p.stop - p.start;
  if (length <= 0) return at >= p.start ? 1 : 0;
  return Math.min(1, Math.max(0, (at - p.start) / length));
}

/** Restzeit in ganzen Minuten (aufgerundet, nie negativ). */
export function minutesLeft(p: Span, at: number): number {
  return Math.max(0, Math.ceil((p.stop - at) / 60_000));
}
