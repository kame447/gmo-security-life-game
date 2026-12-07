import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { TILE, type Facing } from '../src/core/coords';
import { IsoPainter, projectedPropSprite, type IsoPoint } from '../src/render/isometric-props';
import { buildWorld } from '../src/world';

class Canvas {
  width = 0; height = 0;
  readonly context = { fillStyle: '', imageSmoothingEnabled: false, fillRect() {} };
  getContext() { return this.context; }
}

describe('street prop depth and open goal mouths', () => {
  beforeAll(() => vi.stubGlobal('document', { createElement: () => new Canvas() }));
  afterAll(() => vi.unstubAllGlobals());

  it('keeps the four existing school goal plots and opens both pairs toward their playing field', () => {
    const world = buildWorld();
    for (const [id, positions] of [['town-main', [94, 118]], ['town-neighbor', [6, 29]]] as const) {
      const goals = world.areas.get(id)!.objects.filter(object => object.kind === 'goal').sort((a, b) => a.x - b.x);
      expect(goals.map(goal => goal.x)).toEqual(positions);
      expect(goals.map(goal => goal.facing)).toEqual(['right', 'left']);
      expect(goals.map(goal => [goal.w, goal.h, goal.solid])).toEqual([[1, 2, true], [1, 2, true]]);
    }
  });

  it('keeps the mouth open while putting the net on the rear, sides and roof in all four facings', () => {
    for (const facing of ['right', 'left', 'down', 'up'] as Facing[]) {
      const sideways = facing === 'left' || facing === 'right', w = sideways ? 1 : 2, h = sideways ? 2 : 1;
      const calls = vi.spyOn(IsoPainter.prototype, 'line');
      projectedPropSprite({ kind: 'goal', x: 0, y: 0, w, h, solid: true, facing, style: 'depth-regression' });
      const lines = calls.mock.calls.map(([a, b, , thickness]) => ({ a, b, thickness: thickness ?? 1 }));
      calls.mockRestore();
      const depthAxis = sideways ? 0 : 1, widthAxis = sideways ? 1 : 0;
      const mouth = lines.filter(({ a, b, thickness }) => thickness === 2 && a[2] === 0 && b[2] === 21);
      expect(mouth).toHaveLength(2);
      const front = mouth[0].a[depthAxis];
      expect(mouth[1].a[depthAxis]).toBe(front);
      expect(Math.abs(mouth[1].a[widthAxis] - mouth[0].a[widthAxis])).toBe(28);
      const net = lines.filter(line => line.thickness === 1);
      expect(net.length).toBeGreaterThan(15);
      // A ball can enter the visually open mouth: none of the one-pixel net
      // strands belongs to its upright plane, unlike the original flat grid.
      expect(net.some(({ a, b }) => a[depthAxis] === front && b[depthAxis] === front)).toBe(false);
      const rear = net.flatMap(({ a, b }) => [a[depthAxis], b[depthAxis]]).find(value => Math.abs(value - front) > 8)!;
      expect(rear).toBeDefined();
      expect(facing === 'left' || facing === 'up' ? front < rear : front > rear).toBe(true);
      expect(net.some(({ a, b }) => a[depthAxis] !== b[depthAxis] && a[2] !== b[2])).toBe(true);
      const withinPlot = ([x, y, z]: IsoPoint) => x >= 0 && x <= w * TILE && y >= 0 && y <= h * TILE && z >= 0;
      expect(lines.every(({ a, b }) => withinPlot(a) && withinPlot(b))).toBe(true);
    }
  });

  it('does not reuse the opposite-facing goal and keeps old goals without a facing drawable', () => {
    const object = { kind: 'goal', x: 0, y: 0, w: 1, h: 2, solid: true };
    const right = projectedPropSprite({ ...object, facing: 'right' });
    const left = projectedPropSprite({ ...object, facing: 'left' });
    expect(right).toBeDefined(); expect(left).toBeDefined(); expect(left).not.toBe(right);
    expect(projectedPropSprite({ ...object, facing: 'right' })).toBe(right);
    expect(projectedPropSprite(object)).toBeDefined();
  });
});
