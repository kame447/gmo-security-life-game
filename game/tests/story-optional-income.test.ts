import { describe, expect, it } from 'vitest';
import { LifeEventDirector } from '../src/events/director';
import { StoryDirector } from '../src/story/director';
import { STORY_EVENTS } from '../src/story/events';
import { newStoryState, parseStorySave, type StorySave } from '../src/story/state';

const HOME = 'home-family-interior';
const CHORES = 'story.optional.hs.chores';

/** 試作：高校で部活を選んだ人も使える任意の収入（家の手伝い）。金額（3,000円）は暫定。 */
function setup(saved: StorySave, startMoney = 1_000) {
  const life = new LifeEventDirector(STORY_EVENTS);
  const story = StoryDirector.resume(saved, life);
  const wallet = { money: startMoney };
  story.attach({
    say: () => true, warp: () => true, areaId: () => HOME, setPhoneOwned: () => {},
    changeMoney: value => { wallet.money += value; return true; }, addItem: () => true,
    money: () => wallet.money, itemCount: () => 0, notice: () => {}, deliverMail: () => {},
  });
  const talk = () => story.onMapEvent({ type: 'interact', areaId: HOME, eventKey: 'home.mother', interactionId: 'home-mother' });
  const choose = (id: string) => { const outcome = life.choose(id)!; expect(outcome).toBeTruthy(); story.onLifeOutcome(outcome); };
  return { life, story, wallet, talk, choose };
}

const highSchool = (choices: Record<string, string>): StorySave =>
  ({ ...newStoryState(), phase: 'stage', stageIndex: 1, choices });

describe('optional chores income in high school', () => {
  it.each(['sports', 'culture', 'none'])('is offered to a student whose club choice was %s', club => {
    const t = setup(highSchool({ 'story.jh.club': club }));
    expect(t.talk()).toBeTruthy();
    expect(t.life.pending?.event.id).toBe(CHORES);
    t.choose('help');
    expect(t.wallet.money).toBe(4_000);
  });

  it('can be declined without any money and is not offered again', () => {
    const t = setup(highSchool({ 'story.jh.club': 'sports' }));
    t.talk(); t.choose('skip');
    expect(t.wallet.money).toBe(1_000);
    expect(t.talk()).toBeUndefined();
    expect(t.life.pending).toBeNull();
  });

  it('cannot be received twice, even after saving and resuming', () => {
    const t = setup(highSchool({ 'story.jh.club': 'culture' }));
    t.talk(); t.choose('help');
    expect(t.talk()).toBeUndefined();
    const saved = parseStorySave(JSON.parse(JSON.stringify(t.story.save())))!;
    const resumed = setup(saved, t.wallet.money);
    expect(resumed.talk()).toBeUndefined();
    expect(resumed.life.pending).toBeNull();
    expect(resumed.wallet.money).toBe(4_000);
  });

  it('is not offered in other stages or the prologue, and the mother talk still works', () => {
    for (const state of [{ ...newStoryState(), phase: 'stage' as const, stageIndex: 0 }, { ...newStoryState(), phase: 'stage' as const, stageIndex: 2 },
      { ...newStoryState(), phase: 'errands' as const }]) {
      const t = setup(state);
      t.talk();
      expect(t.life.pending?.event.id).not.toBe(CHORES);
    }
    const prologue = setup(newStoryState());
    expect(prologue.talk()?.lines.length).toBeGreaterThan(0);
  });

  it('leaves the existing no-club part-time job unchanged', () => {
    const t = setup(highSchool({ 'story.jh.club': 'none' }));
    expect(t.story.currentStep?.eventId).toBe('story.hs.entrance');
    const part = STORY_EVENTS.find(e => e.id === 'story.hs.part-time')!;
    expect(part.choices!.map(c => c.score?.moneyYen)).toEqual([30_000, 30_000]);
    t.talk(); t.choose('help');
    expect(t.story.stepsDone).toEqual([]);
  });
});
