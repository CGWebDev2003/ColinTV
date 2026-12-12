import { describe, expect, it } from 'vitest';
import { isBareIpUrl } from '../../shared/net';

describe('isBareIpUrl', () => {
  it('detects IPv4 hosts', () => {
    expect(isBareIpUrl('http://45.142.104.86/stream/25/index.m3u8')).toBe(true);
    expect(isBareIpUrl('http://46.244.99.71:8181/stream/35/index.m3u8')).toBe(true);
  });
  it('detects IPv6 hosts', () => {
    expect(isBareIpUrl('http://[2001:db8::1]:8080/x')).toBe(true);
  });
  it('ignores host names', () => {
    expect(isBareIpUrl('https://zdf.de/x.m3u8')).toBe(false);
    expect(isBareIpUrl('https://1-2-3.example/x.m3u8')).toBe(false);
  });
  it('returns false for invalid URLs', () => {
    expect(isBareIpUrl('not a url')).toBe(false);
  });
});
