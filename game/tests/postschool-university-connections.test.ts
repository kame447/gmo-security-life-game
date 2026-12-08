import { describe, expect, it } from 'vitest';
import { LifeEventDirector } from '../src/events/director';
import { LifeState } from '../src/events/life-state';
import { PlayerAssets } from '../src/state/assets';
import type { StoryNotice } from '../src/story/config';
import { StoryDirector, type StoryHost } from '../src/story/director';
import { storyExperienceEvents } from '../src/story/events';
import { STORY_EXPERIENCES } from '../src/story/experience/integration';
import { activeExperiencePlacements, findExperienceScene, installExperiencePlacements } from '../src/story/experience/registry';
import { UNIV_CAREER, type PostSchoolRoute } from '../src/story/experience/univ-career';
import { UNIV_CAFE_AREA, UNIV_CAFE_COUNTER_KEY, UNIV_CAFE_CUSTOMER_KEY, UNIV_DAILY, UNIV_RESEARCH_FLOW_FLAG } from '../src/story/experience/univ-daily';
import { UNIV_SECURITY } from '../src/story/experience/univ-security';
import { storyMapGoals } from '../src/story/map-goals';
import { EXPERIENCE_STEP_LAYOUT, newStoryState, parseStorySave, type StorySave } from '../src/story/state';
import { buildWorld, isSolidTile } from '../src/world';

type SavedRoute = PostSchoolRoute | undefined;
const routes: SavedRoute[] = ['university', 'vocational', 'employment', undefined];
const footprint = UNIV_CAREER.footprint;
const thesis = UNIV_DAILY.thesis;
const confession = UNIV_DAILY.confession;
const places = {
  university: { areaId: 'university-interior', eventKey: 'school.university.teacher', choice: 'deep' },
  vocational: { areaId: 'vocational-workshop-interior', eventKey: 'vocational.workshop.tutor', choice: 'test-drawing' },
  employment: { areaId: 'office-interior', eventKey: 'office.mentor', choice: 'clarify-handoff' },
};
const signal = (areaId: string, eventKey: string) => ({ type: 'interact' as const, areaId, eventKey, interactionId: eventKey });

function checkpoint(route: SavedRoute, eventId: string) {
  const life = new LifeState();
  if (route) life.apply([{ kind: 'flag', flag: `hs.route.${route}` }]);
  life.record('story.hs.trip-photo', 'leave');
  const ids = STORY_EXPERIENCES.postSchool[route ?? 'university'].steps.map(step => step.eventId);
  const save: StorySave = {
    ...newStoryState(EXPERIENCE_STEP_LAYOUT, STORY_EXPERIENCES.layout), phase: 'stage', stageIndex: 2,
    stepsDone: ids.slice(0, ids.indexOf(eventId)), choices: { 'story.hs.trip-photo': 'leave' },
  };
  return { life, save };
}

function attach(save: StorySave, life: LifeState, areaId: string) {
  const assets = new PlayerAssets({ moneyYen: 200_000, items: [] });
  const mail: { id: string; message: StoryNotice }[] = [];
  const host: StoryHost = {
    experienceAssets: assets, areaId: () => areaId, say: () => true, warp: () => true,
    setPhoneOwned: () => {}, changeMoney: delta => assets.changeMoney(delta).ok,
    money: () => assets.moneyYen, addItem: id => assets.addItem(id, 1).ok, itemCount: id => assets.quantity(id),
    notice: () => {}, deliverMail: (id, message) => { mail.push({ id, message }); },
  };
  const director = new LifeEventDirector(storyExperienceEvents(life), life);
  const story = StoryDirector.resume(save, director);
  story.attach(host);
  return { story, director, assets, mail };
}

describe('post-school destinations and continuity', () => {
  it.each(['university', 'vocational'] as const)('hires through the master before serving a customer and pays the existing shift amount only once (%s)', route => {
    const { life, save } = checkpoint(route, UNIV_DAILY.cafeHiring);
    const run = attach(save, life, UNIV_CAFE_AREA);
    run.story.tick(0, true);
    expect(run.story.onMapEvent(signal(UNIV_CAFE_AREA, UNIV_CAFE_CUSTOMER_KEY))).toBeUndefined();
    expect(run.story.onMapEvent(signal(UNIV_CAFE_AREA, UNIV_CAFE_COUNTER_KEY))).toBeTruthy();
    expect(run.director.pending?.event.id).toBe(UNIV_DAILY.cafeHiring);
    run.story.onLifeOutcome(run.director.choose('schedule')!);
    expect(run.assets.moneyYen).toBe(200_000);
    expect(run.story.currentStep?.eventId).toBe(UNIV_DAILY.cafeOrder);

    const restoredSave = parseStorySave(JSON.parse(JSON.stringify(run.story.save())), STORY_EXPERIENCES.layout)!;
    const restoredLife = LifeState.from(life.toJSON());
    const resumed = attach(restoredSave, restoredLife, UNIV_CAFE_AREA);
    expect(resumed.story.currentStep?.eventId).toBe(UNIV_DAILY.cafeOrder);
    expect(resumed.story.onMapEvent(signal(UNIV_CAFE_AREA, UNIV_CAFE_COUNTER_KEY))).toBeUndefined();
    expect(resumed.story.onMapEvent(signal(UNIV_CAFE_AREA, UNIV_CAFE_CUSTOMER_KEY))).toBeTruthy();
    resumed.story.onLifeOutcome(resumed.director.choose('iced')!);
    expect(resumed.assets.moneyYen).toBe(200_000);
    expect(resumed.story.currentStep?.eventId).toBe(UNIV_DAILY.partTime);
    expect(resumed.story.onMapEvent(signal(UNIV_CAFE_AREA, UNIV_CAFE_COUNTER_KEY))).toBeTruthy();
    const outcome = resumed.director.choose('few')!;
    resumed.story.onLifeOutcome(outcome);
    resumed.story.onLifeOutcome(outcome);
    expect(resumed.assets.moneyYen).toBe(280_000);
    expect(restoredLife.flag(UNIV_RESEARCH_FLOW_FLAG)).toBe(route === 'university');
    expect(resumed.story.currentStep?.eventId).toBe(route === 'university' ? UNIV_DAILY.researchStart : UNIV_SECURITY.captcha);
  });

  it('requires the university teacher for research and resumes after the conversation without charging or rewarding twice', () => {
    const { life, save } = checkpoint('university', UNIV_DAILY.researchStart);
    life.apply([{ kind: 'flag', flag: UNIV_RESEARCH_FLOW_FLAG }]);
    const run = attach(save, life, 'university-interior');
    run.story.tick(0, true);
    expect(run.story.currentStep?.eventId).toBe(UNIV_DAILY.researchStart);
    expect(run.story.onMapEvent(signal('university-interior', 'univ.career.senior'))).toBeUndefined();
    expect(run.story.onMapEvent(signal('university-interior', 'school.university.teacher'))).toBeTruthy();
    run.story.onLifeOutcome(run.director.choose('lecture')!);
    expect(run.assets.moneyYen).toBe(200_000);
    expect(run.story.currentStep?.eventId).toBe(UNIV_SECURITY.captcha);
    const parsed = parseStorySave(JSON.parse(JSON.stringify(run.story.save())), STORY_EXPERIENCES.layout)!;
    const resumed = attach(parsed, LifeState.from(life.toJSON()), 'university-interior');
    expect(resumed.story.currentStep?.eventId).toBe(UNIV_SECURITY.captcha);
    expect(resumed.story.choices[UNIV_DAILY.researchStart]).toBe('lecture');
    expect(parsed.stepsDone.filter(id => id === UNIV_DAILY.researchStart)).toHaveLength(1);
    for (const route of ['vocational', 'employment'] as const) {
      expect(STORY_EXPERIENCES.postSchool[route].steps.map(step => step.eventId)).not.toContain(UNIV_DAILY.researchStart);
    }
  });

  it('does not insert hiring or research before already completed old cafe work', () => {
    const { life, save } = checkpoint('university', UNIV_DAILY.cafeHiring);
    save.stepsDone.push(UNIV_DAILY.cafeOrder, UNIV_DAILY.partTime);
    save.choices[UNIV_DAILY.partTime] = 'few';
    life.record(UNIV_DAILY.cafeOrder, 'tea');
    life.record(UNIV_DAILY.partTime, 'few');
    const parsed = parseStorySave(JSON.parse(JSON.stringify(save)), STORY_EXPERIENCES.layout)!;
    const run = attach(parsed, LifeState.from(life.toJSON()), UNIV_CAFE_AREA);
    expect(run.story.currentStep?.eventId).toBe(UNIV_SECURITY.captcha);
    expect(run.assets.moneyYen).toBe(200_000);
    expect(run.story.choices[UNIV_DAILY.partTime]).toBe('few');
    expect(run.story.choices[UNIV_DAILY.cafeHiring]).toBeUndefined();
    expect(run.story.choices[UNIV_DAILY.researchStart]).toBeUndefined();
  });

  it.each(routes)('delivers the actual photo-consultation invitation and points to the correct person (%s)', route => {
    const { life, save } = checkpoint(route, footprint);
    const employed = route === 'employment';
    const vocational = route === 'vocational';
    const areaId = employed ? 'office-interior' : vocational ? 'vocational-career-interior' : 'university-career-interior';
    const eventKey = employed ? 'office.mentor' : 'univ.career.senior';
    const run = attach(save, life, areaId);
    run.story.tick(0, true);
    expect(run.director.pending).toBeNull();
    const invitations = run.mail.filter(mail => mail.id === 'story.univ.footprint.invitation');
    expect(invitations).toHaveLength(1);
    expect(invitations[0].message.from).toBe(employed ? '職場の先輩' : 'キャリア支援室');
    run.story.tick(0, true);
    expect(run.mail.filter(mail => mail.id === 'story.univ.footprint.invitation')).toHaveLength(1);
    expect(storyMapGoals(run.story, life)?.targets).toEqual([{ id: employed ? 'office' : vocational ? 'vocational-school' : 'university', eventKey }]);

    const world = buildWorld();
    const restore = installExperiencePlacements(world, activeExperiencePlacements(STORY_EXPERIENCES.placements, run.story.experiencePosition, life));
    const actor = world.areas.get(areaId)!.interactions.find(actor => actor.eventKey === eventKey);
    expect(actor?.kind).toBe('npc');
    expect(run.story.onMapEvent(signal(areaId, eventKey))).toBeTruthy();
    expect(run.director.pending?.event.id).toBe(footprint);
    const outcome = run.director.choose('leave')!;
    run.story.onLifeOutcome(outcome);
    expect(life.checkResult(UNIV_CAREER.check)).toBeUndefined();
    expect(run.story.currentStep?.eventId).toBe(employed ? 'story.univ.employment.payday' : UNIV_CAREER.briefing);
    restore();
  });

  it.each(routes)('requires the route-specific final-project actor and preserves completion after reload (%s)', route => {
    const { life, save } = checkpoint(route, thesis);
    const target = places[route ?? 'university'];
    const run = attach(save, life, target.areaId);
    run.story.tick(0, true);
    expect(run.director.pending).toBeNull();
    const position = run.story.experiencePosition;
    for (const other of Object.values(places).filter(other => other !== target)) {
      expect(findExperienceScene(STORY_EXPERIENCES.scenes, position, life, signal(other.areaId, other.eventKey))).toBeUndefined();
    }
    expect(run.story.currentStep?.trigger).toMatchObject({ kind: 'place', place: { areaIds: [target.areaId] } });
    expect(storyMapGoals(run.story, life)?.targets).toEqual([{ id: route === 'employment' ? 'office' : route === 'vocational' ? 'vocational-school' : 'university', eventKey: target.eventKey }]);

    const area = buildWorld().areas.get(target.areaId)!;
    const actor = area.interactions.find(actor => actor.eventKey === target.eventKey)!;
    expect(actor.kind).toBe('npc');
    expect([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => !isSolidTile(area, actor.x + dx, actor.y + dy))).toBe(true);
    expect(run.story.onMapEvent(signal(target.areaId, target.eventKey))).toBeTruthy();
    expect(run.director.pending?.event.id).toBe(thesis);
    const outcome = run.director.choose(target.choice)!;
    run.story.onLifeOutcome(outcome);
    expect(run.story.currentStep?.eventId).toBe(confession);
    const saved = parseStorySave(JSON.parse(JSON.stringify(run.story.save())), STORY_EXPERIENCES.layout)!;
    const resumed = attach(saved, LifeState.from(life.toJSON()), 'neighbor-shop-bookstore-interior');
    expect(resumed.story.currentStep?.eventId).toBe(confession);
    expect(resumed.story.choices[thesis]).toBe(target.choice);
    expect(saved.stepsDone.filter(id => id === thesis)).toHaveLength(1);
    expect(resumed.assets.moneyYen).toBe(200_000);
  });

  it.each(routes)('keeps both relationship branches after speaking to the waiting Aoi (%s)', route => {
    for (const choice of ['date', 'friends']) {
      const { life, save } = checkpoint(route, confession);
      const areaId = 'neighbor-shop-cafe-interior';
      const run = attach(save, life, areaId);
      run.story.tick(0, true);
      expect(run.director.pending).toBeNull();
      expect(run.story.onMapEvent(signal(areaId, 'univ.confession.aoi'))).toBeTruthy();
      const intro = run.director.pending!.event.intro.map(line => typeof line === 'string' ? line : line.text).join(' ');
      if (route === 'employment') expect(intro).not.toMatch(/卒業|大学/);
      expect(run.director.pending?.event.choices?.map(choice => choice.id)).toEqual(['date', 'friends']);
      run.story.onLifeOutcome(run.director.choose(choice)!);
      const saved = parseStorySave(JSON.parse(JSON.stringify(run.story.save())), STORY_EXPERIENCES.layout)!;
      expect(saved.choices[confession]).toBe(choice);
      const resumed = attach(saved, LifeState.from(life.toJSON()), areaId);
      expect(resumed.story.currentStep).toBeUndefined();
      const nextPartner = STORY_EXPERIENCES.layout.stages.find(stage => stage.id === 'work')!.steps.find(step => step.eventId === 'story.work.partner');
      expect(nextPartner?.when).toEqual({ eventId: confession, choiceIds: ['date'] });
      expect(resumed.story.evaluate().dailyMemories).not.toContain('大学を卒業する前に、アオイと付き合い始めた。');
    }
  });
});
