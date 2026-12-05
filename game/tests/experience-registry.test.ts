import { describe, expect, it } from 'vitest';
import { LifeEventDirector } from '../src/events/director';
import { PlayerAssets } from '../src/state/assets';
import { STORY_PLACES } from '../src/story/config';
import { STORY_EVALUATION_EVENTS, STORY_EVENTS } from '../src/story/events';
import { highSchoolEvaluationEvents, HS_REGISTRATION } from '../src/story/experience/hs-registration';
import { jhAdmissionsRegistration } from '../src/story/experience/jh-registration';
import { LATER_REGISTRATION } from '../src/story/experience/later-registration';
import {
  activeExperiencePlacements, assertSavedStoryChoices, beginExperienceScene, experienceEventDefinitions, findExperienceScene,
  installExperiencePlacements, type ExperiencePlacement, type RegisteredExperienceScene,
} from '../src/story/experience/registry';
import { UNIV_EXPERIENCE } from '../src/story/experience/univ-registration';
import { WORK_REGISTRATION } from '../src/story/experience/work-registration';
import { evaluateLife, type StoryEventDef } from '../src/story/score';
import { buildWorld } from '../src/world';

const position = { stageId: 'junior-high', stepId: 'story.test.required' };
const at = { stageId: position.stageId, stepIds: [position.stepId] };
const actor = { type: 'interact', areaId: 'school-classroom-interior', interactionId: 'teacher', eventKey: 'school.teacher' } as const;
const event = (id: string, extra?: Partial<StoryEventDef>): StoryEventDef => ({
  id, title: id, category: 'daily', trigger: { eventKey: id }, intro: ['こんにちは。'], ...extra,
});

describe('experience registry', () => {
  it('replaces definitions by stable ID and rejects competing replacements', () => {
    const original = event(position.stepId);
    const replacement = { ...original, title: '受付' };
    const another = event('story.test.another');
    expect(experienceEventDefinitions([original, another], [{ events: [replacement] }])).toEqual([replacement, another]);
    expect(() => experienceEventDefinitions([original], [{ events: [replacement] }, { events: [replacement] }]))
      .toThrow('registered twice');
  });

  it('keeps a legacy entrance exam choice in both the score and the look-back', () => {
    const original = STORY_EVENTS.find(event => event.id === 'story.jh.exam')!;
    const replacement = { ...original, choices: [
      ...original.choices!,
      { id: 'diagram', label: '図にして考える', result: ['図にした。'] },
    ] };
    const defs = experienceEventDefinitions([original], [{ events: [replacement] }]);
    expect(() => assertSavedStoryChoices([original], defs)).not.toThrow();
    for (const choiceId of ['skip', 'stuck']) {
      const saved = { 'story.jh.exam': choiceId };
      expect(evaluateLife(saved, 1_000, defs)).toEqual(evaluateLife(saved, 1_000, [original]));
    }
    const changed = { ...replacement, choices: replacement.choices.map(choice =>
      choice.id === 'skip' ? { ...choice, score: {} } : choice) };
    expect(() => assertSavedStoryChoices([original], [changed])).toThrow('story.jh.exam/skip');
    const rewritten = { ...replacement, choices: replacement.choices.map(choice =>
      choice.id === 'stuck' ? { ...choice, memory: '図にして考えた。' } : choice) };
    expect(() => assertSavedStoryChoices([original], [rewritten])).toThrow('story.jh.exam/stuck');
  });

  it('keeps a retired book choice for evaluation while buying through the shop', () => {
    const runtime = experienceEventDefinitions(STORY_EVALUATION_EVENTS, [HS_REGISTRATION]);
    const study = runtime.find(item => item.id === 'story.hs.study');
    expect(study?.choices?.some(choice => choice.id === 'book')).toBe(false);
    const evaluation = highSchoolEvaluationEvents(runtime);
    expect(() => assertSavedStoryChoices(STORY_EVALUATION_EVENTS, evaluation)).not.toThrow();
    const saved = { 'story.hs.study': 'book' };
    expect(evaluateLife(saved, 3_000, evaluation)).toEqual(evaluateLife(saved, 3_000, STORY_EVALUATION_EVENTS));
  });

  it('preserves legacy choice scores and memories in the combined evaluation catalog', () => {
    const runtime = experienceEventDefinitions(STORY_EVALUATION_EVENTS, [
      jhAdmissionsRegistration(STORY_PLACES), HS_REGISTRATION, UNIV_EXPERIENCE, WORK_REGISTRATION, LATER_REGISTRATION,
    ]);
    expect(() => assertSavedStoryChoices(STORY_EVALUATION_EVENTS, highSchoolEvaluationEvents(runtime))).not.toThrow();
  });

  it('checks the next step and LifeState for required and preparation actions', () => {
    const required: RegisteredExperienceScene = { at, mode: 'required', scene: { event: event(position.stepId, {
      when: [{ kind: 'flag', flag: 'ready' }],
    }), trigger: { type: 'interact', eventKey: actor.eventKey, areaIds: [actor.areaId] } } };
    const preparation: RegisteredExperienceScene = { at, mode: 'preparation', scene: {
      event: event('story.test.preparation'), trigger: required.scene.trigger,
    } };
    const mail: RegisteredExperienceScene = { at, mode: 'required', scene: {
      event: required.scene.event, trigger: { type: 'mail', target: 'test-notice' },
    } };
    const life = new LifeEventDirector([required.scene.event, preparation.scene.event]);
    expect(findExperienceScene([preparation, required], position, life.state, actor)).toBe(preparation);
    life.state.apply([{ kind: 'flag', flag: 'ready' }]);
    expect(findExperienceScene([preparation, required], position, life.state, actor)).toBe(required);
    expect(findExperienceScene([required], { ...position, stepId: 'later' }, life.state, actor)).toBeUndefined();
    expect(findExperienceScene([required], position, life.state, { ...actor, areaId: 'town-main' })).toBeUndefined();
    expect(findExperienceScene([mail], position, life.state, { type: 'mail', target: 'test-notice' })).toBe(mail);
  });

  it('keeps the step open when the item is missing and commits a successful handoff once', () => {
    const ticket = event(position.stepId);
    const entry: RegisteredExperienceScene = { at, mode: 'required', scene: { event: ticket,
      trigger: { type: 'interact', eventKey: actor.eventKey },
      handoff: { kind: 'give', itemId: 'notebook', unavailable: ['かばんを確かめよう。'] },
    } };
    const life = new LifeEventDirector([ticket]);
    const assets = new PlayerAssets();
    expect(beginExperienceScene(entry, position, life, assets, actor)).toMatchObject({ kind: 'handoff-blocked' });
    expect(life.state.experienced(ticket.id)).toBe(false);
    expect(assets.addItem('notebook', 2).ok).toBe(true);
    expect(beginExperienceScene(entry, position, life, assets, actor)).toMatchObject({ kind: 'started', awaitsChoice: false });
    expect(beginExperienceScene(entry, position, life, assets, actor)).toEqual({ kind: 'unavailable' });
    expect(assets.quantity('notebook')).toBe(1);
    expect(life.state.history).toEqual([{ eventId: ticket.id, choiceId: null }]);
  });

  it('places an interaction only in its active step and restores the original area', () => {
    const world = buildWorld();
    const original = world.areas.get(actor.areaId)!;
    const interaction = { id: 'temporary-staff', kind: 'npc', name: '係', x: 8, y: 9,
      solid: false, eventKey: 'test.reception', lines: [] } as const;
    const placement: ExperiencePlacement = { at, areaId: actor.areaId, interaction: { ...interaction, lines: [] } };
    const life = new LifeEventDirector([]);
    expect(activeExperiencePlacements([placement], { stageId: 'later' }, life.state)).toEqual([]);
    const restore = installExperiencePlacements(world, activeExperiencePlacements([placement], position, life.state));
    const placed = world.areas.get(actor.areaId)!;
    expect(placed.interactions).toContain(placement.interaction);
    expect(placed.interactionAt.get(interaction.y * placed.width + interaction.x)).toBe(placement.interaction);
    restore();
    expect(world.areas.get(actor.areaId)).toBe(original);
  });
});
