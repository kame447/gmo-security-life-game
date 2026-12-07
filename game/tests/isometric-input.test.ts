import { afterEach, describe, expect, it } from 'vitest';
import { DIR, type Facing } from '../src/core/coords';
import { facingToHeading, projectWorld, screenVectorToWorld, worldVectorToHeading } from '../src/core/projection';
import type { AreaDef, InteractionDef, MapEvent } from '../src/core/types';
import { Controls } from '../src/input/controls';
import { sampleStick } from '../src/input/touch-stick';
import { canStand, HITBOX, MapExplorer, positionAt, RUN_SPEED, WALK_SPEED, type InputState } from '../src/map/explorer';
import { playerMapAngle } from '../src/minimap/model';
import { Game } from '../src/session/game';
import { advanceCrossingClock, clearCrossingClock } from '../src/town-train/crossing-clock';
import { crossingContains, crossingState, getCrossings } from '../src/town-train/crossings';
import { buildWorld, type World } from '../src/world';
import { DOG_LEAD, WALK_ROUTES, walkerBlocks, type Walker } from '../src/world/ambient-life';
import { toRuntime } from '../src/world/runtime';
import { T } from '../src/world/tiles';

afterEach(clearCrossingClock);

describe('projected actor headings', () => {
  it.each([
    ['up', 'ne'], ['right', 'se'], ['down', 'sw'], ['left', 'nw'],
  ] as const)('faces world %s actors along the same visible road as the player (%s)', (facing, heading) => {
    expect(facingToHeading(facing)).toBe(heading);
    expect(worldVectorToHeading(DIR[facing].dx, DIR[facing].dy)).toBe(heading);
  });

  it.each([
    [0, -1, 'n'], [1, -.5, 'ne'], [1, 0, 'e'], [1, .5, 'se'],
    [0, 1, 's'], [-1, .5, 'sw'], [-1, 0, 'w'], [-1, -.5, 'nw'],
  ] as const)('preserves the visible stick direction (%s,%s) as %s for walking, running and cycling', (x, y, heading) => {
    const world = screenVectorToWorld(x, y);
    for (const speed of [WALK_SPEED, RUN_SPEED, 176, 240]) {
      expect(worldVectorToHeading(world.x * speed, world.y * speed)).toBe(heading);
    }
  });

  it('keeps a valid resting heading for zero or invalid vectors', () => {
    for (const [x, y] of [[0, 0], [NaN, 1], [1, Infinity]]) expect(worldVectorToHeading(x, y, 'nw')).toBe('nw');
  });
});

function fixture(interactions: InteractionDef[] = []): World {
  const def: AreaDef = { id: 'input-yard', name: '入力テスト', kind: 'outdoor', width: 32, height: 32,
    ground: new Uint8Array(32 * 32).fill(T.SIDEWALK), objects: [], portals: [], interactions };
  const inside = { ...def, id: 'input-room', kind: 'indoor' as const, interactions: [] };
  return { areas: new Map([[def.id, toRuntime(def)], [inside.id, toRuntime(inside)]]), facilities: new Map(),
    start: { areaId: def.id, x: 10, y: 10, facing: 'down' }, variant: { id: 'childhood', stage: 'childhood' } };
}

const keyFor: Record<Facing, string> = { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' };
function screenInput(direction: Facing): InputState {
  const controls = new Controls(); controls.press(keyFor[direction], direction);
  return controls.state('isometric');
}

// Explicit continuous stick vectors keep diagonal collision/interaction tests independent of key mapping.
function stickInput(direction: Facing): InputState {
  const d = DIR[direction], vector = screenVectorToWorld(d.dx, d.dy);
  return { dir: direction, run: false, vector };
}
const roadDirection: Record<Facing, Facing> = { up: 'up', right: 'right', down: 'down', left: 'left' };
describe('isometric input boundary', () => {
  it.each(['up', 'down', 'left', 'right'] as const)('moves a single %s arrow along the road at unchanged ground speed', direction => {
    const d = DIR[roadDirection[direction]], heading = facingToHeading(roadDirection[direction]);
    for (const run of [false, true]) {
      const world = fixture(), explorer = new MapExplorer(world, positionAt(world.start), () => {});
      const before = { ...explorer.player }, input = { ...screenInput(direction), run };
      explorer.update(.25, input);
      const dx = explorer.player.x - before.x, dy = explorer.player.y - before.y;
      expect(dx).toBeCloseTo(d.dx * (run ? RUN_SPEED : WALK_SPEED) * .25, 8);
      expect(dy).toBeCloseTo(d.dy * (run ? RUN_SPEED : WALK_SPEED) * .25, 8);
      expect(worldVectorToHeading(dx, dy)).toBe(heading);
      expect(canStand(explorer.area, explorer.player.x, explorer.player.y)).toBe(true);
    }
  });

  it.each([
    ['e', 'up', 'right'], ['s', 'right', 'down'], ['w', 'down', 'left'], ['n', 'left', 'up'],
  ] as const)('combines two road keys into screen heading %s without speed gain', (heading, first, second) => {
    const controls = new Controls(); controls.press(keyFor[first], first); controls.press(keyFor[second], second);
    const state = controls.state('isometric');
    expect(Math.hypot(state.vector!.x, state.vector!.y)).toBeCloseTo(1, 12);
    expect(worldVectorToHeading(state.vector!.x, state.vector!.y)).toBe(heading);
    controls.release(keyFor[second]);
    expect(controls.state('isometric')).toEqual(screenInput(first));
  });

  it('cancels opposing keys, ignores duplicate W/Up votes and clears released input', () => {
    const controls = new Controls(); controls.press('ArrowUp', 'up'); controls.press('KeyW', 'up'); controls.press('ArrowRight', 'right');
    expect(controls.state('isometric').vector!.x).toBeCloseTo(Math.SQRT1_2);
    expect(controls.state('isometric').vector!.y).toBeCloseTo(-Math.SQRT1_2);
    controls.release('ArrowRight'); controls.press('ArrowDown', 'down');
    expect(controls.state('isometric')).toEqual({ dir: null, run: false });
    controls.pressRun('ShiftLeft'); controls.clear();
    expect(controls.state('isometric')).toEqual({ dir: null, run: false });
  });

  it('uses the exact stick angle without diagonal gain, and returns to held keys when the pointer is released', () => {
    const controls = new Controls(); controls.press('ArrowUp', 'up');
    for (const [x, y] of [[1, .2], [1, .5], [-.4, -.9], [.1, 1]]) {
      const sample = sampleStick(x, y);
      controls.pressVector('pointer-1', sample.direction!, sample.x, sample.y);
      const vector = controls.state('isometric').vector!, screen = projectWorld(vector.x, vector.y);
      expect(Math.hypot(vector.x, vector.y)).toBeCloseTo(1, 12);
      expect(screen.x * y - screen.y * x).toBeCloseTo(0, 12);
      expect(screen.x * x + screen.y * y).toBeGreaterThan(0);
    }
    controls.release('pointer-1');
    expect(controls.state('isometric')).toEqual(screenInput('up'));
    controls.pressVector('pointer-2', 'down', Infinity, 0);
    expect(controls.state('isometric')).toEqual(screenInput('up'));
  });

  it('allows two editor touch buttons to follow a road and preserves legacy indoor/cardinal callers', () => {
    const controls = new Controls(); controls.press('touch-1', 'up'); controls.press('touch-2', 'left');
    expect(worldVectorToHeading(controls.state('isometric').vector!.x, controls.state('isometric').vector!.y)).toBe('n');
    expect(controls.state()).toEqual({ dir: 'left', run: false });
    expect(controls.state('orthographic')).toEqual({ dir: 'left', run: false });
  });
});

describe('vector movement keeps existing collision and interaction rules', () => {
  it('normalizes incoming vectors and ignores invalid vectors', () => {
    const world = fixture(), explorer = new MapExplorer(world, positionAt(world.start), () => {}), before = { ...explorer.player };
    explorer.update(.25, { dir: 'right', run: false, vector: { x: 100, y: 100 } });
    expect(Math.hypot(explorer.player.x - before.x, explorer.player.y - before.y)).toBeCloseTo(WALK_SPEED * .25, 8);
    const stopped = { ...explorer.player };
    for (const vector of [{ x: NaN, y: 1 }, { x: 0, y: Infinity }, { x: 0, y: 0 }]) {
      explorer.update(10, { dir: 'right', run: true, vector });
      expect(explorer.player).toEqual(stopped); expect(explorer.moving).toBe(false); expect(explorer.running).toBe(false);
    }
  });

  it.each([-8.885337127600259e-8, 8.885337127600259e-8])('keeps native touch roundoff (%s) on the same safe NPC passing path as an exact road axis', noise => {
    const world = fixture(), walker: Walker = { route: { ...WALK_ROUTES[0], row: 10 },
      x: 192, y: 168, direction: 1, frame: 0 };
    const pass = (y: number, scale = 1) => {
      const explorer = new MapExplorer(world, { areaId: world.start.areaId,
        x: 181.9394484769723, y: 173.2722838402669, facing: 'right' }, () => {});
      explorer.dynamicBlocked = (from, to) => walkerBlocks(walker, from, to);
      const positions = [];
      for (let step = 0; step < 40; step++) {
        explorer.update(1 / WALK_SPEED, { dir: 'right', run: false, vector: { x: scale, y: y * scale } });
        expect(canStand(explorer.area, explorer.player.x, explorer.player.y)).toBe(true);
        expect(walkerBlocks(walker, explorer.player, explorer.player)).toBe(false);
        positions.push({ ...explorer.player });
      }
      return positions;
    };
    const exact = pass(0);
    expect(exact.at(-1)!.x).toBeGreaterThan(walker.x + DOG_LEAD + 12);
    expect(exact.at(-1)!.y).toBe(176); // The other half of the same sixteen-pixel sidewalk.
    expect(pass(noise)).toEqual(exact);
    expect(pass(noise, 1000)).toEqual(exact);
  });

  it.each([{ x: 1, y: -1e-5 }, { x: 1e-5, y: 1 }])('preserves a real shallow diagonal above pointer roundoff ($x, $y)', vector => {
    const world = fixture(), explorer = new MapExplorer(world, positionAt(world.start), () => {}), before = { ...explorer.player };
    explorer.update(.25, { dir: 'right', run: false, vector });
    const distance = WALK_SPEED * .25, length = Math.hypot(vector.x, vector.y);
    expect(explorer.player.x - before.x).toBeCloseTo(vector.x / length * distance, 9);
    expect(explorer.player.y - before.y).toBeCloseTo(vector.y / length * distance, 9);
  });

  it('slides along the real wall while every attempted diagonal substep stays within one pixel', () => {
    const world = fixture(), area = world.areas.get(world.start.areaId)!;
    for (let y = 0; y < area.height; y++) area.solid[y * area.width + 12] = 1;
    const explorer = new MapExplorer(world, { areaId: world.start.areaId, x: 12 * 16 - HITBOX.halfW, y: 200, facing: 'right' }, () => {});
    const attempts: number[] = [];
    explorer.dynamicBlocked = (from, to) => { attempts.push(Math.hypot(to.x - from.x, to.y - from.y)); return false; };
    const before = { ...explorer.player };
    for (let i = 0; i < 50; i++) {
      explorer.update(1 / WALK_SPEED, { dir: 'right', run: false, vector: { x: 1, y: -1 } });
      expect(explorer.player.x).toBe(before.x); expect(canStand(area, explorer.player.x, explorer.player.y)).toBe(true);
      expect(worldVectorToHeading(explorer.visualFacingVector.x, explorer.visualFacingVector.y)).toBe('ne');
      expect(explorer.facingVector.x).toBeCloseTo(Math.SQRT1_2);
      expect(explorer.facingVector.y).toBeCloseTo(-Math.SQRT1_2);
    }
    expect(explorer.player.y).toBeCloseTo(before.y - 50 / Math.sqrt(2), 8);
    expect(Math.max(...attempts)).toBeLessThanOrEqual(1 + 1e-9);
    explorer.update(.25, { dir: null, run: false });
    expect(worldVectorToHeading(explorer.visualFacingVector.x, explorer.visualFacingVector.y)).toBe('ne');
    expect(explorer.moving).toBe(false);
    explorer.player = positionAt({ ...world.start, areaId: 'input-room', facing: 'down' });
    expect(worldVectorToHeading(explorer.visualFacingVector.x, explorer.visualFacingVector.y)).toBe('sw');
  });

  it('cannot cut a closed corner or slip through a dynamic actor', () => {
    const world = fixture(), area = world.areas.get(world.start.areaId)!;
    for (let y = 0; y < area.height; y++) area.solid[y * area.width + 12] = 1;
    for (let x = 0; x < area.width; x++) area.solid[11 * area.width + x] = 1;
    const explorer = new MapExplorer(world, { areaId: world.start.areaId, x: 12 * 16 - HITBOX.halfW, y: 12 * 16 + HITBOX.h, facing: 'up' }, () => {});
    const corner = { ...explorer.player };
    explorer.update(1, { dir: 'up', run: true, vector: { x: 1, y: -1 } });
    expect(explorer.player).toEqual(corner);
    explorer.player = positionAt({ ...world.start, x: 7, y: 16 });
    const boundary = explorer.player.x + 8;
    explorer.dynamicBlocked = (_from, to) => to.x > boundary;
    for (let i = 0; i < 120; i++) {
      explorer.update(1 / 120, { dir: 'right', run: true, vector: { x: 1, y: 1 } });
      expect(explorer.player.x).toBeLessThanOrEqual(boundary);
      expect(canStand(area, explorer.player.x, explorer.player.y)).toBe(true);
    }
  });

  it.each([true, false])('applies diagonal portal entry and the existing guard exactly once (allowed=%s)', allowed => {
    const world = fixture(), original = world.areas.get(world.start.areaId)!.def;
    world.start = { ...world.start, x: 9, y: 10 };
    world.areas.set(original.id, toRuntime({ ...original, portals: [{ id: 'entry', from: { x: 10, y: 9 },
      to: { areaId: 'input-room', x: 2, y: 2, facing: 'down' } }] }));
    const events: MapEvent[] = [], explorer = new MapExplorer(world, positionAt(world.start), event => events.push(event));
    explorer.portalGuard = () => allowed;
    explorer.update(10, stickInput('right'));
    if (allowed) {
      expect(explorer.player).toEqual(positionAt({ areaId: 'input-room', x: 2, y: 2, facing: 'down' }));
      expect(events.map(event => event.type)).toEqual(['portal', 'area-enter']);
      expect(explorer.facingVector).toEqual({ x: 0, y: 1 });
    } else {
      expect(explorer.player.areaId).toBe(original.id);
      const before = { ...explorer.player }; explorer.update(10, stickInput('right'));
      expect(explorer.player).toEqual(before);
      expect(events.map(event => event.type)).toEqual(['portal-blocked']);
      expect(canStand(explorer.area, explorer.player.x, explorer.player.y)).toBe(true);
    }
  });

  it('can address either forward-adjacent NPC from a diagonal without addressing an actor behind', () => {
    const npc = (id: string, x: number, y: number): InteractionDef => ({ id, x, y, kind: 'npc', solid: true,
      name: id, eventKey: `input.${id}`, lines: ['こんにちは'] });
    const world = fixture([npc('west', 9, 10), npc('east', 11, 10)]), game = new Game(world);
    game.update(.001, stickInput('up'));
    expect(game.facingInteraction()?.id).toBe('west');
    game.action(); expect(game.dialog?.speaker).toBe('west');
  });

  it('keeps a north-up map heading consistent with screen movement, pause, legacy movement and warp', () => {
    const world = fixture(), game = new Game(world);
    game.update(.05, stickInput('up'));
    const heading = game.facingVector;
    expect(playerMapAngle(game.player.facing, heading)).toBeCloseTo(-Math.PI / 4);
    game.update(.05, { dir: null, run: false });
    expect(game.facingVector).toEqual(heading);
    game.update(.01, { dir: 'right', run: false });
    expect(game.facingVector).toEqual({ x: 1, y: 0 });
    expect(playerMapAngle(game.player.facing, game.facingVector)).toBeCloseTo(Math.PI / 2);
    expect(game.warp({ areaId: 'input-room', x: 2, y: 2, facing: 'up' })).toBe(true);
    expect(game.facingVector).toEqual({ x: 0, y: -1 });
    expect(playerMapAngle('left', { x: NaN, y: 1 })).toBeCloseTo(-Math.PI / 2);
  });
});

describe('isometric controls at the real railway crossings', () => {
  const world = buildWorld();
  for (const areaId of ['town-main', 'town-neighbor']) {
    const area = world.areas.get(areaId)!;
    it.each(getCrossings(area))('$id rejects diagonal entry while the gate is closed', crossing => {
      const time = Array.from({ length: 600 }, (_, index) => index / 10)
        .find(value => crossingState(area, crossing, value).phase === 'closed')!;
      expect(time).toBeDefined(); clearCrossingClock(); advanceCrossingClock(time);
      for (const north of [true, false]) {
        const explorer = new MapExplorer(world, { areaId, x: (crossing.left + crossing.right) / 2,
          y: north ? crossing.northWaitY : crossing.southWaitY, facing: north ? 'down' : 'up' }, () => {});
        for (let i = 0; i < 30; i++) {
          explorer.update(1 / 120, stickInput(north ? 'down' : 'up'));
          expect(crossingContains(crossing, explorer.player.x, explorer.player.y)).toBe(false);
          expect(canStand(area, explorer.player.x, explorer.player.y)).toBe(true);
        }
      }
    });
  }

  it('uses the requested vector exit during automatic retreat without moving sideways into the railway', () => {
    const area = world.areas.get('town-main')!, crossing = getCrossings(area)[0];
    const time = Array.from({ length: 6000 }, (_, index) => index / 100)
      .find(value => crossingState(area, crossing, value).phase === 'closing')! + .01;
    clearCrossingClock(); advanceCrossingClock(time - .01);
    const explorer = new MapExplorer(world, { areaId: area.def.id, x: (crossing.left + crossing.right) / 2,
      y: crossing.bottom - 4, facing: 'left' }, () => {}), before = { ...explorer.player };
    const vector = screenVectorToWorld(0, 1), input = { dir: 'left' as const, run: false, vector };
    advanceCrossingClock(time, input); explorer.update(1 / 120, input);
    expect(explorer.player.x).toBe(before.x); expect(explorer.player.y).toBeGreaterThan(before.y);
    expect(explorer.player.y - before.y).toBeCloseTo(.01 * WALK_SPEED, 8);
    expect(explorer.facingVector).toEqual({ x: 0, y: 1 });
    expect(canStand(area, explorer.player.x, explorer.player.y)).toBe(true);
  });
});
