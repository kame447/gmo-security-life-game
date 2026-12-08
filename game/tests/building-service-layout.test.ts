import { describe, expect, it, vi } from 'vitest';
import { clerkEvents } from '../src/app/clerk-events';
import { DIR, feetAtTile, TILE } from '../src/core/coords';
import type { MapEventSink } from '../src/core/types';
import { ALL_STORE_CONTACTS } from '../src/data/stores';
import { positionAt, RUN_SPEED } from '../src/map/explorer';
import { interiorEntranceTile } from '../src/render/ground';
import { facadeDoor } from '../src/render/sprites';
import { Game } from '../src/session/game';
import { TRAIN_NETWORK } from '../src/travel/network';
import { buildWorld, findPath, isSolidTile, validateWorld } from '../src/world';
import { isAccessible, interactionFacing, neighbors, toRuntime } from '../src/world/runtime';
import { getStationFlow, STATION_FLOW_IDS } from '../src/world/station-flow';
import { NEIGHBOR_PLACES } from '../src/world/towns/neighbor-plan';

const world = buildWorld();
const buildings = [...world.areas.values()].filter(area => area.def.kind === 'outdoor').flatMap(town =>
  town.def.portals.filter(entry => world.areas.get(entry.to.areaId)?.def.kind === 'indoor')
    .map(entry => ({ id: entry.id, town, entry })));

describe('building entrances in both towns', () => {
  it('exercises all 20 enterable buildings', () => {
    expect(buildings.filter(row => row.town.def.id === 'town-main')).toHaveLength(10);
    // Includes the izakaya south of the neighbor station (welcome party) and the vocational school.
    expect(buildings.filter(row => row.town.def.id === 'town-neighbor')).toHaveLength(10);
  });

  it.each(buildings)('$id matches the façade door, entry tiles, interior frame and mat', ({ town, entry }) => {
    const building = town.objects.find(object => object.facilityId === entry.facilityId);
    expect(building).toBeDefined();
    const first = entry.from.x, width = entry.from.w ?? 1;
    expect(entry.from.y).toBe(building!.y + building!.h - 1);
    expect(facadeDoor(town, building!)).toEqual({ x: (first - building!.x) * TILE, width: width * TILE });
    const actualX = [];
    for (let x = building!.x; x < building!.x + building!.w; x++) {
      if (town.portalAt.get(entry.from.y * town.width + x) === entry) actualX.push(x);
    }
    expect(actualX).toEqual(Array.from({ length: width }, (_, offset) => first + offset));

    const room = world.areas.get(entry.to.areaId)!;
    const exit = room.def.portals.find(portal => portal.facilityId === entry.facilityId && portal.to.areaId === town.def.id);
    expect(exit).toBeDefined();
    expect(exit!.from.y).toBe(room.height - 1);
    expect(entry.to).toMatchObject({ x: exit!.from.x, facing: 'up' });
    const arrivalDistance = exit!.from.y - entry.to.y;
    expect(arrivalDistance).toBeGreaterThanOrEqual(1);
    expect(room.portalAt.has(entry.to.y * room.width + entry.to.x)).toBe(false);
    expect(exit!.to).toMatchObject({ x: first, y: entry.from.y + 1, facing: 'down' });
    for (let x = 0; x < room.width; x++) {
      const insideDoor = x >= exit!.from.x && x < exit!.from.x + (exit!.from.w ?? 1);
      expect(interiorEntranceTile(room, x, exit!.from.y)).toBe(insideDoor ? 'frame' : undefined);
      expect(interiorEntranceTile(room, x, exit!.from.y - 1)).toBe(insideDoor ? 'mat' : undefined);
      if (insideDoor) {
        expect(isSolidTile(room, x, exit!.from.y)).toBe(false);
        expect(isSolidTile(room, x, exit!.from.y - 1)).toBe(false);
        expect(isSolidTile(room, x, entry.to.y)).toBe(false);
      }
    }

    for (const x of actualX) {
      const game = new Game(world);
      game.player = positionAt({ ...exit!.to, x, facing: 'up' });
      game.update(TILE / RUN_SPEED, { dir: 'up', run: true });
      expect(game.player).toEqual(positionAt(entry.to));
      game.update(arrivalDistance * TILE / RUN_SPEED, { dir: 'down', run: true });
      expect(game.player).toEqual(positionAt(exit!.to));
    }
  });

  it('keeps the neighbor bookstore approach clear in the middle of the façade', () => {
    const town = world.areas.get('town-neighbor')!;
    const building = town.objects.find(object => object.facilityId === 'neighbor-shop-bookstore')!;
    const entry = town.def.portals.find(portal => portal.facilityId === building.facilityId)!;
    expect(entry.from).toEqual(NEIGHBOR_PLACES.bookstore.door);
    expect(entry.from.x).toBe(building.x + Math.floor(building.w / 2));
    expect(isSolidTile(town, entry.from.x, entry.from.y + 1)).toBe(false);
  });

  it('calls both shop facilities and their rooms カフェ', () => {
    for (const contact of ALL_STORE_CONTACTS.filter(store => store.catalogId === 'cafe')) {
      expect(world.facilities.get(contact.storeId)?.name).toBe('カフェ');
      expect(world.areas.get(contact.interiorAreaId)?.def.name).toMatch(/カフェ$/);
    }
  });
});

describe('customer-facing checkout in all ten shops', () => {
  it.each(ALL_STORE_CONTACTS)('$storeId has no isolated walkable tiles behind the counter', store => {
    const area = world.areas.get(store.interiorAreaId)!;
    const exit = area.def.portals[0].from;
    const queue = [{ x: exit.x, y: exit.y - 1 }];
    const reached = new Set([queue[0].y * area.width + queue[0].x]);
    for (let head = 0; head < queue.length; head++) {
      for (const point of neighbors(queue[head])) {
        const index = point.y * area.width + point.x;
        if (reached.has(index) || isSolidTile(area, point.x, point.y) || area.portalAt.has(index)) continue;
        reached.add(index);
        queue.push(point);
      }
    }
    const trapped = Array.from(area.solid.keys()).filter(index => !area.solid[index] &&
      !area.portalAt.has(index) && !reached.has(index));
    expect(trapped.map(index => ({ x: index % area.width, y: Math.floor(index / area.width) }))).toEqual([]);
  });

  it.each(ALL_STORE_CONTACTS)('$storeId keeps its customer checkout across one solid register tile', store => {
    const area = world.areas.get(store.interiorAreaId)!;
    const clerk = area.interactions.find(item => item.eventKey === store.clerkEventKey)!;
    expect(clerk).toMatchObject({ kind: 'npc', facing: 'down', solid: true });
    const register = area.objects.find(object => object.solid && object.kind.endsWith('-counter') &&
      object.style !== 'side' && object.x <= clerk.x && object.x + object.w > clerk.x && object.y === clerk.y + 1);
    expect(register).toBeDefined();
    expect(area.objects.some(object => object.solid && clerk.x >= object.x && clerk.x < object.x + object.w &&
      clerk.y >= object.y && clerk.y < object.y + object.h)).toBe(false);
    const front = { x: clerk.x, y: clerk.y + 2 };
    const arrival = { x: area.def.portals[0].from.x, y: area.height - 2 };
    expect(findPath(area, arrival, front)).not.toBeNull();
    expect(isSolidTile(area, clerk.x, clerk.y + 1)).toBe(true);

    let sink: MapEventSink;
    const game = new Game(world, { sink: { onMapEvent: event => sink.onMapEvent(event) } });
    const open = vi.fn();
    sink = clerkEvents(game, { openPanel: (_id, show) => { show?.(); return true; } }, open);
    game.player = { areaId: area.def.id, ...feetAtTile(front.x, front.y), facing: 'up' };
    const before = { ...game.player };
    expect(game.facingInteraction()).toBe(clerk);
    game.action();
    expect(open).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ store, catalog: expect.objectContaining({ id: store.catalogId }) }));
    game.update(1, { dir: 'up', run: true });
    expect(game.player).toMatchObject({ x: before.x });
    expect(game.player.y - 8).toBeGreaterThanOrEqual((clerk.y + 2) * TILE);

    for (const facing of ['left', 'right', 'down'] as const) {
      const { dx, dy } = DIR[facing];
      // Open staff aisles are deliberate. Only the legacy enclosed shops bar all side approaches.
      if (!['cafe','konbini'].includes(store.catalogId))
        expect(findPath(area, arrival, { x: clerk.x - dx, y: clerk.y - dy })).toBeNull();
      const x = clerk.x - 2 * dx, y = clerk.y - 2 * dy;
      expect(interactionFacing(area, x, y, facing)).not.toBe(clerk);
    }
  });
});

describe('both station ticket windows', () => {
  it.each(STATION_FLOW_IDS)('%s has a staffed window on the public side of the gates', id => {
    const flow = getStationFlow(id);
    const area = world.areas.get(flow.gate.areaId)!;
    const staff = area.interactions.find(item => item.sprite === 'staff')!;
    expect(staff.eventKey).toBe(id === 'station' ? 'station.staff' : 'neighbor.station.staff');
    const counter = area.objects.find(object => object.id === staff.id + '-counter')!;
    expect(counter).toMatchObject({ kind: 'ticket-window-counter', x: staff.x - 1, y: staff.y + 1, w: 3, solid: true });
    const front = { x: staff.x, y: staff.y + 2 };
    const exit = area.def.portals[0].from;
    const start = { x: exit.x, y: exit.y - 1 };
    for (const target of [front, flow.gate.front, flow.gate.outside, flow.machine.front]) {
      expect(findPath(area, start, target)).not.toBeNull();
    }
    const customerCell = front.y * area.width + front.x;
    expect(isAccessible(area, staff, new Set([customerCell]))).toBe(true);
    expect(isAccessible(area, staff, new Set([start.y * area.width + start.x]))).toBe(false);
    const game = new Game(world);
    game.player = { areaId: area.def.id, ...feetAtTile(front.x, front.y), facing: 'up' };
    expect(game.facingInteraction()).toBe(staff);
    game.action();
    expect(game.dialog).toMatchObject({ speaker: '駅員さん', lines: [expect.stringContaining('券売機'), expect.any(String)] });
  });

  it('reports an unreachable window when both its public approach and staff side opening are obstructed', () => {
    const target = world.areas.get(getStationFlow('station').gate.areaId)!;
    const staff = target.interactions.find(item => item.eventKey === 'station.staff')!;
    const approaches=[];
    for(let y=0;y<target.height;y++)for(let x=0;x<target.width;x++) {
      if(isSolidTile(target,x,y))continue;
      if((Object.keys(DIR) as (keyof typeof DIR)[]).some(facing=>interactionFacing(target,x,y,facing)?.id===staff.id))
        approaches.push({id:`blocked-window-approach-${x}-${y}`,kind:'bench',x,y,w:1,h:1,solid:true});
    }
    expect(approaches.length).toBeGreaterThan(1);
    const blocked = toRuntime({ ...target.def, objects: [...target.objects,...approaches] });
    const changed = { ...world, areas: new Map(world.areas).set(target.def.id, blocked) };
    expect(validateWorld(changed, { railLinks: TRAIN_NETWORK.railLinks() })).toContain('Unreachable interaction: station-staff');
  });

  it('keeps every interaction and portal reachable by the normal world rules', () => {
    expect(validateWorld(world, { railLinks: TRAIN_NETWORK.railLinks() })).toEqual([]);
  });
});
