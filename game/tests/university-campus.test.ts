import { describe, expect, it } from 'vitest';
import { DIR, feetAtTile, type Facing } from '../src/core/coords';
import { canStand } from '../src/map/explorer';
import { Game } from '../src/session/game';
import { buildWorld, findPath, type World } from '../src/world';
import { UNIVERSITY_ENTRY, UNIVERSITY_LOCATIONS, UNIVERSITY_ROOM_DIRECTORY } from '../src/world/university-campus';
import { initialLayout } from '../src/world/layouts/codec';
import { validateDocument } from '../src/editor/schema';
import { worldDocument } from '../src/world-editor/document';
import { trustedContext, worldRailLinks } from '../src/world-editor/trusted-context';
import { isSolidGround } from '../src/world/tiles';

function walkPortal(game: Game, portalId: string): void {
  const area = game.area, portal = area.def.portals.find(p => p.id === portalId)!;
  const solid = area.solid.slice();
  for (const [index, other] of area.portalAt) if (other.id !== portalId) solid[index] = 1;
  const from = { x: Math.floor(game.player.x / 16), y: Math.floor((game.player.y - 4) / 16) };
  const path = findPath({ ...area, solid }, from, portal.from);
  expect(path, `${area.def.id} -> ${portalId}`).not.toBeNull();
  for (let i = 1; i < path!.length; i++) {
    const delta = { x: path![i].x - path![i - 1].x, y: path![i].y - path![i - 1].y };
    const direction = (Object.keys(DIR) as Facing[]).find(d => DIR[d].dx === delta.x && DIR[d].dy === delta.y)!;
    for (let px = 0; px < 16 && game.player.areaId === area.def.id; px++) game.update(1 / 72, { dir: direction, run: false });
  }
  expect(game.player).toEqual({ areaId: portal.to.areaId, ...feetAtTile(portal.to.x, portal.to.y), facing: portal.to.facing });
}

function portalRoute(world: World, from: string, to: string): string[] {
  const queue = [{ id: from, path: [] as string[] }], seen = new Set([from]);
  for (const item of queue) {
    if (item.id === to) return item.path;
    for (const p of world.areas.get(item.id)!.def.portals) {
      if (seen.has(p.to.areaId) || !p.to.areaId.startsWith('university-')) continue;
      seen.add(p.to.areaId); queue.push({ id: p.to.areaId, path: [...item.path, p.id] });
    }
  }
  throw new Error(`No campus route: ${from} -> ${to}`);
}

describe('university teaching and student-service buildings', () => {
  it('exports room codes through the unchanged editor schema without uppercase style identifiers', () => {
    const world = buildWorld();
    expect(validateDocument(worldDocument(world), trustedContext(world, worldRailLinks(world)))).toEqual([]);
  });
  it('keeps room signs bound to one distinct physical board when exported to the world editor', () => {
    for (const area of buildWorld().areas.values()) {
      if (!/^(university-|high-school-)/.test(area.def.id)) continue;
      expect(() => initialLayout(area.def, 'facility-interiors'), area.def.id).not.toThrow();
      expect(new Set(area.def.objects.map(o => o.id)).size).toBe(area.def.objects.length);
      expect(new Set(area.def.interactions.map(i => i.id)).size).toBe(area.def.interactions.length);
    }
  });
  it('leaves every campus doorway free of wall-mounted boards and windows', () => {
    const mounted = new Set(['campus-room-sign', 'window', 'window-wall', 'blackboard', 'whiteboard', 'screen']);
    for (const area of buildWorld().areas.values()) {
      if (!/^(university-|high-school-(?:corridor-|special-|career-|health-|library-|science-|computer-|art-|music-|activities-))/.test(area.def.id)) continue;
      for (const portal of area.def.portals) for (const o of area.def.objects.filter(o => mounted.has(o.kind))) {
        const intersects = o.x < portal.from.x + (portal.from.w ?? 1) && o.x + o.w > portal.from.x && o.y <= portal.from.y && o.y + o.h > portal.from.y;
        expect(intersects, `${area.def.id}: ${o.id} covers ${portal.id}`).toBe(false);
      }
    }
  });
  it('mounts room plaques on real wall tiles and uses a supported directory in the lobby', () => {
    const world = buildWorld();
    for (const area of world.areas.values()) for (const o of area.objects.filter(o => o.kind === 'campus-room-sign')) {
      expect(isSolidGround(area.ground[o.y * area.width + o.x]), o.id).toBe(true);
    }
    const lobby = world.areas.get(UNIVERSITY_ENTRY.areaId)!;
    const directory = lobby.objects.find(o => o.kind === 'campus-directory')!;
    expect(lobby.interactions.find(i => i.name === '大学の総合案内')).toMatchObject({ x: directory.x, y: directory.y, w: directory.w });
  });
  it('matches corridor door positions to non-overlapping full-width room bays on each floor', () => {
    const world = buildWorld();
    for (const spec of UNIVERSITY_ROOM_DIRECTORY) {
      const hall = world.areas.get(spec.floor === 1 ? UNIVERSITY_ENTRY.areaId : 'university-corridor-2f')!;
      const area = world.areas.get(spec.id)!;
      const from = hall.def.portals.find(p => p.to.areaId === spec.id)!;
      expect(area.width).toBe(spec.w);
      expect(from.from.x).toBe(spec.bayX + spec.entryX);
      expect(from.to.x).toBe(spec.entryX);
      expect(area.def.portals[0].to.areaId).toBe(hall.def.id);
    }
    for (const floor of [1, 2]) for (const side of ['north', 'south']) {
      const bays = UNIVERSITY_ROOM_DIRECTORY.filter(r => r.floor === floor && r.side === side).sort((a, b) => a.bayX - b.bayX);
      for (let i = 1; i < bays.length; i++) expect(bays[i - 1].bayX + bays[i - 1].w).toBeLessThanOrEqual(bays[i].bayX);
    }
  });

  it('labels both stairways on each floor with the direction of their destination', () => {
    const world = buildWorld();
    for (const [areaId, signStyle, destination] of [
      [UNIVERSITY_ENTRY.areaId, 'campus-sign-stair-up-2f', 'university-corridor-2f'],
      ['university-corridor-2f', 'campus-sign-stair-down-1f', UNIVERSITY_ENTRY.areaId],
    ]) {
      const hall = world.areas.get(areaId)!;
      for (const side of ['west', 'east']) {
        const portal = hall.def.portals.find(p => p.id === `${areaId}-stairs-${side}`)!;
        expect(portal.to.areaId).toBe(destination);
        expect(hall.objects).toContainEqual(expect.objectContaining({
          kind: 'campus-room-sign', style: signStyle, x: portal.from.x + (side === 'west' ? 3 : -3), y: portal.from.y,
        }));
      }
    }
  });

  it('walks from the town entrance to every room and back using normal movement and both stair cores', () => {
    const world = buildWorld(), town = world.areas.get('town-neighbor')!;
    const entrance = town.def.portals.find(p => p.id === 'university-enter')!;
    expect(entrance.to).toEqual(UNIVERSITY_ENTRY);
    const game = new Game(world, { start: { areaId: town.def.id, x: entrance.from.x, y: entrance.from.y + 1, facing: 'up' } });
    walkPortal(game, entrance.id);
    for (const spec of UNIVERSITY_ROOM_DIRECTORY) {
      for (const id of portalRoute(world, game.player.areaId, spec.id)) walkPortal(game, id);
      expect(game.player.areaId).toBe(spec.id);
      for (const id of portalRoute(world, game.player.areaId, UNIVERSITY_ENTRY.areaId)) walkPortal(game, id);
    }
    walkPortal(game, 'university-lobby-interior-stairs-east');
    walkPortal(game, 'university-corridor-2f-stairs-west');
    walkPortal(game, 'university-exit');
    expect(game.player.areaId).toBe('town-neighbor');
  });

  it('gives every incoming doorway a clear landing, reachable return, and access to each room interaction', () => {
    const world = buildWorld();
    for (const source of world.areas.values()) for (const portal of source.def.portals) {
      if (!portal.to.areaId.startsWith('university-')) continue;
      const area = world.areas.get(portal.to.areaId)!, feet = feetAtTile(portal.to.x, portal.to.y);
      expect(canStand(area, feet.x, feet.y), portal.id).toBe(true);
      expect(area.portalAt.has(portal.to.y * area.width + portal.to.x), portal.id).toBe(false);
      for (const exit of area.def.portals) expect(findPath(area, portal.to, exit.from), `${portal.id} -> ${exit.id}`).not.toBeNull();
      for (const actor of area.interactions) {
        const cells = [];
        for (let x = actor.x; x < actor.x + (actor.w ?? 1); x++) for (let y = actor.y; y < actor.y + (actor.h ?? 1); y++) {
          cells.push({ x: x - 1, y }, { x: x + 1, y }, { x, y: y - 1 }, { x, y: y + 1 });
        }
        expect(cells.some(p => findPath(area, portal.to, p) !== null), `${portal.id}: ${actor.id}`).toBe(true);
      }
    }
  });

  it('places lecture chairs behind real desks and separates events into their functional rooms', () => {
    const world = buildWorld(), lecture = world.areas.get('university-interior')!;
    const desks = lecture.objects.filter(o => o.kind === 'lecture-desk');
    for (const desk of desks) {
      const seats = lecture.objects.filter(o => o.kind === 'chair-wood' && o.y === desk.y + desk.h && o.x >= desk.x && o.x < desk.x + desk.w);
      expect(seats.length).toBeGreaterThanOrEqual(2);
      for (const seat of seats) expect(seat.facing).toBe('up');
    }
    expect(desks.length).toBeGreaterThan(3);
    expect(lecture.objects.some(o => o.kind === 'sofa')).toBe(false);
    expect(lecture.interactions.find(i => i.id === 'university-professor')?.eventKey).toBe('school.university.teacher');
    expect(world.areas.get(UNIVERSITY_LOCATIONS.seminar.areaId)!.interactions.find(i => i.id === 'university-classmate')?.eventKey).toBe('school.university.friend');
    expect(world.areas.get(UNIVERSITY_LOCATIONS.circle.areaId)!.interactions.find(i => i.id === 'university-circlemate')?.eventKey).toBe('school.university.circle');
    expect(new Set(['lecture', 'seminar', 'circle', 'sharedPc', 'career'].map(k => UNIVERSITY_LOCATIONS[k as keyof typeof UNIVERSITY_LOCATIONS].areaId)).size).toBe(5);
    for (const p of Object.values(UNIVERSITY_LOCATIONS)) {
      const area = world.areas.get(p.areaId)!;
      expect(Object.values(DIR).some(d => {
        const feet = feetAtTile(p.x + d.dx, p.y + d.dy);
        return canStand(area, feet.x, feet.y);
      }), `${p.areaId}:${p.x},${p.y}`).toBe(true);
    }
  });
});
