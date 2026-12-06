import { describe, expect, it } from 'vitest';
import { feetAtTile, TILE } from '../src/core/coords';
import { buildingRearGround, isExteriorBuilding, objectGroundFootprint } from '../src/core/object-geometry';
import type { AreaDef, ObjectDef } from '../src/core/types';
import { assembleEditorWorld } from '../src/editor/runtime';
import { validateDocument, type EditorDocument } from '../src/editor';
import { canStand, HITBOX, MapExplorer, positionAt, WALK_SPEED } from '../src/map/explorer';
import { buildAreaMap, MAP_CELL } from '../src/minimap/model';
import { buildWorld, type World } from '../src/world';
import { PedestrianNetwork } from '../src/world/pedestrian-journeys';
import { toRuntime } from '../src/world/runtime';
import { T } from '../src/world/tiles';
import { worldDocument } from '../src/world-editor/document';

const world = buildWorld();
const buildings = [...world.areas.values()].filter(area => area.def.kind === 'outdoor')
  .flatMap(area => area.objects.filter(isExteriorBuilding).map(building => ({ id: building.id!, area, building })));

function isolatedBuilding(source: AreaDef, building: ObjectDef): World {
  const ground = new Uint8Array(source.width * source.height).fill(T.GRASS);
  const rear = buildingRearGround(building)!;
  for (const x of [building.x - 1, building.x + building.w]) {
    for (let y = rear.y; y <= building.y + building.h; y++) ground[y * source.width + x] = T.SIDEWALK;
  }
  const area = toRuntime({ ...source, ground, objects: [building], interactions: [],
    portals: building.facilityId ? source.portals.filter(p => p.facilityId === building.facilityId) : [] });
  return { areas: new Map([[source.id, area]]), facilities: new Map(), variant: world.variant,
    start: { areaId: source.id, x: building.x - 1, y: rear.y + rear.h - 1, facing: 'right' } };
}

function editorFixture(): EditorDocument {
  return {
    schemaVersion: 1, id: 'building-editor', tileSize: 16,
    start: { areaId: 'building-yard', x: 2, y: 2, facing: 'down' },
    catalogs: { sprites: ['friend'], eventKeys: ['yard.friend'] },
    areas: [{ id: 'building-yard', name: '建物の裏', kind: 'outdoor', width: 24, height: 18,
      ground: Array(24 * 18).fill(T.GRASS) }],
    facilities: [], portals: [],
    objects: [{ id: 'yard-building', areaId: 'building-yard', kind: 'house', x: 6, y: 4, w: 7, h: 6, solid: true }],
    interactions: [{ id: 'yard-friend', areaId: 'building-yard', kind: 'npc', name: '友達', x: 8, y: 5,
      solid: true, sprite: 'friend', facing: 'down', eventKey: 'yard.friend', lines: ['裏の道も通れるね。'] }],
  };
}

describe('building ground footprints', () => {
  it('covers all 66 authored buildings in both towns', () => {
    expect(buildings).toHaveLength(66);
    expect(buildings.filter(row => row.area.def.id === 'town-main')).toHaveLength(41);
    expect(buildings.filter(row => row.area.def.id === 'town-neighbor')).toHaveLength(25);
  });

  it.each(buildings)('$id keeps its rear walkable and its base solid, with only active doors carved out', ({ area: source, building }) => {
    const fixture = isolatedBuilding(source.def, building), area = fixture.areas.get(source.def.id)!;
    const rear = buildingRearGround(building)!, base = objectGroundFootprint(building);
    expect(base.y + base.h).toBe(building.y + building.h);
    for (let y = building.y; y < building.y + building.h; y++) for (let x = building.x; x < building.x + building.w; x++) {
      const expected = y < base.y || area.portalAt.has(y * area.width + x);
      const feet = feetAtTile(x, y);
      expect(canStand(area, feet.x, feet.y), `${x},${y}`).toBe(expected);
    }
    const explorer = new MapExplorer(fixture, positionAt(fixture.start), () => {});
    const target = feetAtTile(building.x + building.w, rear.y + rear.h - 1);
    explorer.update((target.x - explorer.player.x) / WALK_SPEED, { dir: 'right', run: false });
    expect(explorer.player.x).toBeCloseTo(target.x, 8);
    expect(explorer.player.y).toBe(target.y);
    expect(explorer.player.areaId).toBe(source.def.id);

    const wallX = Array.from({ length: base.w }, (_, dx) => base.x + dx)
      .find(x => !area.portalAt.has((base.y + base.h - 1) * area.width + x))!;
    explorer.reset(positionAt({ areaId: source.def.id, x: wallX, y: base.y + base.h, facing: 'up' }));
    explorer.update(TILE / WALK_SPEED, { dir: 'up', run: false });
    expect(explorer.player.y).toBe((base.y + base.h) * TILE + HITBOX.h);
  });

  it.each(buildings)('$id lets NPC routes pass behind the roof without routing through the ground floor', ({ area: source, building }) => {
    const fixture = isolatedBuilding(source.def, building), area = fixture.areas.get(source.def.id)!;
    const rear = buildingRearGround(building)!, base = objectGroundFootprint(building);
    const network = new PedestrianNetwork(area), row = rear.y + rear.h - 1;
    const path = network.path({ x: building.x - 1, y: row }, { x: building.x + building.w, y: row });
    expect(path).not.toBeNull();
    expect(path).toHaveLength(building.w + 2);
    expect(path!.every(p => p.y === row && canStand(area, feetAtTile(p.x, p.y).x, feetAtTile(p.x, p.y).y))).toBe(true);
    expect(network.open({ x: base.x, y: base.y })).toBe(false);
  });

  it('preserves props, terrain and NPC obstacles under an overlapping roof and leaves unrelated lawns out of NPC routes', () => {
    const document = editorFixture(), source = assembleEditorWorld(document).areas.get('building-yard')!.def;
    source.objects.push({ id: 'rear-tree', kind: 'tree', x: 9, y: 5, w: 1, h: 1, solid: true });
    const area = toRuntime(source), network = new PedestrianNetwork(area);
    for (const x of [8, 9]) {
      const feet = feetAtTile(x, 5);
      expect(canStand(area, feet.x, feet.y)).toBe(false);
      expect(network.open({ x, y: 5 })).toBe(false);
    }
    expect(network.open({ x: 7, y: 5 })).toBe(true);
    expect(network.open({ x: 2, y: 2 })).toBe(false);
    for (const tile of [T.WATER, T.RAIL, T.RAIL_GUARD, T.ASPHALT, T.CROSSING]) {
      const ground = source.ground.slice(); ground[5 * source.width + 7] = tile;
      const blocked = toRuntime({ ...source, ground });
      expect(new PedestrianNetwork(blocked).open({ x: 7, y: 5 }), `tile ${tile}`).toBe(false);
    }
  });

  it('keeps full footprints for props and does not create negative rear space for tiny legacy buildings', () => {
    for (const kind of ['tree', 'bench', 'counter', 'gazebo']) {
      const object = { kind, x: 3, y: 4, w: 2, h: 6 };
      expect(objectGroundFootprint(object)).toEqual({ x: 3, y: 4, w: 2, h: 6 });
      expect(buildingRearGround(object)).toBeUndefined();
    }
    for (const h of [1, 2]) {
      const object = { kind: 'house', x: 3, y: 4, w: 2, h };
      expect(objectGroundFootprint(object)).toEqual({ x: 3, y: 4, w: 2, h });
      expect(buildingRearGround(object)).toBeUndefined();
    }
  });

  it('uses the same runtime collision after editor serialization and permits a person behind a building', () => {
    const document = worldDocument(world);
    const rebuilt = assembleEditorWorld(JSON.parse(JSON.stringify(document)) as EditorDocument);
    for (const [id, area] of world.areas) expect(rebuilt.areas.get(id)!.solid, id).toEqual(area.solid);
    const fixture = editorFixture();
    expect(validateDocument(fixture)).toEqual([]);
    fixture.interactions[0].y = 8;
    expect(validateDocument(fixture)).toContainEqual(expect.objectContaining({ path: 'interactions.yard-friend', code: 'overlap' }));
  });

  it('shows the ground floor on the minimap and leaves the rear passage visible as ground', () => {
    const fixture = editorFixture(), area = assembleEditorWorld(fixture).areas.get('building-yard')!;
    const building = area.objects[0], footprint = objectGroundFootprint(building);
    building.facilityId = 'yard-home';
    const map = buildAreaMap(area, [{ id: 'yard-home', name: '家', kind: 'home', areaId: area.def.id,
      interior: 'background', state: 'closed' }]);
    expect(map.cells[building.y * area.width + building.x]).toBe(MAP_CELL.grass);
    expect(map.cells[footprint.y * area.width + footprint.x]).toBe(MAP_CELL.building);
    expect(map.markers).toContainEqual({ id: 'yard-home', name: '家', kind: 'home',
      x: footprint.x + footprint.w / 2, y: footprint.y + footprint.h / 2 });
  });
});
