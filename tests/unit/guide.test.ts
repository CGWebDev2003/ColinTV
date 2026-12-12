import { describe, expect, it } from 'vitest';
import { blockLayout, dayStart, nearestIndex, visibleRows } from '../../src/lib/guide';

const MIN = 60_000;

describe('dayStart', () => {
  it('liefert lokale Mitternacht, auch für folgende Tage', () => {
    const base = new Date(2026, 11, 12, 15, 30).getTime();
    expect(dayStart(base, 0)).toBe(new Date(2026, 11, 12, 0, 0).getTime());
    expect(dayStart(base, 1)).toBe(new Date(2026, 11, 13, 0, 0).getTime());
    expect(dayStart(base, 7)).toBe(new Date(2026, 11, 19, 0, 0).getTime());
  });
});

describe('blockLayout', () => {
  const from = 1_000 * MIN;
  const to = from + 24 * 60 * MIN;

  it('rechnet Start und Dauer in Minuten ab Tagesbeginn', () => {
    expect(blockLayout({ start: from + 90 * MIN, stop: from + 120 * MIN }, from, to)).toEqual({ offset: 90, duration: 30 });
  });

  it('schneidet an den Tagesgrenzen ab', () => {
    expect(blockLayout({ start: from - 30 * MIN, stop: from + 15 * MIN }, from, to)).toEqual({ offset: 0, duration: 15 });
    expect(blockLayout({ start: to - 10 * MIN, stop: to + 50 * MIN }, from, to)).toEqual({ offset: 1430, duration: 10 });
  });

  it('liefert null für Sendungen außerhalb des Tages', () => {
    expect(blockLayout({ start: to, stop: to + MIN }, from, to)).toBeNull();
    expect(blockLayout({ start: from - 2 * MIN, stop: from }, from, to)).toBeNull();
  });
});

describe('visibleRows', () => {
  it('liefert sichtbare Zeilen plus Überhang', () => {
    expect(visibleRows({ scrollTop: 0, viewport: 640, rowHeight: 64, count: 100 })).toEqual({ first: 0, last: 15 });
    expect(visibleRows({ scrollTop: 64 * 50, viewport: 640, rowHeight: 64, count: 100 })).toEqual({ first: 45, last: 65 });
  });

  it('bleibt innerhalb der Zeilenzahl und übersteht fehlende Maße', () => {
    expect(visibleRows({ scrollTop: 64 * 98, viewport: 640, rowHeight: 64, count: 100 })).toEqual({ first: 93, last: 100 });
    expect(visibleRows({ scrollTop: 0, viewport: 0, rowHeight: 0, count: 3 })).toEqual({ first: 0, last: 3 });
  });
});

describe('nearestIndex', () => {
  const list = [
    { start: 0, stop: 60 * MIN },
    { start: 60 * MIN, stop: 90 * MIN },
    { start: 120 * MIN, stop: 180 * MIN },
  ];

  it('findet die Sendung, die zum Zeitpunkt läuft', () => {
    expect(nearestIndex(list, 75 * MIN)).toBe(1);
    expect(nearestIndex(list, 0)).toBe(0);
  });

  it('nimmt sonst die zeitlich nächste Sendung', () => {
    expect(nearestIndex(list, 100 * MIN)).toBe(1);
    expect(nearestIndex(list, 115 * MIN)).toBe(2);
    expect(nearestIndex(list, 999 * MIN)).toBe(2);
    expect(nearestIndex([], 0)).toBe(-1);
  });
});
