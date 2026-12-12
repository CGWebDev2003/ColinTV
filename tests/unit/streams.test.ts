import { describe, expect, it } from 'vitest';
import { formatFallback, parseM3u } from '../../shared/m3u';
import { allStreams, cleanFallbacks, MAX_FALLBACKS, playOrder, validPreferredUrl } from '../../shared/streams';
import { nextAfterFailure, startCycle, type FailureStep, type StreamCycle } from '../../src/lib/streamCycle';
import { channel } from './fixtures';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/156.0.0.0 Safari/537.36';
const v = (url: string): { url: string; headers: Record<string, never> } => ({ url, headers: {} });

describe('#COLINTV-FALLBACK in M3U', () => {
  it('reads fallback addresses with their own headers, in order', () => {
    const [zdf, arte] = parseM3u(
      [
        '#EXTM3U',
        '#EXTINF:-1 tvg-id="ZDF.de",ZDF',
        '#EXTVLCOPT:http-referrer=https://www.zdf.de/',
        `#COLINTV-FALLBACK:https://alt1.example/zdf.m3u8 http-referrer="https://alt.example/" http-user-agent="${UA}"`,
        '#COLINTV-FALLBACK:https://alt2.example/hls/,1080,720,.csmil/master.m3u8',
        'https://zdf.example/live.m3u8',
        '#EXTINF:-1 tvg-id="arte.de",arte',
        'https://arte.example/live.m3u8',
      ].join('\n'),
    );
    expect(zdf?.headers).toEqual({ referrer: 'https://www.zdf.de/' });
    expect(zdf?.fallbacks).toEqual([
      { url: 'https://alt1.example/zdf.m3u8', headers: { referrer: 'https://alt.example/', userAgent: UA } },
      { url: 'https://alt2.example/hls/,1080,720,.csmil/master.m3u8', headers: {} },
    ]);
    expect(arte?.fallbacks).toEqual([]);
  });

  it('ignores fallback lines outside an entry and without an http(s) address', () => {
    const entries = parseM3u(
      [
        '#EXTM3U',
        '#COLINTV-FALLBACK:https://lost.example/x.m3u8',
        '#EXTINF:-1,A',
        '#COLINTV-FALLBACK:rtmp://alt.example/live',
        '#COLINTV-FALLBACK:',
        'https://a.example/live.m3u8',
      ].join('\n'),
    );
    expect(entries.map((e) => [e.name, e.fallbacks])).toEqual([['A', []]]);
  });

  it('formatFallback writes lines that parse back to the same address and headers', () => {
    const variant = { url: 'https://alt.example/a b.m3u8', headers: { referrer: 'https://ref.example/"x"', userAgent: UA } };
    const line = formatFallback(variant);
    expect(line).toBe(`#COLINTV-FALLBACK:https://alt.example/a%20b.m3u8 http-referrer="https://ref.example/x" http-user-agent="${UA}"`);
    const [e] = parseM3u(`#EXTM3U\n#EXTINF:-1,A\n${line}\nhttps://a.example/live.m3u8\n`);
    expect(e?.fallbacks).toEqual([{ url: 'https://alt.example/a%20b.m3u8', headers: { referrer: 'https://ref.example/x', userAgent: UA } }]);
    expect(formatFallback(v('https://plain.example/x.m3u8'))).toBe('#COLINTV-FALLBACK:https://plain.example/x.m3u8');
  });
});

describe('stream order', () => {
  const zdf = channel('zdf', 1, {
    url: 'https://main.example/zdf.m3u8',
    headers: { referrer: 'https://www.zdf.de/' },
    fallbacks: [v('https://alt1.example/zdf.m3u8'), v('https://alt2.example/zdf.m3u8')],
  });

  it('allStreams lists the main address first, with its headers', () => {
    expect(allStreams(zdf)).toEqual([
      { url: 'https://main.example/zdf.m3u8', headers: { referrer: 'https://www.zdf.de/' } },
      v('https://alt1.example/zdf.m3u8'),
      v('https://alt2.example/zdf.m3u8'),
    ]);
  });

  it('playOrder tries the remembered address first and keeps the rest in playlist order', () => {
    expect(playOrder(zdf).map((s) => s.url)).toEqual(['https://main.example/zdf.m3u8', 'https://alt1.example/zdf.m3u8', 'https://alt2.example/zdf.m3u8']);
    expect(playOrder({ ...zdf, preferredUrl: 'https://alt2.example/zdf.m3u8' }).map((s) => s.url)).toEqual([
      'https://alt2.example/zdf.m3u8',
      'https://main.example/zdf.m3u8',
      'https://alt1.example/zdf.m3u8',
    ]);
    expect(playOrder({ ...zdf, preferredUrl: 'https://weg.example/x.m3u8' }).map((s) => s.url)[0]).toBe('https://main.example/zdf.m3u8');
  });

  it('cleanFallbacks drops bare IPs, duplicates and the main address and caps the list', () => {
    const many = Array.from({ length: MAX_FALLBACKS + 5 }, (_, i) => v(`https://alt${i}.example/x.m3u8`));
    expect(cleanFallbacks('https://main.example/x.m3u8', [v('https://main.example/x.m3u8'), v('http://45.142.104.86/live.m3u8'), v('https://a.example/x.m3u8'), v('https://a.example/x.m3u8')])).toEqual([
      v('https://a.example/x.m3u8'),
    ]);
    expect(cleanFallbacks('https://main.example/x.m3u8', many)).toHaveLength(MAX_FALLBACKS);
  });

  it('validPreferredUrl keeps only fallback addresses of the channel', () => {
    expect(validPreferredUrl(zdf, 'https://alt1.example/zdf.m3u8')).toBe('https://alt1.example/zdf.m3u8');
    expect(validPreferredUrl(zdf, 'https://main.example/zdf.m3u8')).toBeNull();
    expect(validPreferredUrl(zdf, 'https://fremd.example/x.m3u8')).toBeNull();
    expect(validPreferredUrl(zdf, null)).toBeNull();
  });
});

describe('streamCycle', () => {
  const DELAYS = [1000, 3000] as const;

  /** Lässt jeden Versuch scheitern und protokolliert die Schritte bis offline. */
  function failAll(count: number, from: StreamCycle = startCycle()): string[] {
    const log: string[] = [`try ${from.index}`];
    let cycle = from;
    for (let guard = 0; guard < 50; guard++) {
      const step: FailureStep = nextAfterFailure(cycle, count, DELAYS);
      if (step.kind === 'offline') return [...log, 'offline'];
      if (step.kind === 'wait') log.push(`wait ${step.delayMs}`);
      cycle = step.cycle;
      log.push(`try ${cycle.index}`);
    }
    throw new Error('endet nicht');
  }

  it('with one address: first attempt plus one retry per delay, then offline (as before)', () => {
    expect(failAll(1)).toEqual(['try 0', 'wait 1000', 'try 0', 'wait 3000', 'try 0', 'offline']);
  });

  it('with several addresses: moves on at once, waits only after a full round', () => {
    expect(failAll(3)).toEqual([
      'try 0', 'try 1', 'try 2',
      'wait 1000', 'try 0', 'try 1', 'try 2',
      'wait 3000', 'try 0', 'try 1', 'try 2',
      'offline',
    ]);
  });

  it('after a dropout of a playing fallback, tries the others and comes back to it', () => {
    expect(failAll(3, startCycle(1)).slice(0, 5)).toEqual(['try 1', 'try 2', 'try 0', 'wait 1000', 'try 1']);
  });
});
