import { describe, expect, it } from 'vitest';
import { moveToPosition, renumber } from '../../shared/numbering';
import { channel } from './fixtures';

const ids = (list: { id: string }[]): string[] => list.map((c) => c.id);

describe('renumber', () => {
  it('sorts by number and assigns 1..n', () => {
    const out = renumber([channel('c', 9), channel('a', 2), channel('b', 5)]);
    expect(out.map((c) => [c.id, c.number])).toEqual([['a', 1], ['b', 2], ['c', 3]]);
  });
});

describe('moveToPosition', () => {
  const list = [channel('a', 1), channel('b', 2), channel('c', 3), channel('d', 4)];

  it('moves a channel to position 1 and shifts the rest', () => {
    const out = moveToPosition(list, 'c', 1);
    expect(ids(out)).toEqual(['c', 'a', 'b', 'd']);
    expect(out.map((c) => c.number)).toEqual([1, 2, 3, 4]);
  });

  it('moves a channel down', () => {
    expect(ids(moveToPosition(list, 'a', 3))).toEqual(['b', 'c', 'a', 'd']);
  });

  it('clamps positions outside 1..n', () => {
    expect(ids(moveToPosition(list, 'b', 99))).toEqual(['a', 'c', 'd', 'b']);
    expect(ids(moveToPosition(list, 'd', 0))).toEqual(['d', 'a', 'b', 'c']);
  });

  it('returns the list unchanged for an unknown id', () => {
    expect(ids(moveToPosition(list, 'x', 1))).toEqual(['a', 'b', 'c', 'd']);
  });
});
