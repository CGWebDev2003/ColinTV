import { describe, expect, it } from 'vitest';
import { minutesLeft, progressOf } from '../../src/lib/epg';

const p = { start: 1_000_000, stop: 1_000_000 + 60 * 60_000 };

describe('progressOf', () => {
  it('liefert den Anteil der abgelaufenen Zeit', () => {
    expect(progressOf(p, p.start)).toBe(0);
    expect(progressOf(p, p.start + 15 * 60_000)).toBeCloseTo(0.25);
    expect(progressOf(p, p.stop)).toBe(1);
  });

  it('begrenzt auf 0 … 1 und übersteht Sendungen ohne Dauer', () => {
    expect(progressOf(p, p.start - 1)).toBe(0);
    expect(progressOf(p, p.stop + 1)).toBe(1);
    expect(progressOf({ start: 5, stop: 5 }, 5)).toBe(1);
  });
});

describe('minutesLeft', () => {
  it('rundet die Restzeit auf volle Minuten auf', () => {
    expect(minutesLeft(p, p.start)).toBe(60);
    expect(minutesLeft(p, p.stop - 30_000)).toBe(1);
    expect(minutesLeft(p, p.stop + 5)).toBe(0);
  });
});
