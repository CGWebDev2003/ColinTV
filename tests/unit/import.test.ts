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

  describe('keeps user data when upstream renames a channel', () => {
    const curate = (channels: ReturnType<typeof mergeChannels>['channels'], name: string) =>
      channels.map((c) =>
        c.name === name
          ? { ...c, number: 1, hidden: true, hiddenReason: 'user' as const, epgOverride: 'Manuell.de' }
          : { ...c, number: c.number + 1 },
      );

    it('same tvg-id, new quality suffix → same id, number, hidden and EPG mapping', () => {
      const first = mergeChannels([], 's1', [entry('Das Erste'), entry('ZDF (720p)', { tvgId: 'ZDF.de@SD' })]).channels;
      const zdf = first.find((c) => c.name === 'ZDF (720p)');
      const { channels, added, removed } = mergeChannels(curate(first, 'ZDF (720p)'), 's1', [
        entry('Das Erste'),
        entry('ZDF (1080p)', { tvgId: 'ZDF.de@SD' }),
      ]);
      expect([added, removed]).toEqual([0, 0]);
      expect(channels.find((c) => c.name === 'ZDF (1080p)')).toMatchObject({ id: zdf?.id, number: 1, hidden: true, hiddenReason: 'user', epgOverride: 'Manuell.de' });
    });

    it('no tvg-id, same stream URL → same id', () => {
      const url = 'https://cdn.example/rbb/index.m3u8';
      const first = mergeChannels([], 's1', [entry('rbb [Geo-blocked]', { tvgId: '', url })]).channels;
      const { channels } = mergeChannels(curate(first, 'rbb [Geo-blocked]'), 's1', [entry('rbb (1080p)', { tvgId: '', url })]);
      expect(channels).toHaveLength(1);
      expect(channels[0]).toMatchObject({ id: first[0]?.id, name: 'rbb (1080p)', number: 1, epgOverride: 'Manuell.de' });
    });

    it('no tvg-id, new URL, same name apart from tags → same id', () => {
      const first = mergeChannels([], 's1', [entry('Welt (720p) [Not 24/7]', { tvgId: '' })]).channels;
      const { channels } = mergeChannels(curate(first, 'Welt (720p) [Not 24/7]'), 's1', [entry('Welt (1080p)', { tvgId: '', url: 'https://neu.example/welt.m3u8' })]);
      expect(channels).toHaveLength(1);
      expect(channels[0]).toMatchObject({ id: first[0]?.id, url: 'https://neu.example/welt.m3u8', epgOverride: 'Manuell.de' });
    });

    it('ambiguous tvg-id is not used to pair channels', () => {
      const first = mergeChannels([], 's1', [
        entry('Sport 1', { tvgId: 'Sport.de', url: 'https://a.example/1.m3u8' }),
        entry('Sport 2', { tvgId: 'Sport.de', url: 'https://a.example/2.m3u8' }),
      ]).channels;
      const { channels } = mergeChannels(first, 's1', [
        entry('Sport Eins', { tvgId: 'Sport.de', url: 'https://b.example/x.m3u8' }),
        entry('Sport Zwei', { tvgId: 'Sport.de', url: 'https://b.example/y.m3u8' }),
      ]);
      expect(channels.map((c) => c.name)).toEqual(['Sport Eins', 'Sport Zwei']);
      expect(channels.some((c) => first.some((f) => f.id === c.id))).toBe(false);
    });
  });

  it('leaves channels of other sources untouched', () => {
    const other = mergeChannels([], 's2', [entry('Lokal')]).channels;
    const { channels } = mergeChannels(other, 's1', [entry('ZDF')]);
    expect(channels.map((c) => [c.sourceId, c.name, c.number])).toEqual([['s2', 'Lokal', 1], ['s1', 'ZDF', 2]]);
  });
});

describe('mergeChannels with fallback addresses', () => {
  const alt = (url: string): { url: string; headers: Record<string, never> } => ({ url, headers: {} });
  const zdf = (fallbacks: string[], url = 'https://zdf.example/live.m3u8'): ReturnType<typeof entry> =>
    entry('ZDF', { url, fallbacks: fallbacks.map(alt) });

  it('takes over cleaned fallbacks and starts without a remembered address', () => {
    const { channels } = mergeChannels([], 's1', [zdf(['https://alt.example/zdf.m3u8', 'http://10.0.0.1/zdf.m3u8', 'https://zdf.example/live.m3u8'])]);
    expect(channels[0]).toMatchObject({ fallbacks: [alt('https://alt.example/zdf.m3u8')], preferredUrl: null });
  });

  it('keeps the remembered address on reload while it still belongs to the channel', () => {
    const first = mergeChannels([], 's1', [zdf(['https://alt1.example/z.m3u8', 'https://alt2.example/z.m3u8'])]).channels;
    const remembered = first.map((c) => ({ ...c, preferredUrl: 'https://alt2.example/z.m3u8' }));
    const reordered = mergeChannels(remembered, 's1', [zdf(['https://alt2.example/z.m3u8', 'https://alt3.example/z.m3u8'])]).channels;
    expect(reordered[0]).toMatchObject({ id: first[0]?.id, preferredUrl: 'https://alt2.example/z.m3u8' });
    const dropped = mergeChannels(remembered, 's1', [zdf(['https://alt3.example/z.m3u8'])]).channels;
    expect(dropped[0]).toMatchObject({ id: first[0]?.id, preferredUrl: null, fallbacks: [alt('https://alt3.example/z.m3u8')] });
  });

  it('forgets the remembered address when it became the main address', () => {
    const first = mergeChannels([], 's1', [zdf(['https://alt.example/z.m3u8'])]).channels.map((c) => ({ ...c, preferredUrl: 'https://alt.example/z.m3u8' }));
    const { channels } = mergeChannels(first, 's1', [zdf(['https://zdf.example/live.m3u8'], 'https://alt.example/z.m3u8')]);
    expect(channels[0]).toMatchObject({ url: 'https://alt.example/z.m3u8', fallbacks: [alt('https://zdf.example/live.m3u8')], preferredUrl: null });
  });
});
