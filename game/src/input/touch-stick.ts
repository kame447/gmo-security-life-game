import type { Facing } from '../core/coords';

export interface StickSample { direction: Facing | null; strength: number; x: number; y: number }
export const WALK_DASH_HOLD_MS = 350;
export const BIKE_DASH_HOLD_MS = 300;
const DEAD_ZONE = 0.20;
const START_DASH = 0.76;
const KEEP_DASH = 0.60;

export function sampleStick(dx: number, dy: number, previous: Facing | null = null): StickSample {
  const distance = Math.hypot(dx, dy);
  const scale = Math.max(1, distance);
  const x = dx / scale, y = dy / scale;
  if (distance < DEAD_ZONE) return { direction: null, strength: distance, x, y };
  const horizontal = dx < 0 ? 'left' : 'right';
  const vertical = dy < 0 ? 'up' : 'down';
  const keepHorizontal = previous === horizontal && Math.abs(dx) * 1.15 >= Math.abs(dy);
  const keepVertical = previous === vertical && Math.abs(dy) * 1.15 >= Math.abs(dx);
  return { direction: keepHorizontal ? horizontal : keepVertical ? vertical :
    Math.abs(dx) > Math.abs(dy) ? horizontal : vertical, strength: Math.min(1, distance), x, y };
}

export class StickHold {
  private hold?: { direction: Facing; riding: boolean; since: number };
  clear(): void { this.hold = undefined; }
  get readyAtMs(): number | undefined {
    return this.hold && this.hold.since + (this.hold.riding ? BIKE_DASH_HOLD_MS : WALK_DASH_HOLD_MS);
  }
  update(sample: StickSample | undefined, direction: Facing | null, riding: boolean, now: number): boolean {
    if (!sample || !direction || sample.direction !== direction) { this.clear(); return false; }
    const same = this.hold?.direction === direction && this.hold.riding === riding;
    if (sample.strength < (same ? KEEP_DASH : START_DASH)) { this.clear(); return false; }
    if (!same) this.hold = { direction, riding, since: now };
    return now - this.hold!.since >= (riding ? BIKE_DASH_HOLD_MS : WALK_DASH_HOLD_MS);
  }
}
