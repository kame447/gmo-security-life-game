import { expect, it } from 'vitest';
import { buildWorld } from '../src/world';
import { SCHOOL_HALL } from '../src/world/school-layout';
import { T } from '../src/world/tiles';

// 左右の下駄箱は昇降口内に収め、中学は元の茶色床、高校は専用の白い床を保つ。
it('keeps both locker banks within each school entrance and on its intended floor', () => {
  const world = buildWorld();
  const corridors = [...world.areas.values()].filter(area => /^(school|high-school|school-preview-high-school)-corridor-1f$/.test(area.def.id) && area.def.surfaces);
  expect(corridors.length).toBeGreaterThan(0);
  for (const area of corridors) {
    const { cells, palette } = area.def.surfaces!;
    const expectedSurface = area.def.id.includes('high-school') ? 'floor-office-white' : null;
    const lockers = area.def.objects.filter(object => ['shelf', 'high-school-shoe-lockers'].includes(object.kind)
      && object.id?.includes('-entrance-lockers-'));
    expect(lockers, area.def.id).toHaveLength(2);
    for (const locker of lockers) {
      expect(locker.x, locker.id).toBeGreaterThanOrEqual(SCHOOL_HALL.lobbyLeft);
      expect(locker.x + locker.w, locker.id).toBeLessThanOrEqual(SCHOOL_HALL.lobbyRight + 1);
      expect(locker.y, locker.id).toBeGreaterThanOrEqual(SCHOOL_HALL.hallBottom);
      expect(locker.y + locker.h, locker.id).toBeLessThan(area.height);
      for (let y = locker.y; y < locker.y + locker.h; y++) for (let x = locker.x; x < locker.x + locker.w; x++) {
        const index = y * area.width + x, location = `${area.def.id} locker (${x}, ${y})`;
        expect(area.ground[index], location).toBe(T.FLOOR_CLASS);
        expect(cells[index] === 0 ? null : palette[cells[index] - 1], location).toBe(expectedSurface);
      }
    }
  }
});
