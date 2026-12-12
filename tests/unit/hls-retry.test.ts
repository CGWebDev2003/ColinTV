import { describe, expect, it } from 'vitest';
import { shouldRetryFragment } from '../../src/lib/hlsRetry';

const cfg = { maxNumRetry: 4, retryDelayMs: 500, maxRetryDelayMs: 4000 };
const resp = (code: number): { code: number; text: string; url: string } => ({ code, text: '', url: 'https://cdn.example/seg.ts' });

describe('shouldRetryFragment', () => {
  it('retries transient 400 responses of just-in-time packagers', () => {
    expect(shouldRetryFragment(cfg, 0, false, resp(400), false)).toBe(true);
  });
  it('retries 429 rate limits', () => {
    expect(shouldRetryFragment(cfg, 1, false, resp(429), false)).toBe(true);
  });
  it('keeps hls.js defaults for other errors', () => {
    expect(shouldRetryFragment(cfg, 0, false, resp(404), false)).toBe(false);
    expect(shouldRetryFragment(cfg, 0, false, resp(503), true)).toBe(true);
  });
  it('stops after the retry budget', () => {
    expect(shouldRetryFragment(cfg, 4, false, resp(400), false)).toBe(false);
    expect(shouldRetryFragment(null, 0, false, resp(400), false)).toBe(false);
  });
});
