import { describe, expect, it } from 'vitest';
import { BOARDING_SIGN_BOARD, BOARDING_SIGN_FACE, drawBoardingSign } from '../src/render/boarding-sign';
import { hasGlyphs } from '../src/render/sign-font';

describe('boarding sign', () => {
  it('uses the sign font and keeps every character dot inside the face of the 3-tile board', () => {
    expect(hasGlyphs('のりば')).toBe(true);
    const ink: { x: number; y: number; w: number; h: number }[] = [];
    for (const slice of [0, 1, 2] as const) {
      const rects: { color: string; x: number; y: number; w: number; h: number }[] = [];
      let fill = '';
      const c = {
        save() {}, restore() {}, beginPath() {}, rect() {}, clip() {},
        set fillStyle(value: string) { fill = value; },
        fillRect(x: number, y: number, w: number, h: number) { rects.push({ color: fill, x, y, w, h }); },
      } as unknown as CanvasRenderingContext2D;
      drawBoardingSign(c, 100 + slice * 16, 200, slice);
      for (const rect of rects.filter(r => !['#496a79', '#d6e6d6', '#486875'].includes(r.color))) {
        // 板の左端 (x=100) を 0 とした座標に直す。tile の外側にはみ出す分は clip で切られる。
        const x = Math.max(rect.x, 100 + slice * 16) - 100, right = Math.min(rect.x + rect.w, 100 + slice * 16 + 16) - 100;
        if (right > x) ink.push({ x, y: rect.y - 200, w: right - x, h: rect.h });
      }
    }
    expect(ink.length).toBeGreaterThan(30);
    const face = BOARDING_SIGN_FACE;
    for (const r of ink) {
      expect(r.x).toBeGreaterThanOrEqual(face.x);
      expect(r.y).toBeGreaterThanOrEqual(face.y);
      expect(r.x + r.w).toBeLessThanOrEqual(face.x + face.w);
      expect(r.y + r.h).toBeLessThanOrEqual(face.y + face.h);
    }
    expect(BOARDING_SIGN_BOARD.w).toBe(48);
  });
});
