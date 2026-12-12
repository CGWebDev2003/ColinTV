import { describe, expect, it } from 'vitest';
import { parseM3u } from '../../shared/m3u';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/156.0.0.0 Safari/537.36';

describe('parseM3u', () => {
  it('parses attributes and name', () => {
    const text = [
      '#EXTM3U x-tvg-url="https://example.org/guide.xml.gz"',
      '#EXTINF:-1 tvg-id="3sat.de@SD" tvg-name="3sat HD" tvg-logo="https://logo.example/3sat.png" group-title="General",3sat',
      'https://dash4.example/3sat/playlist.m3u8',
    ].join('\n');
    expect(parseM3u(text)).toEqual([
      {
        name: '3sat',
        url: 'https://dash4.example/3sat/playlist.m3u8',
        tvgId: '3sat.de@SD',
        tvgName: '3sat HD',
        tvgLogo: 'https://logo.example/3sat.png',
        groupTitle: 'General',
        headers: {},
        fallbacks: [],
      },
    ]);
  });

  it('takes the name after the first comma outside quotes', () => {
    const text = [
      '#EXTM3U',
      `#EXTINF:-1 tvg-id="AXNBlack.de@SD" http-user-agent="${UA}" group-title="Movies",AXN Black (Germany)`,
      'http://example.org/stream/35/index.m3u8',
    ].join('\n');
    const [entry] = parseM3u(text);
    expect(entry?.name).toBe('AXN Black (Germany)');
    expect(entry?.groupTitle).toBe('Movies');
    expect(entry?.headers.userAgent).toBe(UA);
  });

  it('reads #EXTVLCOPT referrer and user agent and lets them override attributes', () => {
    const text = [
      '#EXTM3U',
      '#EXTINF:-1 tvg-id="a.de" http-user-agent="Old",Kanal A',
      '#EXTVLCOPT:http-referrer=https://a.tv/',
      '#EXTVLCOPT:http-user-agent=X',
      'https://a.tv/live.m3u8',
    ].join('\n');
    expect(parseM3u(text)[0]?.headers).toEqual({ referrer: 'https://a.tv/', userAgent: 'X' });
  });

  it('accepts http-referer spelling as attribute', () => {
    const text = ['#EXTM3U', '#EXTINF:-1 http-referrer="https://r.example/",Kanal R', 'https://r.example/x.m3u8'].join('\n');
    expect(parseM3u(text)[0]?.headers.referrer).toBe('https://r.example/');
  });

  it('handles CRLF, BOM, blank lines and unknown comments like LF', () => {
    const lf = ['#EXTM3U', '#EXTINF:-1 tvg-id="b.de" group-title="News",Kanal B', 'https://b.example/b.m3u8'].join('\n');
    const crlf = '\uFEFF' + ['#EXTM3U', '', '#EXTINF:-1 tvg-id="b.de" group-title="News",Kanal B', '#EXTGRP:Ignored', '', 'https://b.example/b.m3u8', ''].join('\r\n');
    expect(parseM3u(crlf)).toEqual(parseM3u(lf));
  });

  it('falls back to tvg-name, then the URL host when the name is missing', () => {
    const text = [
      '#EXTM3U',
      '#EXTINF:-1 tvg-name="Name aus TVG",',
      'https://c.example/c.m3u8',
      '#EXTINF:-1,',
      'https://d.example/d.m3u8',
    ].join('\n');
    expect(parseM3u(text).map((e) => e.name)).toEqual(['Name aus TVG', 'd.example']);
  });

  it('accepts a URL without preceding #EXTINF', () => {
    const text = ['#EXTM3U', 'https://e.example/live/e.m3u8'].join('\n');
    expect(parseM3u(text)[0]).toMatchObject({ name: 'e.example', url: 'https://e.example/live/e.m3u8', tvgId: '' });
  });

  it('rejects input that is not an M3U playlist', () => {
    expect(() => parseM3u('<html><body>Not found</body></html>')).toThrow('Keine gültige M3U-Playlist');
  });

  it('rejects a playlist without entries', () => {
    expect(() => parseM3u('#EXTM3U\n')).toThrow('Die Playlist enthält keine Sender');
  });
});
