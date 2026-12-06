import { describe, expect, it } from 'vitest';
import { DEFAULT_APPEARANCE } from '../src/core/appearance';
import { DIR, feetAtTile, type Facing } from '../src/core/coords';
import { Game } from '../src/session/game';
import { parseSave } from '../src/state/save';
import { canStand } from '../src/map/explorer';
import { buildWorld, type World } from '../src/world';
import { toRuntime } from '../src/world/runtime';
import { drawPlayer, drawSeatedPlayer, PLAYER_H, PLAYER_W, stageLook } from '../src/render/player-sprite';
import { drawNpc, NPC_H, NPC_W } from '../src/render/npc-sprite';
import type { C2D } from '../src/render/draw';

function seatingScenario(areaId: string, eventKey: string, accepted = true, world: World = buildWorld()) {
  const area = world.areas.get(areaId)!;
  const seat = area.interactions.find(item => item.eventKey === eventKey)!;
  const chair = area.objects.find(o => o.kind === 'chair-wood' && o.x >= seat.x && o.x < seat.x + (seat.w ?? 1)
    && o.y >= seat.y && o.y < seat.y + (seat.h ?? 1))!;
  expect(chair, `${areaId}/${eventKey}`).toBeDefined();
  const start = (Object.keys(DIR) as Facing[]).map(facing => ({ areaId, x: chair.x - DIR[facing].dx, y: chair.y - DIR[facing].dy, facing }))
    .find(point => {
      const feet = feetAtTile(point.x, point.y);
      return canStand(area, feet.x, feet.y) && new Game(world, { start: point }).facingInteraction()?.eventKey === eventKey;
    })!;
  expect(start, `${areaId}/${eventKey} approach`).toBeDefined();
  const game = new Game(world, { start, sink: { onMapEvent(e) {
    if (e.type === 'interact' && e.eventKey === eventKey) return accepted
      ? { speaker: '自分', lines: ['着席した。'], seat: true } : { lines: ['クラス案内を確認しよう。'] };
  } } });
  return { area, seat, chair, start, game, world };
}

function raster(width: number, height: number, draw: (context: C2D) => void) {
  const pixels = Array<string>(width * height).fill('');
  let tx = 0, ty = 0, sx = 1, sy = 1;
  const context = {
    fillStyle: '',
    translate(x: number, y: number) { tx += sx * x; ty += sy * y; },
    scale(x: number, y: number) { sx *= x; sy *= y; },
    fillRect(x: number, y: number, w: number, h: number) {
      const left = Math.min(tx + sx * x, tx + sx * (x + w));
      const top = Math.min(ty + sy * y, ty + sy * (y + h));
      for (let py = Math.max(0, top); py < Math.min(height, top + Math.abs(h * sy)); py++) {
        for (let px = Math.max(0, left); px < Math.min(width, left + Math.abs(w * sx)); px++) pixels[py * width + px] = this.fillStyle;
      }
    },
  };
  draw(context as unknown as C2D);
  return Array.from({ length: height }, (_, y) => pixels.slice(y * width, (y + 1) * width));
}

describe('school seating', () => {
  it.each([
    ['school-classroom-interior', 'school.classroom.seat'],
    ['school-gym-interior', 'school.gym.seat'],
    ['high-school-interior', 'school.high.classroom.seat'],
    ['high-school-gym-interior', 'school.high.gym.seat'],
  ])('sits on the real chair in %s, saves safely and stands on movement', (areaId, eventKey) => {
    const { world, area, chair, start, game } = seatingScenario(areaId, eventKey);
    expect(canStand(area, game.player.x, game.player.y)).toBe(true);
    game.action();
    expect(game.dialog?.lines).toEqual(['着席した。']);
    expect(game.seated).toBe(true);
    expect(game.player).toEqual({ areaId, ...feetAtTile(chair.x, chair.y), facing: chair.facing });
    game.update(1, { dir: 'down', run: false });
    expect(game.seated).toBe(true);
    const save = game.serialize();
    const resumed = new Game(world, { save });
    expect(resumed.player).toEqual({ areaId, ...feetAtTile(start.x, start.y), facing: start.facing });
    game.action();
    game.update(1 / 72, { dir: null, run: false });
    expect(game.seated).toBe(true);
    game.update(1 / 72, { dir: 'left', run: false });
    expect(game.seated).toBe(false);
    expect(canStand(area, game.player.x, game.player.y)).toBe(true);
  });

  it('does not sit on a rejected interaction', () => {
    const { game, start } = seatingScenario('school-classroom-interior', 'school.classroom.seat', false);
    game.action();
    expect(game.seated).toBe(false);
    expect(game.player).toMatchObject(feetAtTile(start.x, start.y));
  });

  it('sits on the chair within a desk-and-chair interaction, not on the desk', () => {
    const areaId = 'school-classroom-interior', eventKey = 'school.classroom.seat';
    const { world, area, chair, seat } = seatingScenario(areaId, eventKey);
    Object.assign(seat, { x: chair.x - 1, y: chair.y, w: 2, h: 1 });
    world.areas.set(areaId, toRuntime(area.def));
    const { game } = seatingScenario(areaId, eventKey, true, world);
    game.action();
    expect(game.seated).toBe(true);
    expect(game.player).toMatchObject({ ...feetAtTile(chair.x, chair.y), facing: chair.facing });
  });

  it('does not place the player on an occupied chair', () => {
    const { game, area, chair } = seatingScenario('school-classroom-interior', 'school.classroom.seat');
    area.interactions.push({ id: 'occupied-seat', name: '生徒', kind: 'npc', x: chair.x, y: chair.y, eventKey: 'occupied', lines: [], solid: true });
    game.action();
    expect(game.seated).toBe(false);
  });

  it.each(['school-classroom-interior', 'high-school-interior'])('recovers an obstructed old save within %s', areaId => {
    const world = buildWorld(), area = world.areas.get(areaId)!;
    const save = { ...new Game(world).serialize(), areaId, ...feetAtTile(10, 3), facing: 'left' as const,
      assets: { moneyYen: 2480, items: [] }, story: { phase: 'stage' }, life: { checkpoint: 'kept' } };
    expect(canStand(area, save.x, save.y)).toBe(false);
    const restored = parseSave(save, world)!;
    expect(restored).toMatchObject({ areaId, facing: 'left', assets: save.assets, story: save.story, life: save.life });
    expect(canStand(area, restored.x, restored.y)).toBe(true);
    expect(Math.hypot(restored.x - save.x, restored.y - save.y)).toBeLessThanOrEqual(16);
    expect(area.portalAt.has(Math.floor((restored.y - 4) / 16) * area.width + Math.floor(restored.x / 16))).toBe(false);
    expect(new Game(world, { save }).player).toMatchObject({ areaId, x: restored.x, y: restored.y, facing: 'left' });
  });

  it.each(['school-classroom-interior', 'high-school-interior'])('keeps an unobstructed old save at its exact pixels in %s', areaId => {
    const world = buildWorld();
    const save = { ...new Game(world).serialize(), areaId, x: 136, y: 30, facing: 'right' as const };
    expect(new Game(world, { save }).player).toEqual({ areaId, x: save.x, y: save.y, facing: save.facing });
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

  it.each(['junior-high', 'high-school'])('draws a lower seated body and mirrored side views for %s', stage => {
    const look = stageLook(stage);
    const pixels = (facing: Facing, seated: boolean) => raster(PLAYER_W, PLAYER_H + look.tall, c => {
      if (seated) drawSeatedPlayer(c, DEFAULT_APPEARANCE, facing, look);
      else drawPlayer(c, DEFAULT_APPEARANCE, facing, 0, look);
    });
    for (const facing of Object.keys(DIR) as Facing[]) {
      const seated = pixels(facing, true), standing = pixels(facing, false);
      expect(seated.findIndex(row => row.some(Boolean)), facing).toBeGreaterThan(standing.findIndex(row => row.some(Boolean)));
      expect(seated.at(-1)?.some(Boolean), facing).toBe(true);
    }
    expect(pixels('left', true)).toEqual(pixels('right', true).map(row => [...row].reverse()));
    expect(pixels('left', true)).not.toEqual(pixels('up', true));
  });

  it.each(['school-student-short-seated', 'school-student-bob-seated', 'school-student-tied-seated', 'hs-student-seated', 'hs-student-girl-seated'])(
    'keeps %s upright with mirrored seated side views', sprite => {
      const pixels = (facing: Facing) => raster(NPC_W, NPC_H, c => drawNpc(c, sprite, facing, 0));
      expect(pixels('left')).toEqual(pixels('right').map(row => [...row].reverse()));
      expect(pixels('left')).not.toEqual(pixels('up'));
      expect(pixels('left').at(-1)?.some(Boolean)).toBe(true);
    });

  it('keeps the same body width for both appearance types when seated', () => {
    const pixels = (silhouette: 'type-a' | 'type-b') => raster(PLAYER_W, PLAYER_H, c =>
      drawSeatedPlayer(c, { ...DEFAULT_APPEARANCE, silhouette }, 'up'));
    expect(pixels('type-b')).toEqual(pixels('type-a'));
  });
});
