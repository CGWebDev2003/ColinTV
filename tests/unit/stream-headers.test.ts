import { describe, expect, it } from 'vitest';
import { withCorsHeaders, withStreamRequestHeaders } from '../../electron/streams/headers';

describe('withStreamRequestHeaders', () => {
  it('sets referer, origin and user agent from the active channel', () => {
    const out = withStreamRequestHeaders({ 'User-Agent': 'Electron', Accept: '*/*', Origin: 'null' }, { referrer: 'https://a.tv/player/', userAgent: 'VLC/3.0' });
    expect(out).toEqual({ 'User-Agent': 'VLC/3.0', Accept: '*/*', Referer: 'https://a.tv/player/', Origin: 'https://a.tv' });
  });

  it('leaves headers alone without channel headers', () => {
    expect(withStreamRequestHeaders({ Accept: '*/*' }, {})).toEqual({ Accept: '*/*' });
  });

  it('ignores an invalid referrer for the origin header', () => {
    expect(withStreamRequestHeaders({}, { referrer: 'kaputt' })).toEqual({ Referer: 'kaputt' });
  });
});

describe('withCorsHeaders', () => {
  it('replaces existing CORS headers case-insensitively', () => {
    const out = withCorsHeaders({ 'access-control-allow-origin': ['https://other.site'], 'Content-Type': ['application/vnd.apple.mpegurl'] });
    expect(out).toEqual({
      'Content-Type': ['application/vnd.apple.mpegurl'],
      'Access-Control-Allow-Origin': ['*'],
      'Access-Control-Allow-Headers': ['*'],
      'Access-Control-Expose-Headers': ['*'],
    });
  });

  it('adds CORS headers when missing', () => {
    expect(withCorsHeaders(undefined)['Access-Control-Allow-Origin']).toEqual(['*']);
  });
});
