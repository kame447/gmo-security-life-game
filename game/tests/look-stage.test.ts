import { expect, it } from 'vitest';
import { stageLook } from '../src/render/player-sprite';
import { lookStageFor } from '../src/story/look-stage';
import { buildWorld } from '../src/world';

const outfit = (stage: string | undefined) => stageLook(stage).outfit;

it('dresses the player in casual clothes during the prologue, even at school', () => {
  for (const phase of ['meet-mother', 'errands', 'return-home'] as const) {
    for (const areaId of ['home-family-2f', 'town-main', 'school-classroom-interior']) {
      expect(outfit(lookStageFor({ phase, lookStageId: 'junior-high' }, areaId)), `${phase} ${areaId}`).toBeUndefined();
    }
  }
  expect(lookStageFor(undefined, 'school-classroom-interior')).toBeUndefined();
});

it('wears the school uniform only inside school buildings', () => {
  const areas = [...buildWorld().areas.keys()];
  const school = areas.filter(id => /^(school|high-school)-/.test(id));
  expect(school).toEqual(expect.arrayContaining(['school-corridor-1f', 'school-classroom-interior', 'school-gym-interior',
    'high-school-corridor-1f', 'high-school-interior', 'high-school-staff-room-interior']));
  const jh = (areaId: string) => outfit(lookStageFor({ phase: 'stage', lookStageId: 'junior-high' }, areaId));
  const hs = (areaId: string) => stageLook(lookStageFor({ phase: 'stage', lookStageId: 'high-school' }, areaId));
  for (const areaId of school) {
    expect(jh(areaId), areaId).toBe('jh-uniform');
    expect(hs(areaId).outfit, areaId).toBe('blazer');
  }
  for (const areaId of ['home-family-2f', 'home-family-interior', 'town-main', 'town-neighbor', 'university-interior']) {
    expect(jh(areaId), areaId).toBeUndefined();
    expect(hs(areaId), areaId).toMatchObject({ outfit: 'casual', tall: 1, face: 1 });
  }
});

it('keeps the other stages unchanged everywhere', () => {
  for (const stage of ['university', 'work', 'later', 'later-working']) {
    for (const areaId of ['town-main', 'school-corridor-1f']) {
      expect(lookStageFor({ phase: 'stage', lookStageId: stage }, areaId)).toBe(stage);
    }
  }
});
