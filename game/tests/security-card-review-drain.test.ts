import { describe, expect, it } from 'vitest';
import { LifeEventDirector } from '../src/events/director';
import { LifeState } from '../src/events/life-state';
import { CHILDHOOD_SAMPLE_EVENTS } from '../src/events/samples/childhood';
import { Game } from '../src/session/game';
import { STORY_STAGES } from '../src/story/config';
import { StoryDirector, type StoryPresentation } from '../src/story/director';
import { STORY_EVENTS } from '../src/story/events';
import { buildWorld } from '../src/world';
import { activeSaveKey } from '../src/app/save-slot';
import { SAVE_KEY } from '../src/app/local-save';

const HIJACK = 'story.hs.phone-hijack';

/** 単独試遊と同じ：該当の出来事から始め、後続の進行は止めたまま結果会話と判定カードだけを消化する。 */
function setup() {
  const progress = new LifeState({ rollSeed: 1 });
  const life = new LifeEventDirector([...CHILDHOOD_SAMPLE_EVENTS, ...STORY_EVENTS], progress);
  const stageIndex = STORY_STAGES.findIndex(stage => stage.steps.some(step => step.eventId === HIJACK));
  const steps = STORY_STAGES[stageIndex].steps;
  const base = StoryDirector.newGame(life, false).save();
  const story = StoryDirector.resume({ ...base, phase: 'stage', stageIndex, bikeChoice: 'site-a',
    stepsDone: steps.slice(0, steps.findIndex(step => step.eventId === HIJACK)).map(step => step.eventId),
    choices: { 'story.jh.os-update': 'later' } }, life);
  const game = new Game(buildWorld(), { initialPhoneOwned: true, start: story.startPoint });
  const cards: StoryPresentation[] = [];
  story.attach({
    say: (s, l, sources) => game.say(s, l, sources), warp: sp => game.warp(sp), areaId: () => game.player.areaId,
    playerPosition: () => game.player, setPhoneOwned: o => game.phone.setOwned(o), changeMoney: d => game.assets.changeMoney(d).ok,
    addItem: id => game.assets.addItem(id, 1).ok, money: () => game.assets.moneyYen,
    itemCount: id => game.assets.quantity(id), notice: () => {}, deliverMail: () => {},
    present: p => { if (p.kind === 'security') cards.push(p); return false; },
  });
  const drain = () => { for (let i = 0; i < 40; i++) { for (let j = 0; j < 20 && game.dialog; j++) game.action(); story.tick(0, !game.dialog && !life.pending, true); } };
  return { life, story, game, cards, drain };
}

describe('単独試遊の判定カード', () => {
  it('結果会話の後に一度だけ出て、後続のステップは始まらない', () => {
    const { life, story, game, cards, drain } = setup();
    story.tick(20, true);
    expect(life.pending?.event.id).toBe(HIJACK);
    const outcome = life.choose('keep')!;
    story.onLifeOutcome(outcome);
    drain();
    expect(cards).toHaveLength(1);
    expect((cards[0] as { report: { verdict: string } }).report.verdict).toBe('unresolved');
    drain();
    expect(cards).toHaveLength(1);
    expect(life.pending).toBeNull();
    // 時間がたっても、キューが空になった後の後続ステップは始まらない。
    const done = [...story.stepsDone];
    for (let i = 0; i < 20; i++) story.tick(100, !game.dialog && !life.pending, true);
    expect(life.pending).toBeNull();
    expect(game.dialog).toBeFalsy();
    expect(story.stepsDone).toEqual(done);
  });

  it('延期（deferred）ではカードを出さない', () => {
    const { life, story, cards, drain } = setup();
    story.tick(20, true);
    life.cancel();
    drain();
    expect(cards).toHaveLength(0);
  });

  it('結果会話の後処理（after）は実行せず捨てる', () => {
    const { story, game, drain } = setup();
    let ran = 0;
    (story as unknown as { queue: { speaker: string; lines: string[]; after?: () => void }[] }).queue.push(
      { speaker: '自分', lines: ['結果'], after: () => { ran++; } });
    drain();
    expect(game.dialog).toBeFalsy();
    expect(ran).toBe(0);
  });

  it('単独試遊は本人のセーブとは別のスロットに保存する', () => {
    expect(activeSaveKey('?localReview=event-hs-phone-hijack')).not.toBe(SAVE_KEY);
    expect(activeSaveKey('')).toBe(SAVE_KEY);
  });
});
