import { describe, expect, it } from 'vitest';
import { DIR, feetAtTile, type Facing } from '../src/core/coords';
import { LifeEventDirector } from '../src/events/director';
import { canStand } from '../src/map/explorer';
import { Game } from '../src/session/game';
import { STORY_PLACES } from '../src/story/config';
import { StoryDirector } from '../src/story/director';
import { STORY_EVENTS } from '../src/story/events';
import { newStoryState } from '../src/story/state';
import { buildWorld, findPath, LANDMARKS, validateWorld } from '../src/world';
import { isSolidGround } from '../src/world/tiles';
import { HIGH_SCHOOL_PREVIEW_ENTRY } from '../src/world/school-campus';

const grades = [1, 2, 3];
const legacyRoom = 'school-classroom-interior';

function walkPortal(game: Game, destination: string) {
  const { area, player } = game;
  const portal = area.def.portals.find(p => p.to.areaId === destination)!;
  expect(portal).toBeDefined();
  const solid = area.solid.slice();
  for (const [index, other] of area.portalAt) if (other !== portal) solid[index] = 1;
  const current = { x: Math.floor(player.x / 16), y: Math.floor((player.y - 4) / 16) };
  const route = findPath({ ...area, solid }, current, portal.from)!;
  expect(route).not.toBeNull();
  for (let i = 1; i < route.length; i++) {
    const { x, y } = route[i], previous = route[i - 1];
    const direction = (Object.keys(DIR) as Facing[]).find(dir => DIR[dir].dx === x - previous.x && DIR[dir].dy === y - previous.y)!;
    for (let px = 0; px < 16 && game.player.areaId === area.def.id; px++) game.update(1 / 72, { dir: direction, run: false });
  }
  expect(game.player).toEqual({ areaId: destination, ...feetAtTile(portal.to.x, portal.to.y), facing: portal.to.facing });
}

describe('school campus maps', () => {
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
        expect(def.objects.map(o => o.kind)).toEqual(expect.arrayContaining(['blackboard', 'tdesk', 'window', 'shelf', 'school-bulletin']));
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
    const game = new Game(world, { start: { areaId: corridor, x: 12, y: 6, facing: 'up' } });
    for (const service of ['staff-room', 'toilets', 'gym']) {
      const destination = `${prefix}-${service}-interior`;
      walkPortal(game, destination);
      const landing = { x: Math.floor(game.player.x / 16), y: Math.floor((game.player.y - 4) / 16) };
      // Continue holding down after the entrance, as on a touchscreen.
      for (let frame = 0; frame < 9; frame++) game.update(1 / 60, { dir: 'down', run: true });
      expect(game.player.areaId).toBe(destination);
      if (service === 'gym') {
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
  ])('can walk from the door to every cell of the left aisle in %s', id => {
    const world = buildWorld(undefined, { includeHighSchoolPreview: true });
    const area = world.areas.get(id)!;
    for (let y = 4; y <= 9; y++) expect(findPath(area, { x: 8, y: 10 }, { x: 1, y }), `${id} at y=${y}`).not.toBeNull();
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
    expect(classList).toMatchObject({ x: 11, y: 4, w: 4 });
    const lobby = { x: 12, y: 6 };
    for (let x = classList.x; x < classList.x + (classList.w ?? 1); x++) {
      const cell = classList.y * area.width + x;
      expect(isSolidGround(area.ground[cell])).toBe(true);
      expect(area.interactionAt.get(cell)?.id).toBe(classList.id);
      const front = { x, y: classList.y + 1 };
      const feet = feetAtTile(front.x, front.y);
      expect(canStand(area, feet.x, feet.y)).toBe(true);
      expect(findPath(area, lobby, front)).not.toBeNull();
    }
    for (const [section, crossesHall] of [[1, (x: number) => x < 9], [3, (x: number) => x > 15]] as const) {
      const portal = area.def.portals.find(item => item.id === `${area.def.id}-class-${section}`)!;
      const path = findPath(area, lobby, portal.from)!;
      expect(path.some(({ x, y }) => y === 4 && crossesHall(x))).toBe(true);
      expect(path.some(({ x, y }) => y === 4 && x >= 9 && x <= 15)).toBe(false);
    }
  });

  it('varies desk groups, empty chairs and school pupils while keeping the high-school examination seat free', () => {
    const world = buildWorld();
    const rooms = [1, 2, 3].map(section => world.areas.get(`school-classroom-3-${section}`)!);
    const desks = rooms.map(room => room.def.objects.filter(item => item.kind === 'sdesk').map(({ x, y }) => [x, y]));
    const pupils = rooms.map(room => room.interactions.filter(actor => actor.eventKey.includes('.pupil.')));
    expect(new Set(desks.map(layout => JSON.stringify(layout))).size).toBe(3);
    expect(new Set(pupils.map(group => group.length)).size).toBeGreaterThan(1);
    for (const room of rooms) expect(room.def.objects.some(item => item.kind === 'chair-wood')).toBe(true);
    for (const group of pupils) {
      expect(new Set(group.map(actor => actor.sprite)).size).toBe(3);
      expect(group.every(actor => actor.sprite?.startsWith('school-student-'))).toBe(true);
    }
    const highSchool = world.areas.get('high-school-interior')!;
    expect(highSchool.solid[highSchool.width * 9 + 6]).toBe(0);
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
    expect(room.interactions.find(i => i.eventKey === 'school.teacher')).toMatchObject({ id: 'school-teacher', x: 10, y: 2 });
    expect(room.interactions.find(i => i.eventKey === 'school.classmate')).toMatchObject({ id: 'school-classmate', x: 12, y: 6 });

    const director = StoryDirector.resume({ ...newStoryState(), phase: 'errands' }, new LifeEventDirector(STORY_EVENTS));
    const save = { v: 1, variantId: world.variant.id, areaId: legacyRoom, ...feetAtTile(10, 3), facing: 'up' };
    const game = new Game(world, { save, sink: { onMapEvent: event => director.onMapEvent(event) } });
    expect(game.player).toMatchObject({ areaId: save.areaId, x: save.x, y: save.y, facing: save.facing });
    expect(director.canUsePortal(world.areas.get('town-main')!.def.portals.find(p => p.id === 'school-enter')!)).toBe(false);
    const reply = director.onMapEvent({ type: 'portal-blocked', areaId: 'town-main', portalId: 'school-enter' });
    expect(reply?.lines.join()).toContain('通う中学校');
    expect(director.errandsDone).toContain('school');
  });
});
