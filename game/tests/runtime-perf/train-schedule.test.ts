import { expect, it } from 'vitest';
import { TOWN_TRAIN_PROTOTYPE } from '../../src/town-train/config';
import { TownTrainService, upLineOffset } from '../../src/town-train/service';
import { buildWorld } from '../../src/world';
import { townRailLayout } from '../../src/world/rail-layout';
import { TOWN_RAIL_LAYOUTS } from '../../src/world/rail-layouts';

it('keeps regular train positions identical to an independent schedule for both towns', () => {
  const world = buildWorld();
  const regular = new TownTrainService();
  const independent = new TownTrainService({ ...TOWN_TRAIN_PROTOTYPE });
  for (const id of ['town-main', 'town-neighbor']) {
    const area = world.areas.get(id)!;
    upLineOffset(TOWN_RAIL_LAYOUTS[id], area.width, TOWN_TRAIN_PROTOTYPE);
    for (let t = 0; t < TOWN_TRAIN_PROTOTYPE.intervalSeconds; t += 0.25) {
      expect(regular.frames(area, t)).toEqual(independent.frames(area, t));
    }
  }
});

it('keeps the schedule specific to the map width and train speed', () => {
  const layout = townRailLayout({ trackY: 20, trackRows: 2, building: { x: 50, w: 12 } });
  const independent = { ...TOWN_TRAIN_PROTOTYPE };
  const medium = upLineOffset(layout, 96, independent);
  const wide = upLineOffset(layout, 128, independent);
  expect(wide).not.toBe(medium);
  expect(upLineOffset(layout, 96, TOWN_TRAIN_PROTOTYPE)).toBe(medium);
  expect(upLineOffset(layout, 128, TOWN_TRAIN_PROTOTYPE)).toBe(wide);

  const slower = { ...independent, speedPixelsPerSecond: 100 };
  expect(upLineOffset(layout, 128, slower)).not.toBe(wide);
  expect(upLineOffset(layout, 128, TOWN_TRAIN_PROTOTYPE)).toBe(wide);
});
