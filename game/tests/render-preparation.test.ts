import { afterEach, describe, expect, it, vi } from 'vitest';
import { SchoolRenderPreparation } from '../src/app/school-render-preparation';
import { projectedCharacterSprite } from '../src/render/people/isometric';
import type { Renderer } from '../src/render/renderer';
import { Game } from '../src/session/game';
import { buildWorld } from '../src/world';

vi.mock('../src/render/people/isometric', () => ({ projectedCharacterSprite: vi.fn() }));

afterEach(() => { vi.restoreAllMocks(); vi.clearAllMocks(); });

describe('school render preparation', () => {
  it('finishes the upcoming rooms and poses over multiple frames while leaving the pupil and world unchanged', () => {
    const game = new Game(buildWorld(), { start: { areaId: 'school-classroom-interior', x: 12, y: 9, facing: 'left' } });
    const original = game.serialize(), area = game.area, interactions = area.interactions;
    const prepare = vi.fn().mockReturnValueOnce(false).mockReturnValue(true);
    const renderer = { prepare, lifeStage: 'junior-high' } as unknown as Renderer;
    const work = new SchoolRenderPreparation(game, renderer);
    let time = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => time += .1);
    work.tick('story.jh.entrance');
    expect(work.ready).toBe(false);
    expect(projectedCharacterSprite).not.toHaveBeenCalled();
    let frames = 1;
    while (!work.ready && frames++ < 500) work.tick('story.jh.entrance');
    expect(work.ready).toBe(true); expect(frames).toBeGreaterThan(2);
    expect(new Set(prepare.mock.calls.map(([room]) => room.def.id))).toEqual(new Set(['school-gym-interior', 'school-corridor-1f']));
    expect(projectedCharacterSprite).toHaveBeenCalled();
    expect(game.serialize()).toEqual(original); expect(game.area).toBe(area); expect(area.interactions).toBe(interactions);
    const calls = prepare.mock.calls.length;
    work.tick('story.jh.entrance');
    expect(prepare).toHaveBeenCalledTimes(calls);
    work.tick(undefined); expect(work.ready).toBe(false);
  });

  it('does not prepare a school from outside, and restarts when the school or uniform stage changes', () => {
    const game = new Game(buildWorld(), { start: { areaId: 'town-main', x: 90, y: 40, facing: 'up' } });
    const prepare = vi.fn().mockReturnValue(false);
    const renderer = { prepare, lifeStage: 'junior-high' };
    const work = new SchoolRenderPreparation(game, renderer as unknown as Renderer);
    work.tick('story.jh.entrance'); expect(prepare).not.toHaveBeenCalled();
    game.warp({ areaId: 'school-classroom-interior', x: 12, y: 9, facing: 'left' });
    work.tick('story.jh.entrance'); expect(prepare.mock.lastCall?.[0].def.id).toBe('school-gym-interior');
    game.warp({ areaId: 'high-school-interior', x: 12, y: 9, facing: 'left' });
    renderer.lifeStage = 'high-school';
    work.tick('story.hs.entrance'); expect(prepare.mock.lastCall?.[0].def.id).toBe('high-school-gym-interior');
    expect(work.ready).toBe(false);
  });
});
