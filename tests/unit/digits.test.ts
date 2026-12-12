import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DigitBuffer } from '../../src/lib/digits';

describe('DigitBuffer', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('1,2 → commit 12 after delay', () => {
    const onCommit = vi.fn();
    const buffer = new DigitBuffer(onCommit, 1500);
    expect(buffer.push(1)).toBe('1');
    vi.advanceTimersByTime(1000);
    expect(buffer.push(2)).toBe('12');
    vi.advanceTimersByTime(1499);
    expect(onCommit).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(onCommit).toHaveBeenCalledExactlyOnceWith(12);
    expect(buffer.value).toBe('');
  });

  it('Enter commits immediately', () => {
    const onCommit = vi.fn();
    const buffer = new DigitBuffer(onCommit);
    buffer.push(7);
    buffer.commit();
    expect(onCommit).toHaveBeenCalledExactlyOnceWith(7);
    vi.advanceTimersByTime(5000);
    expect(onCommit).toHaveBeenCalledOnce();
  });

  it('fifth digit ignored', () => {
    const onCommit = vi.fn();
    const buffer = new DigitBuffer(onCommit, 1500, 4);
    for (const d of [1, 2, 3, 4]) buffer.push(d);
    expect(buffer.push(5)).toBe('1234');
    buffer.commit();
    expect(onCommit).toHaveBeenCalledExactlyOnceWith(1234);
  });

  it('commit on an empty buffer does nothing', () => {
    const onCommit = vi.fn();
    const buffer = new DigitBuffer(onCommit);
    buffer.commit();
    expect(onCommit).not.toHaveBeenCalled();
  });

  it('clear drops the digits and the pending commit', () => {
    const onCommit = vi.fn();
    const buffer = new DigitBuffer(onCommit);
    buffer.push(3);
    buffer.clear();
    vi.advanceTimersByTime(5000);
    expect(onCommit).not.toHaveBeenCalled();
    expect(buffer.value).toBe('');
  });

  it('leading zero alone is ignored', () => {
    const onCommit = vi.fn();
    const buffer = new DigitBuffer(onCommit);
    expect(buffer.push(0)).toBe('');
    buffer.commit();
    expect(onCommit).not.toHaveBeenCalled();
  });
});
