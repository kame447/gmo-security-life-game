import { describe, expect, it } from 'vitest';
import { TILE } from '../src/core/coords';
import type { AreaDef } from '../src/core/types';
import { CompanionFollower, CompanionTrainAside, companionHomeWarpAside, arrivalCompanion } from '../src/app/companion-follower';
import { toRuntime } from '../src/world/runtime';
import { T } from '../src/world/tiles';

const area = (id: string) => toRuntime({ id, name: id, kind: 'outdoor', width: 20, height: 20,
  ground: new Uint8Array(400).fill(T.SIDEWALK), objects: [], portals: [], interactions: [] } as AreaDef);
const step = 'story.hs.arrival.technical.classroom';

describe('arrival companion', () => {
  it('follows only between the greeting and the classroom', () => {
    expect(arrivalCompanion(step)?.name).toBe('アオイ');
    expect(arrivalCompanion('story.hs.arrival.technical.meet')).toBeUndefined();
    expect(arrivalCompanion(undefined)).toBeUndefined();
  });

  it('walks about one and a half tiles behind the player along the player’s own path', () => {
    const town = area('town-neighbor'), follower = new CompanionFollower();
    const view = () => follower.decorate({ area: town } as never).scriptedActors?.[0];
    // 右へ 4 マス歩いてから下へ 2 マス曲がる。
    let x = 2 * TILE, y = 2 * TILE;
    follower.update(0.016, town, { x, y }, step);
    for (let i = 0; i < 64; i++) { x += 1; follower.update(0.016, town, { x, y }, step); }
    expect(view()).toMatchObject({ y, facing: 'right', moving: true, sprite: 'hs-student-girl' });
    expect(x - view()!.x).toBeCloseTo(TILE * 1.5, 0);
    for (let i = 0; i < 32; i++) { y += 1; follower.update(0.016, town, { x, y }, step); }
    // 曲がり角を回り込む（斜めに近道しない）：まだ角の手前の縦の線の上にいる。
    const at = view()!;
    expect(at.x).toBeCloseTo(x, 0);
    expect(y - at.y).toBeCloseTo(TILE * 1.5, 0);
    expect(at.facing).toBe('down');
  });

  it('follows subpixel movement continuously, with animation based on distance', () => {
    const town = area('town-neighbor'), follower = new CompanionFollower();
    const view = () => follower.decorate({ area: town } as never).scriptedActors![0];
    let x = 32;
    follower.update(1 / 120, town, { x, y: 64 }, step);
    // Slow touch-stick input: far more than 96 updates per following distance.
    for (let i = 0; i < 400; i++) {
      x += .1;
      follower.update(1 / 120, town, { x, y: 64 }, step);
      if (i > 240) {
        expect(x - view().x).toBeCloseTo(TILE * 1.5, 6);
        expect(view().moving).toBe(true);
      }
    }
    expect(view().walkTime).toBeCloseTo(16 / 72, 6);
    const before = view().walkTime;
    follower.update(1 / 120, town, { x, y: 64 }, step);
    expect(view()).toMatchObject({ moving: false, walkTime: before });
  });

  it('keeps the lag on a slow corner and does not cut across it', () => {
    const town = area('town-neighbor'), follower = new CompanionFollower();
    const view = () => follower.decorate({ area: town } as never).scriptedActors![0];
    let x = 32, y = 32;
    follower.update(.01, town, { x, y }, step);
    for (let i = 0; i < 400; i++) { x += .1; follower.update(.01, town, { x, y }, step); }
    for (let i = 0; i < 120; i++) { y += .1; follower.update(.01, town, { x, y }, step); }
    expect(view().x).toBeCloseTo(x - 12, 6);
    expect(view().y).toBeCloseTo(32, 6);
    for (let i = 0; i < 200; i++) { y += .1; follower.update(.01, town, { x, y }, step); }
    expect(view().x).toBeCloseTo(x, 6);
    expect(view().y).toBeCloseTo(y - 24, 6);
  });

  it('warps the companion to adjacent walkable ground and continues following', () => {
    const station = area('station-interior'), follower = new CompanionFollower();
    const player = { x: 80, y: 80 };
    follower.warpBeside(station, player, step);
    const point = follower.location!;
    expect(Math.hypot(point.x - player.x, point.y - player.y)).toBe(TILE);
    expect(point.areaId).toBe(station.def.id);
    follower.update(.01, station, player, step);
    expect(follower.location).toEqual(point);
    for (let i = 0; i < 48; i++) { player.x += 1; follower.update(.01, station, player, step); }
    expect(player.x - follower.location!.x).toBeCloseTo(24, 6);
  });

  it('starts again at the entrance of a new area, and disappears in the classroom and after arrival', () => {
    const follower = new CompanionFollower(), town = area('town-neighbor'), hall = area('high-school-corridor-1f');
    for (let i = 0; i < 40; i++) follower.update(0.016, town, { x: 32 + i, y: 32 }, step);
    follower.update(0.016, hall, { x: 100, y: 200 }, step);
    expect(follower.decorate({ area: hall } as never).scriptedActors?.[0]).toMatchObject({ x: 100, y: 200 });
    expect(follower.decorate({ area: town } as never).scriptedActors).toBeUndefined();
    const classroom = area('high-school-interior');
    follower.update(0.016, classroom, { x: 50, y: 50 }, step);
    expect(follower.decorate({ area: classroom } as never).scriptedActors).toBeUndefined();
    follower.update(0.016, hall, { x: 100, y: 200 }, 'story.hs.lesson');
    expect(follower.decorate({ area: hall } as never).scriptedActors).toBeUndefined();
  });

  it('keeps other scripted actors such as wandering pupils', () => {
    const hall = area('high-school-corridor-1f'), follower = new CompanionFollower();
    follower.update(0.016, hall, { x: 40, y: 40 }, step);
    const other = { id: 'pupil', sprite: 'hs-student', facing: 'down' as const, x: 0, y: 0, moving: false, walkTime: 0 };
    const view = follower.decorate({ area: hall, scriptedActors: [other], hiddenActorIds: new Set(['pupil']) } as never);
    expect(view.scriptedActors?.map(actor => actor.id)).toEqual(['pupil', 'story.hs.arrival.technical.companion']);
    expect(view.hiddenActorIds?.has('pupil')).toBe(true);
  });
});

describe('the intentionally missed first-day train', () => {
  const arrival = { ok: true, originId: 'station-neighbor', destinationId: 'station' } as const;

  it.each([['academic', 'アオイ'], ['technical', 'アオイ'], ['applied', 'アオイ']])(
    '%s: shouts while the player boards, then catches up once', (course, name) => {
      const aside = new CompanionTrainAside();
      expect(aside.boarded('story.hs.arrival.' + course + '.classroom')).toBe(name + '「待ってー！」');
      expect(aside.pending).toBe(true);
      expect(aside.finish(arrival)).toEqual({ speaker: name, lines: ['電車に乗れなかったから、ワープしてきたよ！'] });
      expect(aside.pending).toBe(false);
      expect(aside.finish(arrival)).toBeUndefined();
    },
  );

  it('does not affect other rides, the later-life companion, or cancelled and failed arrivals', () => {
    const aside = new CompanionTrainAside();
    for (const stepId of [undefined, 'story.hs.arrival.academic.meet', 'story.hs.lesson', 'story.later.parents']) {
      expect(aside.boarded(stepId)).toBeUndefined();
      expect(aside.finish(arrival)).toBeUndefined();
    }
    aside.boarded('story.hs.arrival.academic.classroom');
    expect(aside.finish({ ok: false, reason: 'destination-unavailable' })).toBeUndefined();
    expect(aside.finish(arrival)).toBeUndefined();
    aside.boarded('story.hs.arrival.academic.classroom');
    expect(aside.finish()).toBeUndefined();
    expect(aside.pending).toBe(false);
  });
});

describe('the home shortcut companion warp', () => {
  const before = { areaId: 'town-neighbor', x: 32, y: 48 };
  const home = { areaId: 'home-family-2f', x: 56, y: 46 };

  it.each([['academic', 'アオイ'], ['technical', 'アオイ'], ['applied', 'アオイ']])(
    '%s: shows the home arrival line', (course, name) => {
      expect(companionHomeWarpAside('story.hs.arrival.' + course + '.classroom', before, home))
        .toEqual({ speaker: name, lines: ['あれっ、もう家！？ 私もワープしてきたよ！'] });
    },
  );

  it('does not trigger when already at the home point or outside the first-day companion phase', () => {
    expect(companionHomeWarpAside(step, home, { ...home })).toBeUndefined();
    for (const id of [undefined, 'story.hs.arrival.academic.meet', 'story.hs.lesson', 'story.later.parents']) {
      expect(companionHomeWarpAside(id, before, home)).toBeUndefined();
    }
    expect(companionHomeWarpAside(step, { ...home, x: home.x + 16 }, home)?.speaker).toBe('アオイ');
  });
});
