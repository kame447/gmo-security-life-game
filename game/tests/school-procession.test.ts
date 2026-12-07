import { describe, expect, it } from 'vitest';
import { SchoolProcession } from '../src/app/school-procession';
import { feetAtTile } from '../src/core/coords';
import { Game } from '../src/session/game';
import { canStand } from '../src/map/explorer';
import type { RenderView } from '../src/render/renderer';
import { SCHOOL_ENTRANCES, type SchoolEntranceId } from '../src/story/experience/school-entrance';
import { buildWorld } from '../src/world';
import { toRuntime } from '../src/world/runtime';
import { SCHOOL_CLASSROOM, SCHOOL_GYM } from '../src/world/school-layout';

function setup(id: SchoolEntranceId = 'story.jh.entrance') {
  const school = SCHOOL_ENTRANCES[id], world = buildWorld();
  const game = new Game(world, { start: { areaId: school.classroom, x: 12, y: 9, facing: 'left' } });
  const procession = new SchoolProcession(game);
  return { id, school, game, procession };
}

function finish(procession: SchoolProcession, inspect?: () => void) {
  for (let frame = 0; frame < 4000 && procession.active; frame++) {
    procession.update(1 / 60);
    inspect?.();
  }
  expect(procession.active).toBe(false);
}

function visibleAuthoredActors(view: RenderView) {
  const hidden = 'hiddenActorIds' in view ? view.hiddenActorIds as ReadonlySet<string> | undefined : undefined;
  return view.area.interactions.filter(actor => !hidden?.has(actor.id));
}

describe('the first school day on the ordinary map', () => {
  it('keeps the teacher absent from both rendering and collision until entering, preserving placement ownership', () => {
    const { game, procession } = setup();
    const original = game.area, teacher = original.interactions.find(actor => actor.eventKey === 'school.teacher')!;
    const teacherTile = teacher.y * original.width + teacher.x;
    procession.setTeacherPending('story.jh.entrance');
    expect(game.area).toBe(original);
    expect(game.area.interactions.some(actor => actor.id === teacher.id)).toBe(false);
    expect(game.area.interactionAt.get(teacherTile)).toBeUndefined();
    expect(game.area.solid[teacherTile]).toBe(0);
    expect(procession.view(game).area.interactions.some(actor => actor.id === teacher.id)).toBe(false);
    // A separate story placement may replace the runtime while the teacher is waiting outside.
    const replacement = toRuntime({ ...original.def, interactions: [...original.interactions,
      { id: 'temporary-class-notice', kind: 'sign', name: 'プリント', x: 16, y: 14, solid: false, eventKey: 'temporary.notice', lines: ['本日の予定'] }] });
    game.world.areas.set(original.def.id, replacement);
    procession.setTeacherPending('story.jh.entrance');
    procession.setTeacherPending(undefined);
    expect(game.area).toBe(replacement);
    expect(game.area.interactions.some(actor => actor.id === teacher.id)).toBe(true);
    expect(game.area.interactions.some(actor => actor.id === 'temporary-class-notice')).toBe(true);
    expect(original.interactions.some(actor => actor.id === teacher.id)).toBe(true);
  });

  it('walks the teacher in from the door while the protagonist remains seated', () => {
    const { game, procession } = setup();
    procession.setTeacherPending('story.jh.entrance');
    expect(procession.start('story.jh.entrance', 'teacher-entry')).toBe(true);
    expect(game.seated).toBe(true);
    const first = procession.view(game).scriptedActors![0];
    expect(procession.view(game).area).toBe(game.area);
    expect(procession.view(game).hiddenActorIds?.has(first.id)).toBe(true);
    expect(first.y).toBe(feetAtTile(4, 16).y);
    const positions = new Set<string>();
    finish(procession, () => {
      const actor = procession.view(game).scriptedActors![0];
      positions.add(`${Math.round(actor.x)},${Math.round(actor.y)}`);
      expect(game.seated).toBe(true);
      expect(procession.view(game).area.interactions.find(npc => npc.id === 'school-classmate'))
        .toMatchObject({ x: 11, y: 6, sprite: 'school-student-bob-seated', facing: 'left' });
    });
    expect(positions.size).toBeGreaterThan(50);
    expect(procession.view(game).scriptedActors![0]).toMatchObject({ ...feetAtTile(SCHOOL_CLASSROOM.teacher.x, SCHOOL_CLASSROOM.teacher.y), moving: false, facing: 'right' });
  });

  it.each(['story.jh.entrance', 'story.hs.entrance'] as const)('automatically assembles two columns, crosses the corridor and seats the class for %s', id => {
    const { school, game, procession } = setup(id);
    const initialPupils = game.area.interactions.filter(actor => actor.kind === 'npc' && !actor.eventKey.endsWith('teacher')).length;
    expect(procession.start(id, 'to-gym')).toBe(true);
    const areas = new Set<string>(), segments = new Set<string>();
    let paired = false;
    const previous = new Map<string, { x: number; y: number }>();
    finish(procession, () => {
      areas.add(game.player.areaId); segments.add(procession.segment!);
      const view = procession.view(game);
      if (procession.segment === 'corridor') {
        for (const actor of view.scriptedActors ?? []) {
          const before = previous.get(actor.id);
          if (before) {
            expect(actor.x + 0.001, actor.id).toBeGreaterThanOrEqual(before.x);
            expect(actor.y + 0.001, actor.id).toBeGreaterThanOrEqual(before.y);
          }
          expect(['down', 'right'], actor.id).toContain(actor.facing);
          previous.set(actor.id, { x: actor.x, y: actor.y });
        }
      }
      expect(view.area).toBe(game.area);
      for (const actor of view.scriptedActors ?? []) {
        if (game.area.interactions.some(npc => npc.id === actor.id)) expect(view.hiddenActorIds?.has(actor.id)).toBe(true);
      }
      if (procession.segment === 'corridor' && game.player.x > 20 * 16 && game.player.x < 50 * 16) {
        const partner = view.scriptedActors?.find(actor => actor.id !== 'school-teacher' && actor.id !== 'high-school-teacher'
          && Math.abs(actor.x - game.player.x) < 0.1 && Math.abs(Math.abs(actor.y - game.player.y) - 16) < 0.1);
        paired ||= !!partner;
        for (const y of [4.5, 5.5]) {
          const lane = [...(view.scriptedActors ?? []), game.player]
            .filter(actor => Math.abs(actor.y - feetAtTile(0, y).y) < 0.01 && actor.x > 8 * 16)
            .sort((a, b) => b.x - a.x);
          for (let row = 1; row < lane.length; row++) expect(lane[row - 1].x - lane[row].x).toBeCloseTo(24, 5);
        }
      }
    });
    expect([...areas]).toEqual([school.classroom, id === 'story.jh.entrance' ? 'school-corridor-1f' : 'high-school-corridor-1f', school.gym]);
    expect(segments).toEqual(new Set(['gather', 'classroom-exit', 'corridor', 'gym']));
    expect(paired).toBe(true);
    expect(game.seated).toBe(true);
    expect(game.player).toMatchObject({ areaId: school.gym, ...feetAtTile(21, 16), facing: 'down' });
    const view = procession.view(game);
    expect(view.scriptedActors?.filter(actor => actor.seated && actor.id !== `${school.facilityId}-teacher`)).toHaveLength(initialPupils);
    expect(new Set(view.scriptedActors?.map(actor => `${actor.x}:${actor.y}`)).size).toBe(view.scriptedActors?.length);
    expect(visibleAuthoredActors(view).some(actor => actor.id === `${school.gym}-teacher-14`)).toBe(false);
    expect(view.scriptedActors?.filter(actor => actor.id === `${school.facilityId}-teacher`)).toHaveLength(1);
    expect(view.scriptedActors?.find(actor => actor.id === `${school.facilityId}-teacher`))
      .toMatchObject({ ...feetAtTile(14, 24), seated: true, facing: 'down' });
    for (const actor of view.scriptedActors?.filter(actor => actor.seated && actor.id !== `${school.facilityId}-teacher`) ?? []) {
      expect(SCHOOL_GYM.classColumns[0]).toContain(Math.floor(actor.x / 16));
    }
  });

  it.each(['story.jh.entrance', 'story.hs.entrance'] as const)('keeps pupil routes out of other seat rows and brings the principal on stage for %s', id => {
    const { school, game, procession } = setup(id);
    expect(procession.start(id, 'to-gym')).toBe(true);
    const visited = new Map<string, Set<number>>();
    let principalEntered = false;
    finish(procession, () => {
      if (procession.segment !== 'gym') return;
      const view = procession.view(game);
      const actors = [...(view.scriptedActors ?? []), { ...game.player, id: 'player' }];
      for (const actor of actors) {
        if (actor.id.endsWith('-principal')) {
          expect(game.seated).toBe(true);
          expect((view.scriptedActors ?? []).filter(a => a.id !== actor.id).every(a => a.seated)).toBe(true);
          principalEntered ||= 'moving' in actor && actor.moving;
          continue;
        }
        const x = Math.floor(actor.x / 16), y = Math.floor((actor.y - 4) / 16);
        if (SCHOOL_GYM.classColumns.some(block => x >= block[0] && x <= block[block.length - 1]) && y >= 7 && y <= 22) {
          const rows = visited.get(actor.id) ?? new Set<number>();
          rows.add(y);
          visited.set(actor.id, rows);
        }
      }
    });
    expect(principalEntered).toBe(true);
    const view = procession.view(game);
    expect(view.scriptedActors?.find(a => a.id.endsWith('-principal'))).toMatchObject({
      ...feetAtTile(21, 28), facing: 'up', moving: false,
    });
    const actors = [...(view.scriptedActors ?? []), { ...game.player, id: 'player' }];
    for (const actor of actors) {
      const y = Math.floor((actor.y - 4) / 16);
      for (const row of visited.get(actor.id) ?? []) expect([y - 1, y]).toContain(row);
    }
    expect(visited.get('player')?.size).toBeGreaterThan(1);
    procession.setCeremonyView(true);
    expect(procession.returnAfterCeremony('wrong')).toBe(false);
    expect(game.player.areaId).toBe(school.gym);
    expect(procession.returnAfterCeremony(school.classmate)).toBe(true);
    expect(game.player.areaId).toBe(school.classroom);
    expect(game.seated).toBe(true);
    expect(game.serialize().areaId).toBe(school.classroom);
    expect(procession.view(game).scriptedActors).toBeUndefined();
  });

  it('rebuilds the procession after a save was made in the corridor, then releases its temporary actors on leaving', () => {
    const { school, game, procession } = setup();
    expect(procession.start('story.jh.entrance', 'to-gym')).toBe(true);
    while (procession.segment !== 'corridor') procession.update(0.1);
    for (let i = 0; i < 15; i++) procession.update(0.1);
    const resumed = new Game(buildWorld(), { save: game.serialize() });
    expect(resumed.player.areaId).toBe('school-corridor-1f');
    const next = new SchoolProcession(resumed);
    expect(next.start('story.jh.entrance', 'to-gym')).toBe(true);
    finish(next);
    expect(resumed.player.areaId).toBe(school.gym);
    expect(resumed.seated).toBe(true);
    resumed.warp({ areaId: school.classroom, x: 4, y: 15, facing: 'up' });
    expect(next.view(resumed).scriptedActors).toBeUndefined();
  });

  it('refuses a second concurrent sequence and ignores invalid elapsed times', () => {
    const { game, procession } = setup();
    expect(procession.start('story.jh.entrance', 'teacher-entry')).toBe(true);
    expect(procession.start('story.jh.entrance', 'to-gym')).toBe(false);
    const before = { ...procession.view(game).scriptedActors![0] };
    procession.update(Number.NaN); procession.update(-1);
    expect(procession.view(game).scriptedActors![0]).toEqual(before);
    finish(procession);
  });

  it.each(['story.jh.entrance', 'story.hs.entrance'] as const)('safely resumes %s from the former gym seat and its approach', id => {
    const { school, game } = setup(id);
    for (const oldY of [9, 10]) {
      const save = { ...game.serialize(), areaId: school.gym, ...feetAtTile(11, oldY),
        story: { phase: 'stage', entranceSequence: { school: id, phase: 'ceremony' } } };
      const resumed = new Game(buildWorld(), { save });
      expect(resumed.player.areaId).toBe(school.gym);
      expect(canStand(resumed.area, resumed.player.x, resumed.player.y)).toBe(true);
      expect(resumed.serialize().assets).toEqual(save.assets);
      expect(resumed.seatAt(school.seat)).toBe(true);
      expect(resumed.player).toMatchObject({ ...feetAtTile(21, 16), facing: 'down' });
      const afterSeat = new Game(buildWorld(), { save: resumed.serialize() });
      expect(canStand(afterSeat.area, afterSeat.player.x, afterSeat.player.y)).toBe(true);
    }
  });
});
