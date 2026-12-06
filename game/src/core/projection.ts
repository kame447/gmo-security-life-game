import type { Facing } from './coords';

export type WorldProjection = 'orthographic' | 'isometric';
export interface Point { x: number; y: number }

/** Ground coordinates stay in the saved square grid. Height is a separate upright axis. */
export function projectWorld(x: number, y: number, z = 0): Point {
  return { x: x - y, y: (x + y) / 2 - z };
}

/** Inverse of the ground plane only: a screen pixel does not encode object height. */
export function unprojectWorld(x: number, y: number): Point {
  return { x: y + x / 2, y: y - x / 2 };
}

/** Direction in screen space to a unit-length ground direction, without diagonal speed gain. */
export function screenVectorToWorld(x: number, y: number): Point {
  const world = unprojectWorld(x, y), length = Math.hypot(world.x, world.y);
  return length ? { x: world.x / length, y: world.y / length } : { x: 0, y: 0 };
}

export function worldVectorToFacing(x: number, y: number): Facing {
  return Math.abs(x) > Math.abs(y) ? (x < 0 ? 'left' : 'right') : (y < 0 ? 'up' : 'down');
}

export function projectedMapBounds(width: number, height: number) {
  return { x: -height, y: 0, w: width + height, h: (width + height) / 2 };
}
