import { expect, test } from 'vitest';
import { DIR } from '../src/core/coords';
import type { SpawnPoint } from '../src/core/types';
import { canStand, MapExplorer, positionAt } from '../src/map/explorer';
import { STORY_PLACES } from '../src/story/config';
import { JH_ADMISSIONS } from '../src/story/experience/jh-admissions';
import { jhAdmissionsRegistration } from '../src/story/experience/jh-registration';
import { installExperiencePlacements } from '../src/story/experience/registry';
import { buildWorld, findPath, stationGateLinks, type AreaRuntime } from '../src/world';
import { inside, neighbors, type Point } from '../src/world/runtime';
import { HIGH_SCHOOL_PREVIEW_ENTRY } from '../src/world/school-campus';
import { isSolidGround, T } from '../src/world/tiles';

type Footprint = Point & { w?: number; h?: number };

function cells({ x, y, w = 1, h = 1 }: Footprint): Point[] {
  return Array.from({ length: w * h }, (_, i) => ({ x: x + i % w, y: y + Math.floor(i / w) }));
}

function flood(seeds: readonly number[], edges: ReadonlyMap<number, readonly number[]>): Set<number> {
  const reached = new Set(seeds);
  const queue = [...reached];
  for (let head = 0; head < queue.length; head++) {
    for (const next of edges.get(queue[head]) ?? []) {
      if (reached.has(next)) continue;
      reached.add(next);
      queue.push(next);
    }
  }
  return reached;
}

// PR #171 addresses the four game classrooms and three preview classrooms.
// The exception is limited to those exact floor cells. All interactions still have to work.
function pendingClassroomAisle(area: AreaRuntime, { x, y }: Point): boolean {
  return x === 1 && y >= 4 && y <= 9 && (
    /^(school|high-school)-classroom-[23]-1$/.test(area.def.id)
    || /^school-preview-high-school-classroom-[123]-1$/.test(area.def.id)
  );
}

test('every indoor area has valid footprints and usable routes from its arrivals', () => {
  const world = buildWorld(undefined, { includeHighSchoolPreview: true });
  const stationLinks = stationGateLinks(world);
  const arrivals = [...world.areas.values()].flatMap(area => area.def.portals.map(portal => portal.to));
  arrivals.push(HIGH_SCHOOL_PREVIEW_ENTRY);
  const errors: string[] = [];

  for (const area of world.areas.values()) {
    if (area.def.kind !== 'indoor') continue;
    const { id } = area.def;
    const index = ({ x, y }: Point) => y * area.width + x;
    const point = (tile: number) => ({ x: tile % area.width, y: Math.floor(tile / area.width) });
    const at = ({ x, y }: Point) => `(${x}, ${y})`;
    const spawn = (p: Point, facing: SpawnPoint['facing'] = 'up') => positionAt({ ...p, areaId: id, facing });
    const report = (message: string) => errors.push(`${id}: ${message}`);
    const furnitureAt = new Map<number, (typeof area.objects)[number]>();
    const npcAt = new Map<number, string>();

    for (const object of area.objects) {
      // Surface decals, wall fixtures and door artwork can share their backing tile.
      if (!object.solid && object.layer === 'decal') continue;
      for (const p of cells(object)) {
        const tile = index(p);
        if (!inside(area, p.x, p.y) || isSolidGround(area.ground[tile]) || area.portalAt.has(tile)) {
          report(`${object.id ?? object.kind} on wall, doorway or outside at ${at(p)}`);
        }
        const other = furnitureAt.get(tile);
        if (other) report(`${object.id ?? object.kind} overlaps ${other.id ?? other.kind} at ${at(p)}`);
        furnitureAt.set(tile, object);
      }
    }

    for (const interaction of area.interactions) {
      for (const p of cells(interaction)) {
        const tile = index(p);
        const furniture = furnitureAt.get(tile);
        if (interaction.kind === 'npc') {
          // The occupied cafe chair is drawn under the matching seated NPC and both stop walking.
          const seated = furniture?.kind === 'cafe-chair' && furniture.layer === 'decal'
            && interaction.solid && interaction.sprite?.endsWith('-seated');
          if (!inside(area, p.x, p.y) || isSolidGround(area.ground[tile]) || area.portalAt.has(tile)
              || npcAt.has(tile) || (furniture && !seated)) {
            report(`${interaction.id} has an obstructed NPC footprint at ${at(p)}`);
          }
          npcAt.set(tile, interaction.id);
        } else if (interaction.solid && !furniture && !isSolidGround(area.ground[tile])
            && area.ground[tile] !== T.TICKET_GATE) {
          report(`${interaction.id} blocks walking on a tile with no artwork at ${at(p)}`);
        }
      }
    }

    const walkable = new Set<number>();
    for (const [tile, ground] of area.ground.entries()) {
      const p = point(tile);
      const atEdge = p.x === 0 || p.y === 0 || p.x === area.width - 1 || p.y === area.height - 1;
      const portal = area.portalAt.has(tile);
      if (atEdge && !isSolidGround(ground) && !portal) report(`open perimeter at ${at(p)}`);
      const expectedSolid = !portal && (isSolidGround(ground) || Boolean(furnitureAt.get(tile)?.solid)
        || Boolean(area.interactionAt.get(tile)?.solid));
      const { x, y } = spawn(p);
      const canWalk = canStand(area, x, y);
      if (canWalk === expectedSolid) report(`footprint collision mismatch at ${at(p)}`);
      if (canWalk) walkable.add(tile);
    }

    const forward = new Map<number, number[]>();
    const backward = new Map<number, number[]>();
    const addEdge = (from: number, to: number) => {
      if (!walkable.has(from) || !walkable.has(to)) return;
      forward.get(from)!.push(to);
      backward.get(to)!.push(from);
    };
    for (const tile of walkable) {
      forward.set(tile, []);
      backward.set(tile, []);
    }
    for (const tile of walkable) {
      if (area.portalAt.has(tile)) continue; // Entering a portal ends movement in this room.
      for (const next of neighbors(point(tile))) if (inside(area, next.x, next.y)) addEdge(tile, index(next));
    }
    for (const { from, to } of stationLinks) {
      if (from.areaId === id && to.areaId === id) addEdge(index(from), index(to));
    }

    const explorer = new MapExplorer(world, spawn({ x: 1, y: 1 }), () => {});
    const approaches = new Map<string, Set<number>>();
    for (const tile of walkable) {
      if (area.portalAt.has(tile)) continue;
      for (const facing of Object.keys(DIR) as SpawnPoint['facing'][]) {
        explorer.player = spawn(point(tile), facing);
        const interaction = explorer.facingInteraction();
        if (!interaction) continue;
        const positions = approaches.get(interaction.id) ?? new Set<number>();
        positions.add(tile);
        approaches.set(interaction.id, positions);
      }
    }

    const entries = new Map(arrivals.filter(entry => entry.areaId === id).map(entry => [index(entry), entry]));
    if (!entries.size) report('no arrival point');
    const exits = [...area.portalAt.keys()];
    const canReturn = flood(exits, backward);
    for (const tile of walkable) {
      const p = point(tile);
      if (!canReturn.has(tile) && !pendingClassroomAisle(area, p)) report(`no exit route from ${at(p)}`);
    }
    for (const [tile, entry] of entries) {
      if (!walkable.has(tile) || area.portalAt.has(tile)) report(`invalid arrival at ${at(entry)}`);
      const reached = flood([tile], forward);
      for (const target of walkable) {
        const p = point(target);
        if (!reached.has(target) && !pendingClassroomAisle(area, p)) report(`arrival ${at(entry)} cannot reach ${at(p)}`);
      }
      for (const interaction of area.interactions) {
        if (![...(approaches.get(interaction.id) ?? [])].some(position => reached.has(position))) {
          report(`arrival ${at(entry)} cannot interact with ${interaction.id}`);
        }
      }
    }
  }

  expect(errors).toEqual([]);
});

test('the school arrivals can reach the temporary admissions interactions', () => {
  const world = buildWorld();
  const classrooms = new Set<string>([...STORY_PLACES.juniorHigh.areaIds, ...STORY_PLACES.highSchool.areaIds]);
  const arrivals = [...world.areas.values()].flatMap(area => area.def.portals.map(portal => portal.to));
  const placements = jhAdmissionsRegistration(STORY_PLACES).placements.filter(placement => classrooms.has(placement.areaId));
  expect(placements.some(placement => placement.at.stepIds.includes(JH_ADMISSIONS.exam))).toBe(true);

  for (const placement of placements) {
    const { areaId, interaction } = placement;
    const restore = installExperiencePlacements(world, [placement]);
    try {
      const area = world.areas.get(areaId)!;
      const entries = arrivals.filter(entry => entry.areaId === areaId);
      expect(entries.length, areaId).toBeGreaterThan(0);
      const solid = area.solid.slice();
      for (const tile of area.portalAt.keys()) solid[tile] = 1;
      const explorer = new MapExplorer(world, positionAt(entries[0]), () => {});
      const approaches: Point[] = [];
      for (const cell of cells(interaction)) {
        for (const facing of Object.keys(DIR) as SpawnPoint['facing'][]) {
          const { dx, dy } = DIR[facing];
          const point = { x: cell.x - dx, y: cell.y - dy };
          explorer.player = positionAt({ areaId, ...point, facing });
          if (canStand(area, explorer.player.x, explorer.player.y) && explorer.facingInteraction()?.id === interaction.id) {
            approaches.push(point);
          }
        }
      }
      if (placement.at.stepIds.includes(JH_ADMISSIONS.exam)) {
        const seat = positionAt({ ...interaction, areaId, facing: 'up' });
        expect(canStand(area, seat.x, seat.y), interaction.id).toBe(true);
      }
      for (const entry of entries) {
        expect(approaches.some(point => findPath({ ...area, solid }, entry, point)),
          `${interaction.id} from ${areaId} (${entry.x}, ${entry.y})`).toBe(true);
      }
    } finally {
      restore();
    }
  }
});
