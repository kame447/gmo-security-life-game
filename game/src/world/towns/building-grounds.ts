import { isExteriorBuilding, objectGroundFootprint } from '../../core/object-geometry';
import type { ObjectDef } from '../../core/types';
import { T } from '../tiles';

/** Narrow service lanes run behind the wall footprint, underneath its upper-floor artwork. */
export function layBuildingWalkways(ground: Uint8Array, width: number, height: number, objects: readonly ObjectDef[]): void {
  const blocked = new Uint8Array(ground.length);
  for (const object of objects) {
    if (!object.solid) continue;
    const foot = objectGroundFootprint(object);
    for (let y = Math.max(0, foot.y); y < Math.min(height, foot.y + foot.h); y++) {
      for (let x = Math.max(0, foot.x); x < Math.min(width, foot.x + foot.w); x++) blocked[y * width + x] = 1;
    }
  }
  const pave = (x: number, y: number, tile: number) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return;
    const index = y * width + x;
    // Existing lanes, planted borders, school fields, rivers and rail protection own their surface.
    if (!blocked[index] && (ground[index] === T.GRASS || ground[index] === T.GARDEN)) ground[index] = tile;
  };
  for (const building of objects.filter(isExteriorBuilding)) {
    const foot = objectGroundFootprint(building), rear = foot.y - 1, front = foot.y + foot.h;
    if (rear < building.y) continue;
    const tile = building.kind === 'house' || building.kind === 'apartment' ? T.PARKPATH : T.SIDEWALK;
    for (let x = building.x - 1; x <= building.x + building.w; x++) {
      pave(x, rear, tile);
      pave(x, front, tile);
    }
    for (let y = rear; y <= front; y++) {
      pave(building.x - 1, y, tile);
      pave(building.x + building.w, y, tile);
    }
  }
}
