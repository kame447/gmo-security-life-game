import { expect, it } from 'vitest';
import { feetAtTile } from '../src/core/coords';
import { Game } from '../src/session/game';
import { STORY_PLACES } from '../src/story/config';
import { jhAdmissionsRegistration } from '../src/story/experience/jh-registration';
import { installExperiencePlacements } from '../src/story/experience/registry';
import { buildWorld } from '../src/world';

it('puts the study prints on the teacher desk so facing the desk reaches them', () => {
  const module = jhAdmissionsRegistration({ juniorHigh: STORY_PLACES.juniorHigh, highSchool: STORY_PLACES.highSchool });
  const placement = module.placements!.find(item => item.interaction.id === 'jh-admissions-practice')!;
  const world = buildWorld();
  const room = world.areas.get(placement.areaId)!;
  const desk = room.def.objects.find(object => object.kind === 'tdesk')!;
  const prints = placement.interaction;
  expect({ x: prints.x, y: prints.y, w: prints.w ?? 1 }).toEqual({ x: desk.x, y: desk.y, w: desk.w });
  const restore = installExperiencePlacements(world, module.placements!);
  const game = new Game(world);
  for (let x = desk.x; x < desk.x + desk.w; x++) {
    game.player = { areaId: placement.areaId, ...feetAtTile(x, desk.y + 1), facing: 'up' };
    expect(game.facingInteraction()?.id, `x=${x}`).toBe('jh-admissions-practice');
  }
  restore();
});
