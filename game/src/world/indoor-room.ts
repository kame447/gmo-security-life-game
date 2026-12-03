import type { AreaDef, ObjectDef } from '../core/types';
import { T } from './tiles';

export function room(id: string, name: string, width: number, floor: number, height = 12): AreaDef {
  const ground = new Uint8Array(width * height).fill(floor);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    if (x === 0 || x === width - 1 || y === height - 1) ground[y * width + x] = T.WALL_TOP;
    if (y === 0) ground[y * width + x] = T.WALL;
  }
  const door = Math.floor(width / 2) - 1;
  ground[(height - 1) * width + door] = ground[(height - 1) * width + door + 1] = T.MAT;
  return { id, name, kind: 'indoor', width, height, ground, objects: [], interactions: [], portals: [] };
}

export function furnish(area: AreaDef, kind: string, x: number, y: number, w: number, h: number, solid = true, style?: string): void {
  const o: ObjectDef = {
    id: `${area.id}-${kind}-${x}-${y}`, kind, x, y, w, h, solid,
    ...(style ? { style } : {}),
    layer: solid ? 'sorted' : 'decal',
  };
  area.objects.push(o);
}
