import { describe, expect, it } from 'vitest';
import { channelId, mergeChannels } from '../../electron/playlist/import';
import { entry } from './fixtures';

const ipEntry = entry('DAZN 1', { url: 'http://45.142.104.86/stream/25/index.m3u8' });

describe('channelId', () => {
  it('is stable for the same source, tvg-id and name', () => {
    expect(channelId('s1', entry('ZDF'), new Map())).toBe(channelId('s1', entry('ZDF'), new Map()));
  });
  it('gives duplicates distinct ids', () => {
    const seen = new Map<string, number>();
    const a = channelId('s1', entry('ZDF'), seen);
    const b = channelId('s1', entry('ZDF'), seen);
    expect(a).not.toBe(b);
    expect(b).toBe(`${a}-2`);
  });
});

describe('mergeChannels', () => {
  it('hides bare-IP entries on first import and puts them last', () => {
    const { channels, added } = mergeChannels([], 's1', [ipEntry, entry('Das Erste'), entry('ZDF')]);
    expect(added).toBe(3);
    expect(channels.map((c) => [c.name, c.number, c.hidden, c.hiddenReason])).toEqual([
      ['Das Erste', 1, false, null],
      ['ZDF', 2, false, null],
      ['DAZN 1', 3, true, 'ip'],
    ]);
  });

  it('keeps number, hidden and epgOverride on re-import and updates stream data', () => {
    const first = mergeChannels([], 's1', [entry('Das Erste'), entry('ZDF')]).channels;
    const zdf = first.find((c) => c.name === 'ZDF');
    if (!zdf) throw new Error('ZDF fehlt');
    const edited = first.map((c) =>
      c.id === zdf.id ? { ...c, number: 1, hidden: true, hiddenReason: 'user' as const, epgOverride: 'ZDF.de' } : { ...c, number: 2 },
    );
    const { channels } = mergeChannels(edited, 's1', [
      entry('Das Erste'),
      entry('ZDF', { url: 'https://neu.example/zdf.m3u8', tvgLogo: 'https://logo/zdf.png' }),
    ]);
    const again = channels.find((c) => c.id === zdf.id);
    expect(again).toMatchObject({ number: 1, hidden: true, hiddenReason: 'user', epgOverride: 'ZDF.de', url: 'https://neu.example/zdf.m3u8', logo: 'https://logo/zdf.png' });
  });

  it('does not re-hide an IP entry the user made visible', () => {
    const first = mergeChannels([], 's1', [ipEntry]).channels.map((c) => ({ ...c, hidden: false, hiddenReason: null }));
    const { channels } = mergeChannels(first, 's1', [ipEntry]);
    expect(channels[0]?.hidden).toBe(false);
  });

  it('hides bare-IP entries that appear in a later import', () => {
    const first = mergeChannels([], 's1', [entry('ZDF')]).channels;
    const { channels } = mergeChannels(first, 's1', [entry('ZDF'), ipEntry, entry('arte')]);
    expect(channels.map((c) => [c.name, c.number, c.hidden])).toEqual([
      ['ZDF', 1, false],
      ['arte', 2, false],
      ['DAZN 1', 3, true],
    ]);
  });

  it('drops removed entries and keeps numbers contiguous', () => {
    const first = mergeChannels([], 's1', [entry('A'), entry('B'), entry('C')]).channels;
    const { channels, removed } = mergeChannels(first, 's1', [entry('A'), entry('C')]);
    expect(removed).toBe(1);
    expect(channels.map((c) => [c.name, c.number])).toEqual([['A', 1], ['C', 2]]);
  });

  it('leaves channels of other sources untouched', () => {
    const other = mergeChannels([], 's2', [entry('Lokal')]).channels;
    const { channels } = mergeChannels(other, 's1', [entry('ZDF')]);
    expect(channels.map((c) => [c.sourceId, c.name, c.number])).toEqual([['s2', 'Lokal', 1], ['s1', 'ZDF', 2]]);
  });
});
