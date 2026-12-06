import { expect, it } from 'vitest';
import { TILE } from '../../src/core/coords';
import { TOWN_TRAIN_PROTOTYPE, type TownTrainConfig } from '../../src/town-train/config';
import { singleZone, upLineOffset } from '../../src/town-train/service';
import { buildWorld } from '../../src/world';
import type { RailDirection } from '../../src/world/rail-geometry';
import type { TownRailLayout } from '../../src/world/rail-layout';
import { TOWN_RAIL_LAYOUTS } from '../../src/world/rail-layouts';

// Original ascending exhaustive search, including its floating-point step accumulation.
function referenceOffset(layout: TownRailLayout, width: number, config: Readonly<TownTrainConfig>): number {
  const { left, right } = singleZone(layout), v = config.speedPixelsPerSecond, T = config.intervalSeconds, L = config.lengthPixels;
  const W = width * TILE, step = 0.05;
  const spacing = T * v, copies = Math.ceil((W + L) / spacing) + 1;
  const inZone = (direction: RailDirection, tt: number): boolean => {
    const p = ((tt % T) + T) % T * v;
    for (let k = 0; k < copies; k++) {
      const x = direction === 'down' ? -L + p + k * spacing : W - p - k * spacing;
      if (x + L > left && x < right) return true;
    }
    return false;
  };
  let best = 0, bestMargin = -1;
  for (let offset = 0; offset < T; offset += step) {
    let margin = Infinity, clash = false;
    for (let t = 0; t < T && !clash; t += step) {
      if (!inZone('down', t)) continue;
      if (inZone('up', t + offset)) { clash = true; break; }
      let k = 0;
      while (k < T && !inZone('up', t + offset + k) && !inZone('up', t + offset - k)) k += step;
      margin = Math.min(margin, k);
    }
    if (!clash && margin > bestMargin) { bestMargin = margin; best = offset; }
  }
  return Math.round(best / step) * step;
}

const world = buildWorld();
const cases = ['town-main', 'town-neighbor'].flatMap(id => {
  const width = world.areas.get(id)!.width;
  return [width, width + 16].flatMap(width => [30, 60, 90].map(period => ({ id, width, period })));
});

it.each(cases)('matches the original search for $id ($width tiles, $period seconds)', ({ id, width, period }) => {
  const config = { ...TOWN_TRAIN_PROTOTYPE, intervalSeconds: period };
  const layout = TOWN_RAIL_LAYOUTS[id];
  expect(upLineOffset(layout, width, config)).toBe(referenceOffset(layout, width, config));
}, 15000);
