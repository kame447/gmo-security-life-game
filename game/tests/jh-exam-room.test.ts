import { expect, it } from 'vitest';
import { feetAtTile } from '../src/core/coords';
import { LifeEventDirector } from '../src/events/director';
import { LifeState } from '../src/events/life-state';
import { Game } from '../src/session/game';
import { STORY_PLACES } from '../src/story/config';
import { StoryDirector } from '../src/story/director';
import { storyExperienceEvents } from '../src/story/events';
import { STORY_EXPERIENCES } from '../src/story/experience/integration';
import { JH_ADMISSIONS } from '../src/story/experience/jh-admissions';
import { jhAdmissionsRegistration } from '../src/story/experience/jh-registration';
import { activeExperiencePlacements, installExperiencePlacements } from '../src/story/experience/registry';
import { EXPERIENCE_STEP_LAYOUT, newStoryState } from '../src/story/state';
import { buildWorld, findPath } from '../src/world';
import { SCHOOL_CLASSROOM, SCHOOL_HALL } from '../src/world/school-layout';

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
  const { x, y, facing } = SCHOOL_CLASSROOM.examSeat;
  expect(face(x, y, facing)?.eventKey).toBe('school.high.exam-seat');
  expect(face(x + 1, y, facing)?.eventKey).toBe('school.high.exam-seat');
});

it('starts the real exam while seated sideways on its chair and saves a safe standing position', () => {
  const state = new LifeState(), world = buildWorld();
  const steps = STORY_EXPERIENCES.layout.stages[0].steps.map(step => step.eventId);
  const events = new LifeEventDirector(storyExperienceEvents(state), state);
  const story = StoryDirector.resume({
    ...newStoryState(EXPERIENCE_STEP_LAYOUT, STORY_EXPERIENCES.layout), phase: 'stage',
    stepsDone: steps.slice(0, steps.indexOf(JH_ADMISSIONS.exam)),
  }, events);
  expect(story.currentStep?.eventId).toBe(JH_ADMISSIONS.exam);
  installExperiencePlacements(world, activeExperiencePlacements(module.placements!, story.experiencePosition, state));
  const seat = SCHOOL_CLASSROOM.examSeat;
  const start = { areaId: room, x: seat.x + 1, y: seat.y, facing: seat.facing };
  const game = new Game(world, { start, sink: { onMapEvent: event => story.onMapEvent(event) } });
  story.attach({
    experienceAssets: game.assets, say: () => true, warp: () => true, areaId: () => game.player.areaId,
    setPhoneOwned: () => {}, changeMoney: amount => game.assets.changeMoney(amount).ok, money: () => game.assets.moneyYen,
    addItem: id => game.assets.addItem(id, 1).ok, itemCount: id => game.assets.quantity(id), notice: () => {}, deliverMail: () => {},
  });
  game.action();
  expect(events.pending?.event.id).toBe(JH_ADMISSIONS.exam);
  expect(game.seated).toBe(true);
  expect(game.player).toEqual({ areaId: room, ...feetAtTile(seat.x, seat.y), facing: seat.facing });
  const resumed = new Game(world, { save: game.serialize() });
  expect(resumed.player).toEqual({ areaId: room, ...feetAtTile(start.x, start.y), facing: start.facing });
});

it('keeps the receptionist at the entrance after the last enrollment step until the stage ends', () => {
  const hall = 'high-school-corridor-1f';
  const has = (stage: string, stepId: string | undefined, ticket: boolean) => {
    const state = new LifeState();
    if (ticket) state.record(JH_ADMISSIONS.ticket, null);
    const w = buildWorld();
    installExperiencePlacements(w, activeExperiencePlacements(module.placements!, { stageId: stage, stepId }, state));
    return w.areas.get(hall)!.interactions.some(item => item.id.startsWith('jh-admissions-receptionist'));
  };
  expect(has('junior-high', JH_ADMISSIONS.ticket, false)).toBe(false);
  // 受験票の記録がなくても、受付の step の間は立つ（進行不能にしない）。
  expect(has('junior-high', JH_ADMISSIONS.reception, false)).toBe(true);
  expect(has('junior-high', JH_ADMISSIONS.exam, false)).toBe(true);
  expect(has('junior-high', JH_ADMISSIONS.reception, true)).toBe(true);
  // No required step is left once enrollment is finished (the graduation wait), yet the receptionist stays.
  expect(has('junior-high', undefined, true)).toBe(true);
  expect(has('high-school', undefined, true)).toBe(false);
});

it('puts the receptionist just inside the high school building entrance from the admission ticket until the stage ends', () => {
  const hall = 'high-school-corridor-1f';
  const world = buildWorld();
  const arrival = [...world.areas.values()].flatMap(area => area.def.portals).find(portal => portal.id === 'high-school-enter')!.to;
  expect(arrival.areaId).toBe(hall);
  const near = (stepId: string, ticket = true, stageId = 'junior-high') => {
    const w = buildWorld();
    // 受付係は受験票を受け取ったあとに立つ。
    const state = new LifeState();
    if (ticket) state.record(JH_ADMISSIONS.ticket, null);
    installExperiencePlacements(w, activeExperiencePlacements(module.placements!, { stageId, stepId }, state));
    const game = new Game(w);
    const { x, y } = SCHOOL_HALL.reception;
    expect(findPath(w.areas.get(hall)!, arrival, { x: x - 1, y }), stepId).not.toBeNull();
    game.player = { areaId: hall, ...feetAtTile(x - 1, y), facing: 'right' };
    return game.facingInteraction();
  };
  for (const stepId of [JH_ADMISSIONS.reception, JH_ADMISSIONS.exam, JH_ADMISSIONS.nextOpportunity]) {
    const receptionist = near(stepId);
    expect(receptionist?.id, stepId).toBe('jh-admissions-receptionist');
    expect(receptionist?.eventKey).toBe('school.high.teacher');
    expect(Math.abs(receptionist!.x - arrival.x) + Math.abs(receptionist!.y - arrival.y), stepId).toBeLessThanOrEqual(3);
  }
  // 受験票の前と、高校のステージでは立たない。
  expect(near('story.jh.club', false)?.id ?? '').not.toContain('jh-admissions-receptionist');
  expect(near(JH_ADMISSIONS.reception, true, 'high-school')?.id ?? '').not.toContain('jh-admissions-receptionist');
  // 受付の段階の行き先は入口。
  expect(module.steps.find(step => step.eventId === JH_ADMISSIONS.reception)?.trigger).toMatchObject({ kind: 'place', place: { areaIds: [hall] } });
});
