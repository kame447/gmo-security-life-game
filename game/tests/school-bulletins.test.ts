import { describe, expect, it } from 'vitest';
import { MapExplorer, canStand, positionAt } from '../src/map/explorer';
import { buildWorld, findPath, isSolidTile } from '../src/world';
import { T } from '../src/world/tiles';
import { SCHOOL_HALL } from '../src/world/school-layout';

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
          item.x === board.x && item.y === board.y && (item.w ?? 1) === board.w);
        const decorativePreviewList = area.def.id === 'school-preview-high-school-corridor-1f'
          && board.x === SCHOOL_HALL.classList.x && board.y === SCHOOL_HALL.classList.y;
        if (!decorativePreviewList) expect(boardInteraction, label).toBeDefined();
        for (const fixture of area.objects.filter(object => object.kind === 'window' || object.kind === 'blackboard')) {
          const overlaps = board.x < fixture.x + fixture.w && board.x + board.w > fixture.x
            && board.y < fixture.y + fixture.h && board.y + board.h > fixture.y;
          expect(overlaps, `${label} overlaps ${fixture.id}`).toBe(false);
        }
        const southWall = board.y === area.height - 1;
        for (let x = board.x; x < board.x + board.w; x++) {
          expect([T.WALL, T.WALL_TOP], label).toContain(area.ground[board.y * area.width + x]);
          const standing = positionAt({ areaId: area.def.id, x, y: board.y, facing: 'up' });
          expect(canStand(area, standing.x, standing.y), label).toBe(false);
          const front = positionAt({ areaId: area.def.id, x, y: board.y + (southWall ? -1 : 1), facing: southWall ? 'down' : 'up' });
          expect(canStand(area, front.x, front.y), label).toBe(true);
          if (boardInteraction) {
            const explorer = new MapExplorer(world, front, () => {});
            expect(explorer.facingInteraction()?.eventKey, label).toBe(boardInteraction.eventKey);
          }
        }
      }
    }
    expect(boardCount).toBeGreaterThanOrEqual(38);
  });

  it.each([
    ['school-corridor-1f', 'school.class-list'],
    ['high-school-corridor-1f', 'high-school.class-list'],
  ])('%s の昇降口から左右の教室を行き来してクラス案内を読める', (areaId, key) => {
    const area = buildWorld().areas.get(areaId)!;
    const list = area.interactions.find(item => item.eventKey === key)!;
    const entrance = area.def.portals.find(portal => portal.to.areaId.startsWith('town-'))!;
    const lobby = { x: entrance.from.x, y: entrance.from.y - 1 };
    const walking = { ...area, solid: area.solid.slice() };
    for (const cell of area.portalAt.keys()) walking.solid[cell] = 1;
    for (let x = list.x; x < list.x + (list.w ?? 1); x++) {
      expect(findPath(walking, lobby, { x, y: list.y + 1 }), `${key} at x=${x}`).toBeTruthy();
    }
    for (const section of [1, 3]) {
      const classroom = area.def.portals.find(portal => portal.id === `${areaId}-class-${section}`)!;
      expect(findPath(walking, lobby, { x: classroom.from.x, y: classroom.from.y + 1 }), classroom.id).toBeTruthy();
    }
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
