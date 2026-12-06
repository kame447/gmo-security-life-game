import { describe, expect, it } from 'vitest';
import { MapExplorer, canStand, positionAt } from '../src/map/explorer';
import { buildWorld, findPath, isSolidTile } from '../src/world';
import { T } from '../src/world/tiles';

describe('掲示板の衝突と案内', () => {
  it('中高の校内とプレビューにある全掲示が壁の上にあり、幅全体から読める', () => {
    const world = buildWorld(undefined, { includeHighSchoolPreview: true });
    let boardCount = 0;
    for (const area of world.areas.values()) {
      const boards = area.objects.filter(object => object.kind === 'school-bulletin');
      for (const board of boards) {
        boardCount++;
        const label = `${area.def.id} (${board.x},${board.y})`;
        const boardInteraction = area.interactions.find(item => item.kind === 'sign' &&
          item.x === board.x && item.y === board.y && item.w === board.w);
        expect(boardInteraction, label).toBeDefined();
        for (let x = board.x; x < board.x + board.w; x++) {
          expect(area.ground[board.y * area.width + x], label).toBe(T.WALL);
          const standing = positionAt({ areaId: area.def.id, x, y: board.y, facing: 'up' });
          expect(canStand(area, standing.x, standing.y), label).toBe(false);
          const front = positionAt({ areaId: area.def.id, x, y: board.y + 1, facing: 'up' });
          expect(canStand(area, front.x, front.y), label).toBe(true);
          const explorer = new MapExplorer(world, front, () => {});
          expect(explorer.facingInteraction()?.eventKey, label).toBe(boardInteraction?.eventKey);
        }
      }
    }
    expect(boardCount).toBe(38);
  });

  it.each([
    ['school-corridor-1f', 'school.class-list'],
    ['high-school-corridor-1f', 'high-school.class-list'],
  ])('%s の昇降口から左右の教室を行き来してクラス案内を読める', (areaId, key) => {
    const area = buildWorld().areas.get(areaId)!;
    const list = area.interactions.find(item => item.eventKey === key)!;
    const left = area.def.portals.find(portal => portal.id === `${areaId}-class-1`)!;
    const right = area.def.portals.find(portal => portal.id === `${areaId}-class-3`)!;
    const entrance = area.def.portals.find(portal => portal.to.areaId.startsWith('town-'))!;
    expect(findPath(area, entrance.from, { x: list.x, y: list.y + 1 })).toBeTruthy();
    expect(findPath(area, left.from, right.from)).toBeTruthy();
    for (const x of [8, 9, 10, 11]) expect(isSolidTile(area, x, 4)).toBe(false);
  });

  it.each([
    ['town-main', 'neighborhood.board'],
    ['town-neighbor', 'neighbor.board'],
  ])('%s の屋外掲示板は通り抜けられず、歩道から読める', (areaId, key) => {
    const world = buildWorld();
    const area = world.areas.get(areaId)!;
    const board = area.interactions.find(item => item.eventKey === key)!;
    const front = positionAt({ areaId, x: board.x, y: board.y + 1, facing: 'up' });
    expect(isSolidTile(area, board.x, board.y)).toBe(true);
    expect(canStand(area, front.x, front.y)).toBe(true);
    const explorer = new MapExplorer(world, front, () => {});
    expect(explorer.facingInteraction()?.eventKey).toBe(board.eventKey);
  });
});
