import type { Facing } from '../core/coords';
import { screenVectorToWorld, worldVectorToFacing, type WorldProjection } from '../core/projection';
import type { InputState } from '../map/explorer';

export const DIRECTION_KEYS: Readonly<Record<string, Facing>> = {
  ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
};
export const ACTION_KEYS: ReadonlySet<string> = new Set(['KeyZ', 'Space', 'Enter']);
export const RUN_KEYS: ReadonlySet<string> = new Set(['ShiftLeft', 'ShiftRight']);
export const BICYCLE_KEYS: ReadonlySet<string> = new Set(['KeyB']);

/** The newest input source wins; isometric keyboard/pad chords follow the road axes. */
export class Controls {
  private readonly held = new Map<string, Facing>();
  private readonly vectors = new Map<string, { x: number; y: number }>();
  private readonly runs = new Set<string>();

  press(source: string, dir: Facing): void { this.held.set(source, dir); this.vectors.delete(source); }
  /** A stick keeps its continuous screen direction; dir is only for UI labels and hold-to-run. */
  pressVector(source: string, dir: Facing, x: number, y: number): void {
    if (!Number.isFinite(x) || !Number.isFinite(y) || Math.hypot(x, y) < 1e-9) { this.release(source); return; }
    this.held.set(source, dir); this.vectors.set(source, { x, y });
  }
  pressRun(source: string): void { this.runs.add(source); }
  release(source: string): void { this.held.delete(source); this.vectors.delete(source); this.runs.delete(source); }
  clear(): void { this.held.clear(); this.vectors.clear(); this.runs.clear(); }

  state(projection: WorldProjection = 'orthographic'): InputState {
    const latest = [...this.held.entries()].at(-1), run = this.runs.size > 0;
    if (!latest || projection === 'orthographic') return { dir: latest?.[1] ?? null, run };
    const [source] = latest;
    let screen = this.vectors.get(source);
    if (!screen) {
      // Two keys (or editor pad buttons) follow the visible 2:1 road axes.
      // A single arrow still moves exactly up/down/left/right on the screen.
      const keyboard = Object.hasOwn(DIRECTION_KEYS, source), pad = source.startsWith('touch-');
      const directions = new Set([...this.held.entries()].filter(([key]) => keyboard
        ? Object.hasOwn(DIRECTION_KEYS, key) : pad ? key.startsWith('touch-') : key === source).map(([, dir]) => dir));
      const x = Number(directions.has('right')) - Number(directions.has('left'));
      const y = Number(directions.has('down')) - Number(directions.has('up'));
      screen = { x, y: x && y ? y / 2 : y };
    }
    const vector = screenVectorToWorld(screen.x, screen.y);
    if (Math.hypot(vector.x, vector.y) < 1e-9) return { dir: null, run };
    const dir = worldVectorToFacing(vector.x, vector.y);
    return { dir, run, vector };
  }
}
