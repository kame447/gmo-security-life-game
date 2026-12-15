import { afterEach, describe, expect, it, vi } from 'vitest';
import { FIXED_STEP, startLoop } from '../src/app/loop';
import { sampleStick, StickHold } from '../src/input/touch-stick';
import type { InputState } from '../src/map/explorer';

vi.mock('../src/town-train/crossing-clock', () => ({ advanceCrossingClock: () => {} }));
afterEach(() => vi.unstubAllGlobals());

function observe(timestamps: number[], input: (now: number, note: (ms: number) => void) => InputState) {
  let frame: FrameRequestCallback = () => {};
  let now = 0;
  const ticks: Array<{ now: number; dt: number; run: boolean }> = [];
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    frame = callback;
    return 1;
  });
  startLoop({
    beforeFrame() {}, input: note => input(now, note), draw() {}, afterFrame() {}, measuring: () => false,
    update(dt, state) { ticks.push({ now, dt, run: state.run }); },
  });
  for (const stamp of timestamps) { now = stamp; frame(stamp); }
  return ticks;
}

describe('fixed update automatic dash', () => {
  it.each([
    { stamps: [310, 343.333334, 376.666667], lastSteps: 4, lastRun: 4, riding: false },
    { stamps: [225, 241.666667, 361.666667], lastSteps: 14, lastRun: 1, riding: false },
    { stamps: [175, 191.666667, 311.666667], lastSteps: 14, lastRun: 1, riding: true },
    { stamps: [100, 116.666667, 361.666667], lastSteps: 29, lastRun: 1, riding: false },
  ])('uses only eligible steps on the last frame: $stamps, riding=$riding', ({ stamps, lastSteps, lastRun, riding }) => {
    const hold = new StickHold();
    const stick = sampleStick(1, 0);
    hold.update(stick, 'right', riding, 0);
    const ticks = observe(stamps, (stamp, note) => {
      const run = hold.update(stick, 'right', riding, stamp);
      if (run) note(hold.readyAtMs!);
      return { dir: 'right', run };
    });
    expect(ticks.filter(({ now }) => now !== stamps.at(-1)).every(({ run }) => !run)).toBe(true);
    const last = ticks.filter(({ now }) => now === stamps.at(-1));
    expect(last.map(({ run }) => run)).toEqual([
      ...Array<boolean>(lastSteps - lastRun).fill(false),
      ...Array<boolean>(lastRun).fill(true),
    ]);
    expect(last.every(({ dt }) => dt === FIXED_STEP)).toBe(true);
  });

  it('keeps manual run immediate even after a delayed frame', () => {
    const ticks = observe([225, 241.666667, 361.666667], (stamp) => ({ dir: 'right', run: stamp >= 350 }));
    expect(ticks.filter(({ now }) => now > 350)).toHaveLength(14);
    expect(ticks.filter(({ run }) => run)).toHaveLength(14);
  });

  it('does not dash on a direction change or release observed by the input', () => {
    const hold = new StickHold();
    const right = sampleStick(1, 0);
    const left = sampleStick(-1, 0);
    hold.update(right, 'right', false, 0);
    const ticks = observe([100, 350, 500, 640], (stamp, note) => {
      const dir = stamp >= 500 ? null : stamp >= 350 ? 'left' : 'right';
      const run = hold.update(stamp >= 500 ? undefined : stamp >= 350 ? left : right, dir, false, stamp);
      if (run) note(hold.readyAtMs!);
      return { dir, run };
    });
    expect(ticks.length).toBeGreaterThan(10);
    expect(ticks.every(({ run }) => !run)).toBe(true);
    expect(hold.readyAtMs).toBeUndefined();
  });
});
