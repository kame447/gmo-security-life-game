import { describe, expect, it } from 'vitest';
import { BOARDING_SIGN_BOARD, BOARDING_SIGN_FACE, drawBoardingSign } from '../src/render/boarding-sign';

describe('boarding sign', () => {
  it('draws every character pixel inside the sign face, which stays inside the 16px tile', () => {
    const rects: { color: string; x: number; y: number; w: number; h: number }[] = [];
    drawBoardingSign((color, x, y, w = 1, h = 1) => rects.push({ color, x, y, w, h }));
    const ink = rects.filter(rect => rect.color === '#294754');
    expect(ink.length).toBeGreaterThan(20);
    const face = BOARDING_SIGN_FACE;
    for (const rect of ink) {
      expect(rect.x).toBeGreaterThanOrEqual(face.x);
      expect(rect.y).toBeGreaterThanOrEqual(face.y);
      expect(rect.x + rect.w).toBeLessThanOrEqual(face.x + face.w);
      expect(rect.y + rect.h).toBeLessThanOrEqual(face.y + face.h);
    }
    const board = BOARDING_SIGN_BOARD;
    expect(board.x + board.w).toBeLessThanOrEqual(16);
    for (const rect of rects) expect(rect.x >= 0 && rect.y >= 0 && rect.x + rect.w <= 16 && rect.y + rect.h <= 16).toBe(true);
  });
});
