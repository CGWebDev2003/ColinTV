import { describe, expect, it } from 'vitest';
import { defaultMiniBounds, fitMiniBounds, MINI_CONTENT, MINI_MARGIN } from '../../electron/mini/geometry';

const AREA = { x: 0, y: 0, width: 1920, height: 1040 };
const FRAME = { width: 16, height: 39 };

describe('defaultMiniBounds', () => {
  it('places a 400×225 picture plus window frame at the bottom right of the work area', () => {
    expect(MINI_CONTENT).toEqual({ width: 400, height: 225 });
    expect(defaultMiniBounds(AREA, FRAME)).toEqual({
      x: 1920 - MINI_MARGIN - 416,
      y: 1040 - MINI_MARGIN - 264,
      width: 416,
      height: 264,
    });
  });

  it('respects the offset of a second display', () => {
    const second = { x: -1280, y: 200, width: 1280, height: 984 };
    expect(defaultMiniBounds(second, { width: 0, height: 0 })).toEqual({ x: -1280 + 1280 - 24 - 400, y: 200 + 984 - 24 - 225, width: 400, height: 225 });
  });
});

describe('fitMiniBounds', () => {
  it('keeps bounds that lie inside the work area', () => {
    const saved = { x: 100, y: 80, width: 656, height: 399 };
    expect(fitMiniBounds(saved, AREA, FRAME)).toEqual(saved);
  });

  it('pushes bounds back onto the screen, e.g. after a monitor was unplugged', () => {
    expect(fitMiniBounds({ x: 2500, y: -300, width: 416, height: 264 }, AREA, FRAME)).toEqual({ x: 1920 - 416, y: 0, width: 416, height: 264 });
    expect(fitMiniBounds({ x: -900, y: 1200, width: 416, height: 264 }, AREA, FRAME)).toEqual({ x: 0, y: 1040 - 264, width: 416, height: 264 });
  });

  it('shrinks bounds larger than the work area and keeps the picture at 16:9', () => {
    const fitted = fitMiniBounds({ x: 0, y: 0, width: 1600 + 16, height: 900 + 39 }, { x: 0, y: 0, width: 1280, height: 680 }, FRAME);
    const content = { width: fitted.width - FRAME.width, height: fitted.height - FRAME.height };
    expect(fitted.height).toBeLessThanOrEqual(680);
    expect(fitted.width).toBeLessThanOrEqual(1280);
    expect(Math.abs(content.width / content.height - 16 / 9)).toBeLessThan(0.01);
    expect(fitted.x).toBeGreaterThanOrEqual(0);
    expect(fitted.y).toBeGreaterThanOrEqual(0);
  });
});
