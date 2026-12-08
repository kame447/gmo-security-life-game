import { describe, expect, it } from 'vitest';
import { DIR, feetAtTile, type Facing } from '../src/core/coords';
import { LifeEventDirector } from '../src/events/director';
import { canStand } from '../src/map/explorer';
import { Game } from '../src/session/game';
import { STORY_PLACES } from '../src/story/config';
import { StoryDirector } from '../src/story/director';
import { STORY_EVENTS } from '../src/story/events';
import { newStoryState } from '../src/story/state';
import { HS_REGISTRATION } from '../src/story/experience/hs-registration';
import { buildWorld, findPath, LANDMARKS, validateWorld } from '../src/world';
import { isSolidGround } from '../src/world/tiles';
import { createSchoolGym, HIGH_SCHOOL_PREVIEW_ENTRY } from '../src/world/school-campus';
import { HIGH_SCHOOL_LOCATIONS, SCHOOL_CLASSROOM, SCHOOL_HALL } from '../src/world/school-layout';
import { HIGH_SCHOOL_SPECIAL_ROOMS } from '../src/world/campus-high-school';
import { toRuntime } from '../src/world/runtime';

const grades = [1, 2, 3];
const legacyRoom = 'school-classroom-interior';

function walkPortal(game: Game, destination: string, portalId?: string) {
  const { area, player } = game;
  const portal = area.def.portals.find(p => p.to.areaId === destination && (!portalId || p.id === portalId))!;
  expect(portal).toBeDefined();
  const solid = area.solid.slice();
  for (const [index, other] of area.portalAt) if (other !== portal) solid[index] = 1;
  const current = { x: Math.floor(player.x / 16), y: Math.floor((player.y - 4) / 16) };
  const route = findPath({ ...area, solid }, current, portal.from)!;
  expect(route, `${area.def.id} -> ${portal.id} from (${current.x},${current.y})`).not.toBeNull();
  for (let i = 1; i < route.length; i++) {
    const { x, y } = route[i], previous = route[i - 1];
    const direction = (Object.keys(DIR) as Facing[]).find(dir => DIR[dir].dx === x - previous.x && DIR[dir].dy === y - previous.y)!;
    for (let px = 0; px < 16 && game.player.areaId === area.def.id; px++) game.update(1 / 72, { dir: direction, run: false });
  }
  expect(game.player).toEqual({ areaId: destination, ...feetAtTile(portal.to.x, portal.to.y), facing: portal.to.facing });
}

describe('school campus maps', () => {
  it('connects every high-school specialist room to the correct floor with accessible work areas', () => {
    const world = buildWorld();
    for (const spec of HIGH_SCHOOL_SPECIAL_ROOMS) {
      const hallId = `high-school-special-corridor-${spec.floor}f`, roomId = `high-school-${spec.key}-interior`;
      const hall = world.areas.get(hallId)!, entry = hall.def.portals.find(p => p.to.areaId === roomId)!;
      const room = world.areas.get(roomId)!;
      const signStyle = `campus-sign-hs-${spec.key}`;
      expect(hall.objects).toContainEqual(expect.objectContaining({ kind: 'campus-room-sign', style: signStyle, x: entry.from.x + 2 }));
      expect(room.objects).toContainEqual(expect.objectContaining({ kind: 'campus-room-sign', style: signStyle }));
      const game = new Game(world, { start: { areaId: hallId, x: 1, y: 2, facing: 'right' } });
      walkPortal(game, roomId);
      expect(game.area.def.name).toContain(spec.name);
      for (const person of game.area.interactions.filter(i => i.kind === 'npc')) {
        expect(Object.values(DIR).some(d => findPath(game.area, entry.to, { x: person.x + d.dx, y: person.y + d.dy }) !== null), person.id).toBe(true);
      }
      walkPortal(game, hallId);
    }
    for (const { areaId, x, y } of Object.values(HIGH_SCHOOL_LOCATIONS)) {
      const area = world.areas.get(areaId)!;
      const arrival = [...world.areas.values()].flatMap(a => a.def.portals).find(p => p.to.areaId === areaId)!.to;
      expect(Object.values(DIR).some(d => findPath(area, arrival, { x: x + d.dx, y: y + d.dy }) !== null), areaId).toBe(true);
    }
  });

  it.each(['school', 'high-school'] as const)('uses the same %s gym and entrance for ordinary sport and ceremony setups', prefix => {
    const normal = toRuntime(createSchoolGym(prefix, false)), ceremony = toRuntime(createSchoolGym(prefix, true));
    expect(normal.def.id).toBe(ceremony.def.id);
    expect(normal.def.portals).toEqual(ceremony.def.portals);
    expect(normal.objects.some(o => o.kind === 'chair-wood')).toBe(false);
    expect(normal.interactions.some(i => i.id.includes('-pupil-'))).toBe(false);
    expect(normal.objects.filter(o => o.kind === 'goal')).toHaveLength(2);
    expect(ceremony.interactions.filter(i => i.id.includes('-pupil-'))).toHaveLength(71);
    const seat = ceremony.interactions.find(i => i.eventKey === (prefix === 'school' ? 'school.gym.seat' : 'school.high.gym.seat'))!;
    expect(seat).toMatchObject({ x: 21, y: 16 });
    const from = { x: 4, y: 2 };
    expect(findPath(normal, from, { x: 21, y: 16 })).not.toBeNull();
    expect(findPath(ceremony, from, { x: seat.x, y: seat.y + 1 })).not.toBeNull();
  });

  it('keeps both classroom doors beside the teaching wall with room-width spacing in the corridor', () => {
    const world = buildWorld(undefined, { includeHighSchoolPreview: true });
    const corridors = [...world.areas.values()].filter(area => /^(school|high-school|school-preview-high-school)-corridor-/.test(area.def.id));
    for (const corridor of corridors) {
      const frontDoors = corridor.def.portals.filter(portal => /-class-[123]$/.test(portal.id));
      expect(frontDoors).toHaveLength(3);
      for (const [index, door] of frontDoors.entries()) {
        const room = world.areas.get(door.to.areaId)!;
        if (index) expect(door.from.x - frontDoors[index - 1].from.x).toBe(room.width);
        const incoming = corridor.def.portals.filter(portal => portal.to.areaId === room.def.id);
        expect(incoming).toHaveLength(2);
        expect(room.def.portals.filter(portal => portal.to.areaId === corridor.def.id)).toHaveLength(2);
        const board = room.objects.find(object => object.kind === 'blackboard' || object.kind === 'high-school-teaching-board')!;
        expect(board.x).toBe(0);
        expect(board.facing).toBe('right');
        for (const exit of room.def.portals) expect(exit.from.y).toBe(room.height - 1);
        const desks = room.objects.filter(object => object.kind === 'sdesk');
        expect(desks.length).toBeGreaterThanOrEqual(12);
        expect(desks.every(desk => desk.facing === 'left')).toBe(true);
        for (const actor of room.interactions.filter(actor => actor.sprite?.endsWith('-seated'))) {
          expect(actor.facing, actor.id).toBe('left');
          expect(desks.some(desk => desk.x + desk.w === actor.x && desk.y === actor.y), actor.id).toBe(true);
        }
      }
    }
  });

  it('does not bounce through any school doorway or stair when the entry direction remains pressed', () => {
    const world = buildWorld(undefined, { includeHighSchoolPreview: true });
    for (const area of world.areas.values()) {
      if (area.def.kind !== 'indoor' || !/^(school|high-school|school-preview-high-school)-/.test(area.def.id)) continue;
      for (const portal of area.def.portals) {
        const direction = portal.from.y <= 1 ? 'up' : 'down';
        const game = new Game(world, { start: { areaId: area.def.id, x: portal.from.x,
          y: portal.from.y + (direction === 'up' ? 1 : -1), facing: direction } });
        walkPortal(game, portal.to.areaId, portal.id);
        for (let frame = 0; frame < 24; frame++) game.update(1 / 60, { dir: direction, run: true });
        expect(game.player.areaId, portal.id).toBe(portal.to.areaId);
      }
    }
  });

  it.each(['school', 'high-school'])('provides separate boys and girls toilets on every %s floor', prefix => {
    const world = buildWorld();
    for (const grade of grades) {
      const hall = world.areas.get(`${prefix}-corridor-${grade}f`)!;
      for (const [room, name] of [['toilets', '男子トイレ'], ['girls-toilets', '女子トイレ']]) {
        const id = `${prefix}-${room}${grade === 1 ? '' : `-${grade}f`}-interior`;
        const entry = hall.def.portals.find(portal => portal.to.areaId === id)!;
        expect(entry, id).toBeDefined();
        expect(entry.to.facing, id).toBe('down');
        const toilet = world.areas.get(id)!;
        expect(toilet.def.name).toContain(name);
        expect(toilet.objects.filter(object => object.kind === 'school-toilet').length).toBeGreaterThanOrEqual(3);
        expect(toilet.objects.some(object => object.kind === 'kitchen-sink')).toBe(true);
        expect(toilet.def.portals).toHaveLength(1);
        expect(toilet.def.portals[0].from.y).toBe(0);
        expect(toilet.def.portals[0].to).toMatchObject({ areaId: hall.def.id, facing: 'up' });
      }
    }
  });

  it.each([
    { prefix: 'school', highSchool: false },
    { prefix: 'school-preview-high-school', highSchool: true },
  ])('walks from every $prefix floor to all three classrooms and returns down the stairs', ({ prefix, highSchool }) => {
    const world = buildWorld(undefined, { includeHighSchoolPreview: highSchool });
    const corridor = (grade: number) => `${prefix}-corridor-${grade}f`;
    const classroom = (grade: number, section: number) => !highSchool && grade === 1 && section === 1
      ? legacyRoom : `${prefix}-classroom-${grade}-${section}`;
    const campusIds = grades.flatMap(grade => [corridor(grade), ...grades.map(section => classroom(grade, section))]);
    const campusAreas = new Map(campusIds.map(id => [id, world.areas.get(id)!]));
    expect(campusAreas.size).toBe(12);
    const start = highSchool ? HIGH_SCHOOL_PREVIEW_ENTRY : { areaId: 'town-main', ...LANDMARKS.schoolDoorFront, facing: 'up' as const };
    const game = new Game(world, { start });
    if (!highSchool) walkPortal(game, corridor(1));
    else {
      expect(validateWorld({ ...world, start, areas: campusAreas, facilities: new Map() })).toEqual([]);
      expect(world.areas.size - buildWorld().areas.size).toBe(12);
      expect([...buildWorld().areas.keys()].every(id => world.areas.has(id))).toBe(true);
    }
    for (const grade of grades) {
      for (const section of grades) {
        walkPortal(game, classroom(grade, section));
        const { def } = game.area;
        expect(def.name).toContain(`${grade}年${section}組`);
        expect(def.objects.map(o => o.kind)).toEqual(expect.arrayContaining(highSchool
          ? ['high-school-teaching-board', 'high-school-teacher-console', 'window', 'high-school-lockers', 'school-bulletin']
          : ['blackboard', 'tdesk', 'window', 'shelf', 'school-bulletin']));
        expect(def.objects.filter(o => o.kind === 'sdesk').length).toBeGreaterThanOrEqual(12);
        expect(def.interactions.some(i => i.kind === 'npc' && i.lines.some(Boolean))).toBe(true);
        walkPortal(game, corridor(grade));
      }
      if (grade < 3) walkPortal(game, corridor(grade + 1));
    }
    walkPortal(game, corridor(2));
    walkPortal(game, corridor(1));
    if (!highSchool) walkPortal(game, 'town-main');

    for (const area of campusAreas.values()) {
      expect(area.def.kind).toBe('indoor');
      for (const npc of area.interactions.filter(item => item.kind === 'npc')) {
        expect(isSolidGround(area.ground[npc.y * area.width + npc.x]), npc.id).toBe(false);
        expect(area.objects.some(o => o.solid && npc.x >= o.x && npc.x < o.x + o.w && npc.y >= o.y && npc.y < o.y + o.h), npc.id).toBe(false);
      }
      for (const portal of area.def.portals) {
        const target = world.areas.get(portal.to.areaId)!;
        const { x, y } = portal.to;
        const player = feetAtTile(x, y);
        expect(canStand(target, player.x, player.y), portal.id).toBe(true);
        expect(target.portalAt.has(y * target.width + x), portal.id).toBe(false);
        for (let dx = 0; dx < (portal.from.w ?? 1); dx++) {
          expect(isSolidGround(area.ground[portal.from.y * area.width + portal.from.x + dx]), portal.id).toBe(false);
        }
        expect(target.def.portals.some(p => p.to.areaId === area.def.id), portal.id).toBe(true);
      }
    }
  });

  it('connects the real neighboring-town high school to all nine classrooms and returns outside', () => {
    const world = buildWorld();
    const town = world.areas.get('town-neighbor')!;
    const entrance = town.def.portals.find(p => p.id === 'high-school-enter')!;
    const game = new Game(world, { start: { areaId: town.def.id, x: entrance.from.x, y: entrance.from.y + 1, facing: 'up' } });
    const corridor = (grade: number) => `high-school-corridor-${grade}f`;
    walkPortal(game, corridor(1));
    for (const grade of grades) {
      for (const section of grades) {
        const id = grade === 1 && section === 1 ? 'high-school-interior' : `high-school-classroom-${grade}-${section}`;
        walkPortal(game, id);
        expect(game.area.def.name).toContain(`${grade}年${section}組`);
        expect(game.area.interactions.filter(i => i.kind === 'npc').length).toBeGreaterThan(3);
        walkPortal(game, corridor(grade));
      }
      if (grade < 3) walkPortal(game, corridor(grade + 1));
    }
    walkPortal(game, corridor(2)); walkPortal(game, corridor(1)); walkPortal(game, 'town-neighbor');
  });

  it.each([
    { prefix: 'school', seat: 'school.gym.seat' },
    { prefix: 'high-school', seat: 'school.high.gym.seat' },
  ])('walks to the staff room, toilets and gym from the $prefix entry floor and back', ({ prefix, seat }) => {
    const world = buildWorld();
    const corridor = `${prefix}-corridor-1f`;
    const game = new Game(world, { start: { areaId: corridor, x: SCHOOL_HALL.entryDoor.x, y: SCHOOL_HALL.entryDoor.y - 2, facing: 'up' } });
    const services = game.area.def.portals.filter(portal => portal.to.areaId.startsWith(prefix)
      && !portal.to.areaId.includes('-corridor-') && !portal.to.areaId.includes('-classroom-') && portal.to.areaId !== 'high-school-interior');
    expect(services.length).toBeGreaterThanOrEqual(4);
    for (const { to: { areaId: destination } } of services) {
      walkPortal(game, destination);
      const landing = { x: Math.floor(game.player.x / 16), y: Math.floor((game.player.y - 4) / 16) };
      // Continue holding down after the entrance, as on a touchscreen.
      for (let frame = 0; frame < 9; frame++) game.update(1 / 60, { dir: 'down', run: true });
      expect(game.player.areaId).toBe(destination);
      if (destination.endsWith('-gym-interior')) {
        const point = game.area.interactions.find(actor => actor.eventKey === seat)!;
        expect(point.name).toBe('1年1組の席');
        expect(findPath(game.area, landing, { x: point.x, y: point.y + 1 })).not.toBeNull();
      }
      walkPortal(game, corridor);
    }
  });

  it.each([
    'school-classroom-2-1', 'school-classroom-3-1', 'high-school-classroom-2-1', 'high-school-classroom-3-1',
    'school-preview-high-school-classroom-1-1', 'school-preview-high-school-classroom-2-1', 'school-preview-high-school-classroom-3-1',
  ])('can walk from both side doors to the window-side and door-side classroom aisles in %s', id => {
    const world = buildWorld(undefined, { includeHighSchoolPreview: true });
    const area = world.areas.get(id)!;
    const arrivals = [...world.areas.values()].flatMap(source => source.def.portals.filter(portal => portal.to.areaId === id).map(portal => portal.to));
    expect(arrivals).toHaveLength(2);
    for (const entry of arrivals) for (let x = 1; x < area.width - 1; x++) {
      for (const y of [2, area.height - 2]) expect(findPath(area, entry, { x, y }), `${id} at (${x},${y})`).not.toBeNull();
    }
  });

  it.each(['school-classroom-interior', 'high-school-interior'])('gives seated pupils distinct topics in %s', id => {
    const room = buildWorld().areas.get(id)!;
    const remarks = room.interactions.filter(actor => actor.eventKey.includes('.pupil.')).map(actor => actor.lines[0]);
    expect(remarks.length).toBeGreaterThan(4);
    expect(new Set(remarks).size).toBe(remarks.length);
  });

  it.each(['school', 'high-school'])('routes the %s entrance hall to the classrooms on either side of the shoe lockers', prefix => {
    const area = buildWorld().areas.get(`${prefix}-corridor-1f`)!;
    const classList = area.def.interactions.find(item => item.id === `${prefix}-class-list`)!;
    expect(classList).toMatchObject(SCHOOL_HALL.classList);
    const lobby = { x: SCHOOL_HALL.entryDoor.x, y: SCHOOL_HALL.entryDoor.y - 2 };
    for (let x = classList.x; x < classList.x + (classList.w ?? 1); x++) {
      const cell = classList.y * area.width + x;
      expect(isSolidGround(area.ground[cell])).toBe(true);
      expect(area.interactionAt.get(cell)?.id).toBe(classList.id);
      const front = { x, y: classList.y + 1 };
      const feet = feetAtTile(front.x, front.y);
      expect(canStand(area, feet.x, feet.y)).toBe(true);
      expect(findPath(area, lobby, front)).not.toBeNull();
    }
    for (const section of [1, 3]) {
      const portal = area.def.portals.find(item => item.id === `${area.def.id}-class-${section}`)!;
      const path = findPath(area, lobby, portal.from)!;
      expect(path).not.toBeNull();
      expect(path.some(({ y }) => y < classList.y)).toBe(true);
      expect(path.some(({ x, y }) => y === classList.y && x >= classList.x && x < classList.x + (classList.w ?? 1))).toBe(false);
    }
  });

  it('varies desk groups, empty chairs and school pupils while keeping the high-school examination seat free', () => {
    const world = buildWorld();
    const rooms = [1, 2, 3].map(section => world.areas.get(`school-classroom-3-${section}`)!);
    const desks = rooms.map(room => room.def.objects.filter(item => item.kind === 'sdesk').map(({ x, y }) => [x, y]));
    const pupils = rooms.map(room => room.interactions.filter(actor => actor.eventKey.includes('.pupil.')));
    expect(new Set(desks.map(layout => JSON.stringify(layout))).size).toBe(3);
    // Every desk chair has its own pupil, so the head count follows the desk layout.
    for (const [index, room] of rooms.entries()) {
      const seats = room.def.objects.filter(item => item.kind === 'sdesk').length;
      expect(pupils[index].length).toBe(seats);
      expect(new Set(pupils[index].map(actor => `${actor.x},${actor.y}`)).size).toBe(seats);
    }
    for (const room of rooms) expect(room.def.objects.some(item => item.kind === 'chair-wood')).toBe(true);
    for (const group of pupils) {
      expect(new Set(group.map(actor => actor.sprite)).size).toBe(3);
      expect(group.every(actor => actor.sprite?.startsWith('school-student-'))).toBe(true);
    }
    const highSchool = world.areas.get('high-school-interior')!;
    const { x, y } = SCHOOL_CLASSROOM.examSeat;
    expect(highSchool.solid[highSchool.width * y + x]).toBe(0);
  });

  it('keeps high-school uniforms in the real campus, preview and added school rooms', () => {
    const world = buildWorld(undefined, { includeHighSchoolPreview: true });
    const campuses = ['high-school', 'school-preview-high-school'];
    for (const prefix of campuses) {
      const actors = [...world.areas.values()].filter(area => area.def.id.startsWith(`${prefix}-`))
        .flatMap(area => area.interactions.filter(actor => actor.kind === 'npc'));
      expect(actors.length, prefix).toBeGreaterThan(20);
      for (const actor of actors) expect(actor.sprite, actor.id).toMatch(/^hs-/);
    }
  });

  it('keeps the legacy room, NPCs, story place and loadable position for the first school day', () => {
    const world = buildWorld();
    expect([...world.areas.keys()].some(id => id.startsWith('school-preview-high-school-'))).toBe(false);
    expect(STORY_PLACES.juniorHigh.areaIds).toEqual([legacyRoom]);
    const room = world.areas.get(legacyRoom)!;
    expect(room.interactions.find(i => i.eventKey === 'school.teacher')).toMatchObject({ id: 'school-teacher', ...SCHOOL_CLASSROOM.teacher });
    expect(room.interactions.find(i => i.eventKey === 'school.classmate')).toMatchObject({ id: 'school-classmate', ...SCHOOL_CLASSROOM.classmate });

    const director = StoryDirector.resume({ ...newStoryState(), phase: 'errands' }, new LifeEventDirector(STORY_EVENTS));
    const save = { v: 1, variantId: world.variant.id, areaId: legacyRoom, ...feetAtTile(10, 3), facing: 'up' };
    const game = new Game(world, { save, sink: { onMapEvent: event => director.onMapEvent(event) } });
    expect(game.player.areaId).toBe(save.areaId);
    expect(canStand(room, game.player.x, game.player.y)).toBe(true);
    expect(director.canUsePortal(world.areas.get('town-main')!.def.portals.find(p => p.id === 'school-enter')!)).toBe(false);
    const reply = director.onMapEvent({ type: 'portal-blocked', areaId: 'town-main', portalId: 'school-enter' });
    expect(reply?.lines.join()).toContain('通う中学校');
    expect(director.errandsDone).toContain('school');
  });

  it('seats the familiar classmates at real desks and stands them when moved to another room', () => {
    const world = buildWorld();
    for (const [areaId, key] of [['school-classroom-interior', 'school.classmate'], ['high-school-interior', 'school.high.friend']]) {
      const area = world.areas.get(areaId)!, friend = area.interactions.find(actor => actor.eventKey === key)!;
      expect(friend).toMatchObject({ x: 11, y: 6, facing: 'left' });
      expect(friend.sprite).toMatch(/-seated$/);
      expect(area.objects.find(object => object.kind === 'chair-wood' && object.x === 11 && object.y === 6))
        .toMatchObject({ facing: 'left', solid: false });
      expect(area.interactions.filter(actor => actor.x === 11 && actor.y === 6)).toHaveLength(1);
      expect(findPath(area, { x: 4, y: 16 }, { x: 11, y: 7 })).not.toBeNull();
    }
    const moved = HS_REGISTRATION.placements.filter(placement => 'interaction' in placement && placement.interaction?.id === 'high-school-classmate');
    expect(moved).toHaveLength(2);
    for (const placement of moved) if ('interaction' in placement) expect(placement.interaction?.sprite).toBe('hs-student-girl');
  });
});
