import { describe, expect, it } from 'vitest';
import { sampleStick, StickHold } from '../src/input/touch-stick';

describe('touch stick', () => {
  it('stops in the dead zone and maps motion to existing cardinal movement', () => {
    expect(sampleStick(.1, .1).direction).toBe(null);
    expect(sampleStick(0, -1).direction).toBe('up');
    expect(sampleStick(-1, 0).direction).toBe('left');
    expect(sampleStick(1, .2).direction).toBe('right');
    expect(sampleStick(.2, 1).direction).toBe('down');
    expect(sampleStick(.72, .76, 'right').direction).toBe('right');
    expect(sampleStick(.1, 2, 'right').direction).toBe('down');
  });
  it('requires a sustained large deflection and tolerates a small wobble', () => {
    const hold = new StickHold(), right = sampleStick(1, 0);
    expect(hold.update(right, 'right', false, 0)).toBe(false);
    expect(hold.update(right, 'right', false, 349)).toBe(false);
    expect(hold.update(sampleStick(.65, 0), 'right', false, 350)).toBe(true);
    expect(hold.update(sampleStick(.4, 0), 'right', false, 351)).toBe(false);
    expect(hold.update(right, 'right', false, 352)).toBe(false);
    expect(hold.update(right, 'right', false, 702)).toBe(true);
  });
  it('does not run for a brief strong tap or sustained gentle input', () => {
    const hold = new StickHold(), right = sampleStick(1, 0);
    expect(hold.update(right, 'right', false, 0)).toBe(false);
    expect(hold.update(right, 'right', false, 200)).toBe(false);
    expect(hold.update(undefined, null, false, 201)).toBe(false);
    expect(hold.update(sampleStick(.7, 0), 'right', false, 300)).toBe(false);
    expect(hold.update(sampleStick(.7, 0), 'right', false, 1000)).toBe(false);
    expect(hold.update(right, 'right', false, 1001)).toBe(false);
    expect(hold.update(right, 'right', false, 1350)).toBe(false);
    expect(hold.update(right, 'right', false, 1351)).toBe(true);
  });
  it('resets on turning, losing the input source, or changing transport', () => {
    const hold = new StickHold(), up = sampleStick(0, -1), left = sampleStick(-1, 0);
    hold.update(up, 'up', false, 0);
    expect(hold.update(left, 'left', false, 750)).toBe(false);
    expect(hold.update(left, 'left', false, 1099)).toBe(false);
    expect(hold.update(left, 'left', false, 1100)).toBe(true);
    expect(hold.update(left, 'up', false, 1500)).toBe(false);
    expect(hold.update(left, 'left', true, 1600)).toBe(false);
    expect(hold.update(left, 'left', true, 1900)).toBe(true);
    expect(hold.update(left, 'left', false, 1901)).toBe(false);
    hold.clear();
    expect(hold.update(left, 'left', false, 3000)).toBe(false);
  });
});
