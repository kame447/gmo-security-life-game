import { describe, expect, it } from 'vitest';
import { LifeEventDirector } from '../src/events/director';
import { LifeState } from '../src/events/life-state';
import { PlayerAssets } from '../src/state/assets';
import { StoryDirector, type StoryPresentation } from '../src/story/director';
import { storyExperienceEvents } from '../src/story/events';
import { JH_ADMISSIONS } from '../src/story/experience/jh-admissions';
import { STORY_EXPERIENCES } from '../src/story/experience/integration';
import { EXPERIENCE_STEP_LAYOUT, newStoryState, parseStorySave, type StorySave } from '../src/story/state';
import { SCHOOL_CLASSROOM } from '../src/world/school-layout';
const areaId = 'school-classroom-interior';
const stepIndex = STORY_EXPERIENCES.layout.stages[0].steps.findIndex(step => step.eventId === JH_ADMISSIONS.schoolLife);
const save: StorySave = {...newStoryState(EXPERIENCE_STEP_LAYOUT, STORY_EXPERIENCES.layout), phase:'stage', stageIndex:0, stepsDone:STORY_EXPERIENCES.layout.stages[0].steps.slice(0,stepIndex).map(step=>step.eventId)};
function setup(saved: StorySave, initialArea: string = areaId, canWarp = true) {
  const life = new LifeState();
  const story = StoryDirector.resume(saved, new LifeEventDirector(storyExperienceEvents(life), life));
  const clips: StoryPresentation[] = [];
  const warps: unknown[] = [];
  let position = {areaId: initialArea, x:(SCHOOL_CLASSROOM.teacher.x+1)*16+8,y:SCHOOL_CLASSROOM.teacher.y*16+15};
  const before = {...position};
  story.attach({experienceAssets:new PlayerAssets(), present:clip=>{clips.push(clip);return true;}, say:()=>true, warp:spawn=>{warps.push(spawn);if (!canWarp) return false;position={areaId:spawn.areaId,x:spawn.x*16+8,y:spawn.y*16+15};return true;}, areaId:()=>position.areaId, playerPosition:()=>position, hasMapInteraction:()=>true, setPhoneOwned:()=>{},changeMoney:()=>true,money:()=>0,addItem:()=>true,itemCount:()=>0,notice:()=>{},deliverMail:()=>{}});
  return {story,clips,warps,before,position:()=>position};
}
const expected = { areaId, x:SCHOOL_CLASSROOM.frontDoor.x, y:SCHOOL_CLASSROOM.frontDoor.y-2, facing:'up' };
const roundTrip = (story: StoryDirector) => parseStorySave(JSON.parse(JSON.stringify(story.save())), STORY_EXPERIENCES.layout)!;
describe('中学2年の進級位置', () => {
  it('時間の札を閉じた後に教室入口へ一度だけ移動する', () => {
    const f = setup(save);
    expect(f.story.currentStep?.eventId).toBe(JH_ADMISSIONS.schoolLife);
    f.story.tick(0,true);
    expect(f.clips).toContainEqual(expect.objectContaining({kind:'time',title:'中学2年生'}));
    f.story.tick(0,false);
    expect(f.warps).toEqual([]);
    f.story.tick(0,true);
    f.story.tick(0,true);
    expect(f.warps).toEqual([expected]);
    expect(roundTrip(f.story).juniorHighPromotionResolved).toBe(true);
    const r = setup(roundTrip(f.story));
    r.story.tick(0,true);
    expect(r.warps).toEqual([]);
    expect(r.clips).toEqual([]);
    expect(r.position()).toEqual(r.before);
  });
  it('札の途中で再開しても移動が消失しない', () => {
    const f = setup(save);
    f.story.tick(0,true);
    const r = setup(roundTrip(f.story));
    r.story.tick(0,true);
    expect(r.clips).toContainEqual(expect.objectContaining({kind:'time',title:'中学2年生'}));
    r.story.tick(0,true);
    expect(r.warps).toEqual([expected]);
    expect(roundTrip(r.story).juniorHighPromotionResolved).toBe(true);
  });
  it('教室外の位置を維持し、後から教室に入っても移動しない', () => {
    const f = setup(save,'home-family-2f');
    f.story.tick(0,true);
    f.story.tick(0,true);
    expect(f.warps).toEqual([]);
    expect(f.position()).toEqual(f.before);
    const r = setup(roundTrip(f.story));
    r.story.tick(0,true);
    expect(r.warps).toEqual([]);
  });
  it('移動失敗を確定扱いせず再開時に再試行する', () => {
    const f = setup(save,areaId,false);
    f.story.tick(0,true);
    f.story.tick(0,true);
    expect(f.warps).toEqual([expected]);
    expect(roundTrip(f.story).juniorHighPromotionResolved).toBeUndefined();
    const r = setup(roundTrip(f.story));
    r.story.tick(0,true);
    r.story.tick(0,true);
    expect(r.warps).toEqual([expected]);
    expect(roundTrip(r.story).juniorHighPromotionResolved).toBe(true);
  });
});
