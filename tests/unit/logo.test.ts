import { describe, expect, it } from 'vitest';
import { logoUrl, parseLogoRequest } from '../../shared/logo';
import { sniffImageType } from '../../electron/logos/sniff';

describe('logo URLs', () => {
  it('round-trips a remote logo URL', () => {
    const remote = 'https://upload.wikimedia.org/a/b/3sat 2019.svg?x=1&y=2';
    expect(parseLogoRequest(logoUrl(remote))).toBe(remote);
  });
  it('returns an empty string for empty logos', () => {
    expect(logoUrl('')).toBe('');
  });
  it('rejects non-http targets', () => {
    expect(parseLogoRequest(logoUrl('file:///etc/passwd'))).toBeNull();
    expect(parseLogoRequest('colintv-logo://logo/')).toBeNull();
  });
});

describe('sniffImageType', () => {
  it('detects common formats', () => {
    expect(sniffImageType(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toEqual({ mime: 'image/png', ext: 'png' });
    expect(sniffImageType(Buffer.from([0xff, 0xd8, 0xff, 0xe0]))).toEqual({ mime: 'image/jpeg', ext: 'jpg' });
    expect(sniffImageType(Buffer.from('GIF89a'))).toEqual({ mime: 'image/gif', ext: 'gif' });
    expect(sniffImageType(Buffer.from('RIFF\u0000\u0000\u0000\u0000WEBPVP8 '))).toEqual({ mime: 'image/webp', ext: 'webp' });
    expect(sniffImageType(Buffer.from('\n<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg"></svg>'))).toEqual({ mime: 'image/svg+xml', ext: 'svg' });
    expect(sniffImageType(Buffer.from([0x00, 0x00, 0x01, 0x00, 0x01, 0x00]))).toEqual({ mime: 'image/x-icon', ext: 'ico' });
  });
  it('rejects HTML and unknown data', () => {
    expect(sniffImageType(Buffer.from('<!doctype html><html></html>'))).toBeNull();
    expect(sniffImageType(Buffer.from('hello'))).toBeNull();
  });
});
