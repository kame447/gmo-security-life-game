import { describe, expect, it } from 'vitest';
import { DEFAULT_APPEARANCE } from '../src/core/appearance';
import { feetAtTile } from '../src/core/coords';
import { Game } from '../src/session/game';
import { canStand } from '../src/map/explorer';
import { buildWorld } from '../src/world';
import { drawPlayer, drawSeatedPlayer, stageLook } from '../src/render/player-sprite';
import type { C2D } from '../src/render/draw';

describe('school seating', () => {
  it.each([
    ['school-classroom-interior', 'school.classroom.seat'],
    ['school-gym-interior', 'school.gym.seat'],
    ['high-school-interior', 'school.high.classroom.seat'],
    ['high-school-gym-interior', 'school.high.gym.seat'],
  ])('sits on the real chair in %s, saves safely and stands on movement', (areaId, eventKey) => {
    const world = buildWorld();
    const area = world.areas.get(areaId)!;
    const seat = area.interactions.find(item => item.eventKey === eventKey)!;
    const start = { areaId, x: seat.x, y: seat.y + 1, facing: 'up' as const };
    const game = new Game(world, { start, sink: { onMapEvent(e) {
      if (e.type === 'interact' && e.eventKey === eventKey) return { speaker: '自分', lines: ['着席した。'], seat: true };
    } } });
    expect(canStand(area, game.player.x, game.player.y)).toBe(true);
    game.action();
    expect(game.dialog?.lines).toEqual(['着席した。']);
    expect(game.seated).toBe(true);
    expect(game.player).toEqual({ areaId, ...feetAtTile(seat.x, seat.y), facing: 'up' });
    game.update(1, { dir: 'down', run: false });
    expect(game.seated).toBe(true);
    const save = game.serialize();
    const resumed = new Game(world, { save });
    expect(resumed.player).toEqual({ areaId, ...feetAtTile(start.x, start.y), facing: 'up' });
    game.action();
    game.update(1 / 72, { dir: null, run: false });
    expect(game.seated).toBe(true);
    game.update(1 / 72, { dir: 'left', run: false });
    expect(game.seated).toBe(false);
    expect(canStand(area, game.player.x, game.player.y)).toBe(true);
  });

  it('does not sit on a rejected interaction', () => {
    const game = new Game(buildWorld(), {
      start: { areaId: 'school-classroom-interior', x: 8, y: 10, facing: 'up' },
      sink: { onMapEvent: () => ({ lines: ['クラス案内を確認しよう。'] }) },
    });
    game.action();
    expect(game.seated).toBe(false);
    expect(game.player).toMatchObject(feetAtTile(8, 10));
  });

  it('provides a correctly oriented chair for every seated school NPC', () => {
    const world = buildWorld(undefined, { includeHighSchoolPreview: true });
    for (const area of world.areas.values()) {
      if (!/^(school|high-school)/.test(area.def.id)) continue;
      for (const actor of area.interactions.filter(i => i.sprite?.endsWith('-seated'))) {
        expect(area.objects.find(o => o.kind === 'chair-wood' && o.x === actor.x && o.y === actor.y), actor.id)
          .toMatchObject({ style: 'school-seat', facing: actor.facing, solid: false, layer: 'decal' });
        expect(area.solid[actor.y * area.width + actor.x]).toBe(1);
      }
    }
  });

  it.each(['junior-high', 'high-school'])('draws a shorter seated silhouette for %s', stage => {
    function pixels(seated: boolean) {
      const points: number[] = [];
      const c = { fillRect(_x: number, y: number) { points.push(y); } } as unknown as C2D;
      const look = stageLook(stage);
      if (seated) drawSeatedPlayer(c, DEFAULT_APPEARANCE, 'up', look);
      else drawPlayer(c, DEFAULT_APPEARANCE, 'up', 0, look);
      return points;
    }
    expect(Math.min(...pixels(true))).toBeGreaterThan(Math.min(...pixels(false)));
    expect(Math.max(...pixels(true))).toBe(Math.max(...pixels(false)));
  });
});
