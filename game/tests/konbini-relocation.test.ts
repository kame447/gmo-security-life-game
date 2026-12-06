import { describe, expect, it } from 'vitest';
import { feetAtTile, TILE, type Facing } from '../src/core/coords';
import { objectGroundFootprint } from '../src/core/object-geometry';
import { RUN_SPEED } from '../src/map/explorer';
import { Game } from '../src/session/game';
import { parseSave, type SaveData } from '../src/state/save';
import { buildWorld, CHILDHOOD_VARIANT, findPath, isSolidTile, LANDMARKS } from '../src/world';
import { MAIN_STATION_LAYOUT } from '../src/world/landmarks';
import { T } from '../src/world/tiles';

function move(game: Game, dir: Facing, pixels: number): void {
  for (let i = 0; i < pixels; i++) game.update(1 / RUN_SPEED, { dir, run: true });
}

describe('station-neighborhood konbini', () => {
  it('preserves the facility, editor object ID and interior at the new station-side address', () => {
    const world = buildWorld(), town = world.areas.get('town-main')!;
    expect(world.facilities.get('shop-konbini')).toEqual({
      id: 'shop-konbini', kind: 'konbini', name: 'コンビニ', areaId: 'town-main', interior: 'full', state: 'open',
    });
    const buildings = town.objects.filter(o => o.facilityId === 'shop-konbini');
    expect(buildings).toHaveLength(1);
    expect(buildings[0]).toMatchObject({ id: 'town-shop-51-47', kind: 'shop', style: 'konbini',
      x: 42, y: 67, w: 9, h: 6, solid: true, facilityId: 'shop-konbini' });
    expect(LANDMARKS.konbiniDoorFront).toEqual({ x: 46, y: 73 });
    expect(town.def.portals.filter(p => p.id === 'konbini-enter')).toHaveLength(1);
    expect(town.def.portals.find(p => p.id === 'konbini-enter')?.from).toEqual({ x: 46, y: 72 });
    expect(town.portalAt.get(72 * town.width + 46)?.id).toBe('konbini-enter');
    expect(town.portalAt.get(72 * town.width + 63)).toBeUndefined();
    const interior = world.areas.get('shop-konbini-interior')!;
    expect(interior.interactions.map(i => i.eventKey)).toEqual([
      'shopping.konbini.clerk', 'shopping.konbini.snacks', 'shopping.konbini.drinks', 'customer.konbini.after-school',
    ]);
    expect(interior.def.portals.find(p => p.id === 'konbini-exit')?.to).toEqual({
      areaId: 'town-main', ...LANDMARKS.konbiniDoorFront, facing: 'down',
    });
  });

  it('connects home, station and shopping street and supports an actual enter/exit roundtrip', () => {
    const world = buildWorld(), town = world.areas.get('town-main')!;
    for (const key of ['homeFront', 'stationFront', 'shoppingStreet'] as const) {
      expect(findPath(town, LANDMARKS[key], LANDMARKS.konbiniDoorFront), `route from ${key}`).not.toBeNull();
    }
    const save: SaveData = { v: 1, variantId: world.variant.id, areaId: 'town-main',
      ...feetAtTile(LANDMARKS.konbiniDoorFront.x, LANDMARKS.konbiniDoorFront.y), facing: 'up' };
    const game = new Game(world, { save });
    for (let i = 0; i < 32 && game.player.areaId === 'town-main'; i++) move(game, 'up', 1);
    expect(game.player.areaId).toBe('shop-konbini-interior');
    const exit = game.area.def.portals.find(p => p.id === 'konbini-exit')!;
    expect(Math.floor(game.player.x / TILE)).toBe(exit.from.x);
    for (let i = 0; i < 48 && game.player.areaId === 'shop-konbini-interior'; i++) move(game, 'down', 1);
    expect(game.player).toEqual({ areaId: 'town-main',
      ...feetAtTile(LANDMARKS.konbiniDoorFront.x, LANDMARKS.konbiniDoorFront.y), facing: 'down' });
  });

  it('keeps a paved approach and connects every retained shop to the station neighborhood', () => {
    const town = buildWorld().areas.get('town-main')!, front = LANDMARKS.konbiniDoorFront;
    for (let y = front.y; y <= front.y + 2; y++) {
      expect([T.PLAZA, T.SIDEWALK]).toContain(town.ground[y * town.width + front.x]);
      expect(isSolidTile(town, front.x, y)).toBe(false);
    }
    for (const kind of ['greengrocer', 'bookstore', 'candy', 'bakery', 'cafe', 'pharmacy']) {
      const facilityId = `shop-${kind}`, portal = town.def.portals.find(p => p.facilityId === facilityId)!;
      expect(town.objects.filter(o => o.facilityId === facilityId)).toHaveLength(1);
      expect(findPath(town, LANDMARKS.stationFront, { x: portal.from.x, y: portal.from.y + 1 }), kind).not.toBeNull();
    }
    // Keep existing editor addresses when the railway moves through the former lots.
    for (const id of ['town-shop-60-59', 'town-house-70-59', 'town-apartment-70-66']) {
      const building = town.objects.find(o => o.id === id)!;
      expect(building).toBeDefined();
      expect(['house', 'apartment']).toContain(building.kind);
      expect(building.facilityId).toBeUndefined();
    }
  });

  it('closes the new entrance in variants and recovers saves blocked by the moved building', () => {
    for (const variant of [
      { ...CHILDHOOD_VARIANT, facilityStates: { 'shop-konbini': 'closed' as const } },
      { ...CHILDHOOD_VARIANT, disabledPortals: ['konbini-enter'] },
    ]) {
      const town = buildWorld(variant).areas.get('town-main')!;
      expect(town.def.portals.some(p => p.id === 'konbini-enter')).toBe(false);
      expect(town.portalAt.get(72 * town.width + 46)).toBeUndefined();
      expect(isSolidTile(town, 46, 72)).toBe(true);
    }
    const world = buildWorld();
    const oldSave = (x: number, y: number) => parseSave({ v: 1, variantId: world.variant.id,
      areaId: 'town-main', ...feetAtTile(x, y), facing: 'down' }, world)!;
    const preserved = oldSave(54, 53);
    expect({ x: preserved.x, y: preserved.y }).toEqual(feetAtTile(54, 53));
    const behindRoof = oldSave(46, 69);
    expect({ x: behindRoof.x, y: behindRoof.y }).toEqual(feetAtTile(46, 69));
    const shop = world.areas.get('town-main')!.objects.find(o => o.facilityId === 'shop-konbini')!;
    const footprint = objectGroundFootprint(shop);
    const recovered = oldSave(footprint.x + Math.floor(footprint.w / 2), footprint.y);
    expect({ x: recovered.x, y: recovered.y }).toEqual(feetAtTile(world.start.x, world.start.y));
  });

  it('keeps the shop away from the rail buffer and the station footprint', () => {
    const town = buildWorld().areas.get('town-main')!;
    const shop = town.objects.find(o => o.facilityId === 'shop-konbini')!;
    expect(shop.y).toBeGreaterThanOrEqual(MAIN_STATION_LAYOUT.trackY + MAIN_STATION_LAYOUT.trackRows + 2);
    const station = town.objects.find(o => o.facilityId === 'station')!;
    expect(station).toMatchObject(MAIN_STATION_LAYOUT.building);
    expect(shop.x + shop.w).toBeLessThan(station.x);
    for (let y = shop.y; y < shop.y + shop.h; y++) for (let x = shop.x; x < shop.x + shop.w; x++) {
      expect([T.CROSSING, T.RAIL, T.RAIL_GUARD]).not.toContain(town.ground[y * town.width + x]);
    }
  });
});
