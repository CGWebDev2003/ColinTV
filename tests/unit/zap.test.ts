import { describe, expect, it } from 'vitest';
import { byNumber, neighbour, visibleChannels } from '../../src/lib/zap';
import { channel } from './fixtures';

const a = channel('a', 1);
const b = channel('b', 2, { hidden: true, hiddenReason: 'user' });
const c = channel('c', 3);
const d = channel('d', 4, { status: 'offline' });
const all = [a, b, c, d];
const favorites = [{ id: 'f1', name: 'Abends', channelIds: ['d', 'b', 'a'] }];

describe('visibleChannels', () => {
  it('returns visible channels in number order for "all"', () => {
    expect(visibleChannels([d, c, b, a], favorites, 'all').map((x) => x.id)).toEqual(['a', 'c', 'd']);
  });
  it('uses the favorite list order and skips hidden channels', () => {
    expect(visibleChannels(all, favorites, 'f1').map((x) => x.id)).toEqual(['d', 'a']);
  });
  it('falls back to all channels for an unknown list', () => {
    expect(visibleChannels(all, favorites, 'gone').map((x) => x.id)).toEqual(['a', 'c', 'd']);
  });
});

describe('neighbour', () => {
  const list = visibleChannels(all, favorites, 'all');
  it('moves forward and backward', () => {
    expect(neighbour(list, 'a', 1)?.id).toBe('c');
    expect(neighbour(list, 'c', -1)?.id).toBe('a');
  });
  it('wraps around at both ends', () => {
    expect(neighbour(list, 'd', 1)?.id).toBe('a');
    expect(neighbour(list, 'a', -1)?.id).toBe('d');
  });
  it('starts at the first channel when nothing plays or the current one is not in the list', () => {
    expect(neighbour(list, null, 1)?.id).toBe('a');
    expect(neighbour(list, 'b', 1)?.id).toBe('a');
  });
  it('returns null for an empty list', () => {
    expect(neighbour([], 'a', 1)).toBeNull();
  });
});

describe('byNumber', () => {
  it('finds a visible channel by its number', () => {
    expect(byNumber(all, 3)?.id).toBe('c');
  });
  it('returns null for hidden or missing numbers', () => {
    expect(byNumber(all, 2)).toBeNull();
    expect(byNumber(all, 99)).toBeNull();
  });
});
