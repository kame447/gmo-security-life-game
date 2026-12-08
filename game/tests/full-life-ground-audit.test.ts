import { describe, expect, it, vi } from 'vitest';
import { SchoolProcession } from '../src/app/school-procession';
import { feetAtTile } from '../src/core/coords';
import { canStand } from '../src/map/explorer';
import { Game } from '../src/session/game';
import { SCHOOL_ENTRANCES, type SchoolEntranceId } from '../src/story/experience/school-entrance';
import { buildWorld } from '../src/world';
import { toRuntime } from '../src/world/runtime';
import { T } from '../src/world/tiles';

type Sequence = { school: SchoolEntranceId; phase: string };
type Procession = Pick<SchoolProcession, 'active' | 'segment'>;
type GroundStatus = 'walkable' | 'seated' | 'seat-transition' | 'blocked';
const { createGroundAudit } = await vi.importActual<{
  createGroundAudit(dependencies: { canStand: typeof canStand; toRuntime: typeof toRuntime; schools: typeof SCHOOL_ENTRANCES }):
    (game: Game, sequence?: Sequence, procession?: Procession) => GroundStatus;
}>('../scripts/lib/full-life-ground-audit.mjs');
const groundStatus = createGroundAudit({ canStand, toRuntime, schools: SCHOOL_ENTRANCES });

function setup(id: SchoolEntranceId = 'story.jh.entrance') {
  const school = SCHOOL_ENTRANCES[id];
  const game = new Game(buildWorld(), { start: { areaId: school.classroom, x: 12, y: 9, facing: 'left' } });
  game.setInputLocked(true);
  const procession = new SchoolProcession(game);
  const sequence: Sequence = { school: id, phase: 'to-gym' };
  return { id, school, game, procession, sequence };
}

describe('full-life ground audit', () => {
  it.each(['story.jh.entrance', 'story.hs.entrance'] as const)('checks every moving frame, including both own-chair transitions, for %s', id => {
    const { school, game, procession, sequence } = setup(id);
    expect(procession.start(id, 'to-gym')).toBe(true);
    const transitions = new Set<string>();
    let ordinaryFrames = 0, transitionFrames = 0, frames = 0;
    do {
      const area = game.area, onObstacle = !game.seated && !canStand(area, game.player.x, game.player.y);
      const originalSolids = onObstacle ? area.solid.slice() : undefined;
      const originalObjects = onObstacle ? structuredClone(area.objects) : undefined;
      const originalPlayer = { ...game.player };
      const status = groundStatus(game, sequence, procession);
      expect(status, JSON.stringify({ player: game.player, segment: procession.segment })).not.toBe('blocked');
      if (onObstacle) {
        expect(status).toBe('seat-transition');
        transitions.add(`${area.def.id}/${procession.segment}`);
        transitionFrames++;
        expect(game.area).toBe(area);
        expect(game.area.objects).toEqual(originalObjects);
        expect(game.area.solid).toEqual(originalSolids);
        expect(game.player).toEqual(originalPlayer);
      } else ordinaryFrames++;
      procession.update(1 / 120);
    } while (procession.active && ++frames < 6000);
    expect(procession.active).toBe(false);
    expect(transitions).toEqual(new Set([`${school.classroom}/gather`, `${school.gym}/gym`]));
    expect(transitionFrames).toBeGreaterThan(0);
    expect(ordinaryFrames).toBeGreaterThan(2000);
    expect(game.seated).toBe(true);
    expect(groundStatus(game, sequence, procession)).toBe('seated');
  });

  it('requires the locked, active school movement phase and the corresponding room', () => {
    const { game, sequence } = setup();
    game.player = { areaId: game.area.def.id, ...feetAtTile(11, 9), facing: 'down' };
    const gathering: Procession = { active: true, segment: 'gather' };
    expect(canStand(game.area, game.player.x, game.player.y)).toBe(false);
    expect(groundStatus(game, sequence, gathering)).toBe('seat-transition');
    game.setInputLocked(false);
    expect(groundStatus(game, sequence, gathering)).toBe('blocked');
    game.setInputLocked(true);
    expect(groundStatus(game, undefined, gathering)).toBe('blocked');
    expect(groundStatus(game, { ...sequence, phase: 'homeroom' }, gathering)).toBe('blocked');
    expect(groundStatus(game, { ...sequence, school: 'story.hs.entrance' }, gathering)).toBe('blocked');
    expect(groundStatus(game, sequence, { ...gathering, active: false })).toBe('blocked');
    for (const segment of ['teacher-entry', 'classroom-exit', 'corridor', 'gym'] as const) {
      expect(groundStatus(game, sequence, { active: true, segment })).toBe('blocked');
    }
  });

  it('still rejects another chair, a wall and an out-of-bounds footprint during automatic movement', () => {
    const { game, sequence } = setup();
    const gathering: Procession = { active: true, segment: 'gather' };
    const anotherChair = game.area.objects.find(object => object.kind === 'chair-wood' && object.x !== 11)!; // every other chair now has a pupil on it, which blocks the tile
    for (const point of [feetAtTile(anotherChair.x, anotherChair.y), feetAtTile(0, 5), { x: -1, y: 80 }]) {
      game.player = { areaId: game.area.def.id, ...point, facing: 'down' };
      expect(canStand(game.area, point.x, point.y)).toBe(false);
      expect(groundStatus(game, sequence, gathering)).toBe('blocked');
    }
  });

  it.each(['wall', 'void', 'furniture', 'npc'] as const)('keeps an overlapping %s solid even at the authorized own chair', blocker => {
    const { game, sequence } = setup(), area = game.area;
    const ground = area.ground.slice(), objects = [...area.objects], interactions = [...area.interactions];
    if (blocker === 'wall' || blocker === 'void') ground[9 * area.width + 11] = blocker === 'wall' ? T.WALL : T.VOID;
    if (blocker === 'furniture') objects.push({ id: 'unexpected-seat-obstacle', kind: 'counter', x: 11, y: 9, w: 1, h: 1, solid: true });
    if (blocker === 'npc') interactions.push({ id: 'unexpected-seat-occupant', kind: 'npc', name: '席の生徒',
      x: 11, y: 9, solid: true, sprite: 'school-student-short', eventKey: 'unexpected.occupant', lines: ['この席に座っている。'] });
    game.world.areas.set(area.def.id, toRuntime({ ...area.def, ground, objects, interactions }));
    game.player = { areaId: area.def.id, ...feetAtTile(11, 9), facing: 'down' };
    expect(groundStatus(game, sequence, { active: true, segment: 'gather' })).toBe('blocked');
  });
});
