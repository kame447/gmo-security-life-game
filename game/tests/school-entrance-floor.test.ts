import { expect, it } from 'vitest';
import { buildWorld } from '../src/world';

// 昇降口の左右の本棚は、どちらも茶色の床（白いタイルの surface がないマス）の上に置く。
it('keeps both entrance shelves on the brown entrance floor of every school', () => {
  const world = buildWorld();
  const corridors = [...world.areas.values()].filter(area => /^(school|high-school|school-preview-high-school)-corridor-1f$/.test(area.def.id) && area.def.surfaces);
  expect(corridors.length).toBeGreaterThan(0);
  for (const area of corridors) {
    const { cells } = area.def.surfaces!;
    const shelves = area.def.objects.filter(object => object.kind === 'shelf' && object.id?.includes('-entrance-lockers-'));
    expect(shelves, area.def.id).toHaveLength(2);
    for (const shelf of shelves) for (let x = shelf.x; x < shelf.x + (shelf.w ?? 1); x++) {
      expect(cells[shelf.y * area.width + x], `${area.def.id} shelf (${x}, ${shelf.y})`).toBe(0);
    }
  }
});
