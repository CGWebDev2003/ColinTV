import { describe, expect, it } from 'vitest';
import { dropIndex, dropPosition } from '../../src/lib/reorder';

describe('dropPosition (Senderplätze)', () => {
  it('moving up before a target takes the target number', () => {
    expect(dropPosition(5, 2, 'before')).toBe(2);
  });
  it('moving up after a target lands right behind it', () => {
    expect(dropPosition(5, 2, 'after')).toBe(3);
  });
  it('moving down before a target lands right in front of it', () => {
    expect(dropPosition(2, 5, 'before')).toBe(4);
  });
  it('moving down after a target takes the target number', () => {
    expect(dropPosition(2, 5, 'after')).toBe(5);
  });
  it('dropping onto itself keeps the number', () => {
    expect(dropPosition(3, 3, 'before')).toBe(3);
    expect(dropPosition(3, 3, 'after')).toBe(3);
  });
});

describe('dropIndex (Favoritenlisten)', () => {
  const ids = ['a', 'b', 'c', 'd'];
  it('computes the index after removing the dragged item', () => {
    expect(dropIndex(ids, 'd', 'b', 'before')).toBe(1);
    expect(dropIndex(ids, 'a', 'c', 'after')).toBe(2);
    expect(dropIndex(ids, 'a', 'd', 'after')).toBe(3);
    expect(dropIndex(ids, 'c', 'a', 'before')).toBe(0);
  });
  it('returns -1 for unknown ids', () => {
    expect(dropIndex(ids, 'x', 'a', 'before')).toBe(-1);
    expect(dropIndex(ids, 'a', 'x', 'before')).toBe(-1);
  });
});
