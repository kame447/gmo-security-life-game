import { expect, it } from 'vitest';
import { feetAtTile } from '../src/core/coords';
import { LifeState } from '../src/events/life-state';
import { Game } from '../src/session/game';
import { STORY_PLACES } from '../src/story/config';
import { JH_ADMISSIONS } from '../src/story/experience/jh-admissions';
import { jhAdmissionsRegistration } from '../src/story/experience/jh-registration';
import { activeExperiencePlacements, installExperiencePlacements } from '../src/story/experience/registry';
import { buildWorld } from '../src/world';

const module = jhAdmissionsRegistration({ juniorHigh: STORY_PLACES.juniorHigh, highSchool: STORY_PLACES.highSchool });
const room = STORY_PLACES.highSchool.areaIds[0];

function at(stepId: string) {
  const world = buildWorld();
  const placements = activeExperiencePlacements(module.placements!, { stageId: 'junior-high', stepId }, new LifeState());
  installExperiencePlacements(world, placements);
  const game = new Game(world);
  return (x: number, y: number, facing: 'up' | 'down' | 'left' | 'right') => {
    game.player = { areaId: room, ...feetAtTile(x, y), facing };
    return game.facingInteraction();
  };
}

it('seats the candidate from the seat facing the desk and from the aisle facing the seat', () => {
  const face = at(JH_ADMISSIONS.exam);
  expect(face(6, 9, 'up')?.eventKey).toBe('school.high.exam-seat');
  expect(face(6, 10, 'up')?.eventKey).toBe('school.high.exam-seat');
});

it('puts the receptionist beside the classroom door during the admissions steps only', () => {
  const world = buildWorld();
  const door = world.areas.get(room)!.def.portals[0].from;
  for (const stepId of [JH_ADMISSIONS.reception, JH_ADMISSIONS.exam, JH_ADMISSIONS.nextOpportunity]) {
    const face = at(stepId);
    const receptionist = face(10, 12, 'right');
    expect(receptionist?.id, stepId).toBe('jh-admissions-receptionist');
    expect(receptionist?.eventKey).toBe('school.high.teacher');
    expect(Math.abs(receptionist!.x - door.x) + Math.abs(receptionist!.y - door.y), stepId).toBeLessThanOrEqual(3);
  }
  expect(at('story.jh.club')(10, 12, 'right')?.id).not.toBe('jh-admissions-receptionist');
});
