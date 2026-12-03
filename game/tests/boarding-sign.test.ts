import { describe, expect, it } from 'vitest';
import { BOARDING_SIGN_BOARD, BOARDING_SIGN_FACE, drawBoardingSign } from '../src/render/boarding-sign';
import { hasGlyphs } from '../src/render/sign-font';
import { createStation } from '../src/world/interiors';
import { createNeighborStation } from '../src/world/towns/neighbor';
import { STATION_FLOW_LAYOUT, NEIGHBOR_FLOW_LAYOUT, stationAlightingSign } from '../src/world/station-flow';
import { T, isSolidGround } from '../src/world/tiles';

describe('boarding sign', () => {
  it.each(['のりば', 'おりば'])('keeps %s inside the 3-tile sign face', text => {
    expect(hasGlyphs(text)).toBe(true);
    const ink: { x: number; y: number; w: number; h: number }[] = [];
    for (const slice of [0, 1, 2] as const) {
      const rects: { color: string; x: number; y: number; w: number; h: number }[] = [];
      let fill = '';
      const c = {
        save() {}, restore() {}, beginPath() {}, rect() {}, clip() {},
        set fillStyle(value: string) { fill = value; },
        fillRect(x: number, y: number, w: number, h: number) { rects.push({ color: fill, x, y, w, h }); },
      } as unknown as CanvasRenderingContext2D;
      drawBoardingSign(c, 100 + slice * 16, 200, slice, text);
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

describe('station arrival guide', () => {
  it.each([[createStation, STATION_FLOW_LAYOUT], [createNeighborStation, NEIGHBOR_FLOW_LAYOUT]] as const)('places both signs without blocking the train door', (create, layout) => {
    const area = create();
    const arrival = stationAlightingSign(layout);
    expect(area.ground[arrival.y * area.width + arrival.x]).toBe(T.ALIGHTING_SIGN);
    expect(area.ground[layout.platformTop * area.width + layout.doorX + 3]).toBe(T.BOARDING_SIGN);
    expect(area.ground[layout.platformTop * area.width + layout.doorX]).toBe(T.PLATFORM);
    expect(isSolidGround(T.ALIGHTING_SIGN)).toBe(true);
    expect(area.interactions.find(i => i.name === 'おりば')).toMatchObject({ ...arrival, solid: true, kind: 'sign' });
  });
});
