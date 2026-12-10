import { describe, expect, it } from 'vitest';
import { MapExplorer, positionAt } from '../src/map/explorer';
import { STORY_ERRANDS } from '../src/story/config';
import { buildWorld, findPath, isSolidTile, LANDMARKS } from '../src/world';
import { NEIGHBOR_PLACES } from '../src/world/towns/neighbor-plan';

describe('学校の門柱と銘板', () => {
  it('中学校の正門の門柱で同じ通学路のおつかいを確認し、門と旧看板の場所を通れる', () => {
    const world = buildWorld();
    const town = world.areas.get('town-main')!;
    const errand = STORY_ERRANDS.find(item => item.id === 'school')!;
    const sign = town.interactions.find(item => item.eventKey === errand.eventKey)!;
    const post = town.objects.find(object => object.id === 'town-sign-102-20')!;
    expect(errand).toMatchObject({ facilityId: 'school', eventKey: 'school.route' });
    expect(post).toMatchObject({ kind: 'school-gatepost', style: 'nameplate', x: sign.x, y: sign.y, w: sign.w, solid: true });

    const gate = LANDMARKS.schoolGate;
    expect(sign).toMatchObject({ id: 'school-route-sign', x: gate.x - 3, y: gate.y - 1 });
    const approach = positionAt({ areaId: town.def.id, x: sign.x + 1, y: gate.y, facing: 'up' });
    const explorer = new MapExplorer(world, approach, () => {});
    expect(explorer.facingInteraction()?.id).toBe(sign.id);
    expect(isSolidTile(town, 102, 20)).toBe(false);
    for (const x of [gate.x - 1, gate.x, gate.x + 1]) expect(isSolidTile(town, x, gate.y - 1)).toBe(false);
    const entrance = town.def.portals.find(portal => portal.id === 'school-enter')!;
    expect(findPath(town, gate, entrance.from)).toBeTruthy();
  });

  it('みなと高校の案内を正面の銘板で読み、同じ玄関から入れる', () => {
    const world = buildWorld();
    const town = world.areas.get('town-neighbor')!;
    const building = town.objects.find(object => object.facilityId === 'high-school')!;
    const entrance = town.def.portals.find(portal => portal.facilityId === 'high-school')!;
    const sign = town.interactions.find(item => item.id === 'high-school-sign')!;
    expect(world.facilities.get('high-school')?.name).toBe('みなと高校');
    expect(building).toMatchObject({ kind: 'school', style: 'high-school', solid: true });
    const door = NEIGHBOR_PLACES.highSchool.door;
    expect(entrance).toMatchObject({ id: 'high-school-enter', from: door });
    expect(sign).toMatchObject({ eventKey: 'campus.high-school.sign', x: door.x + door.w, y: door.y, w: 2 });
    expect(town.objects.some(object => object.id === 'high-school-sign-board')).toBe(false);

    const approach = positionAt({ areaId: town.def.id, x: sign.x, y: sign.y + 1, facing: 'up' });
    const explorer = new MapExplorer(world, approach, () => {});
    expect(explorer.facingInteraction()?.id).toBe(sign.id);
    expect(isSolidTile(town, sign.x, sign.y)).toBe(true);
    expect(isSolidTile(town, sign.x, sign.y + 1)).toBe(false);
    expect(findPath(town, { x: sign.x, y: sign.y + 1 }, entrance.from)).toBeTruthy();
  });
});
