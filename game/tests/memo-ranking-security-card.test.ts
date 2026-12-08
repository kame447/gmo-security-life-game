import { describe, expect, it } from 'vitest';
import { feetAtTile } from '../src/core/coords';
import { LifeEventDirector } from '../src/events/director';
import { LifeState } from '../src/events/life-state';
import { CHILDHOOD_SAMPLE_EVENTS } from '../src/events/samples/childhood';
import { canStand } from '../src/map/explorer';
import { Game } from '../src/session/game';
import { StoryDirector, type StoryPresentation } from '../src/story/director';
import { storyExperienceEvents } from '../src/story/events';
import { JH_ACCOUNT_ID } from '../src/story/experience/jh-account';
import { JH_MEMO_RANKING_ID } from '../src/story/experience/jh-memo-ranking';
import { buildWorld } from '../src/world';

type Exposure = 'private' | 'rank' | 'history';
const expected: Record<Exposure, string> = { private: 'safe', rank: 'normal', history: 'risky' };

/** メモリンクでハルと対戦した直後（公開設定の記録 haruExposure あり）の、ランキングの出来事から始める。 */
function setup(exposure: Exposure, resumeFrom?: ReturnType<StoryDirector['save']>) {
  const progress = new LifeState({ rollSeed: 123 });
  const life = new LifeEventDirector([...CHILDHOOD_SAMPLE_EVENTS, ...storyExperienceEvents(progress)], progress);
  const base = StoryDirector.newGame(life, true).save();
  const saved = resumeFrom ?? { ...base, phase: 'stage' as const, stageIndex: 0,
    stepsDone: ['story.jh.entrance', 'story.jh.club', JH_ACCOUNT_ID] };
  const story = StoryDirector.resume(saved, life);
  const game = new Game(buildWorld(), { initialPhoneOwned: false, start: story.startPoint, portalGuard: p => story.canUsePortal(p),
    sink: { onMapEvent: e => story.onMapEvent(e) ?? life.onMapEvent(e) } });
  const cards: StoryPresentation[] = [];
  story.attach({
    experienceAssets: game.assets,
    say: (s, l, sources) => game.say(s, l, sources), warp: sp => game.warp(sp), areaId: () => game.player.areaId,
    playerPosition: () => game.player, setPhoneOwned: o => game.phone.setOwned(o), changeMoney: d => game.assets.changeMoney(d).ok,
    memoLinkProgress: () => ({ installed: true, signedIn: true, playedWithHaru: true, haruExposure: exposure }),
    addItem: id => game.assets.addItem(id, 1).ok, money: () => game.assets.moneyYen,
    itemCount: id => game.assets.quantity(id), notice: () => {}, deliverMail: () => {},
    // 会話のあと中学の流れが進み、休み時間の暗証番号の判定カードも出る。ここではランキングのカードだけを数える。
    present: presentation => { if (presentation.kind === 'security' && presentation.report.title === 'メモリンクのランキング') cards.push(presentation); return false; },
  });
  const closeDialogs = () => { for (let i = 0; i < 50 && game.dialog; i++) game.action(); };
  const tick = (dt = 0) => story.tick(dt, !game.dialog && !life.pending);
  const settle = () => { for (let i = 0; i < 30; i++) { closeDialogs(); tick(); } closeDialogs(); };
  const talk = () => {
    for (const area of game.world.areas.values()) {
      if (!['school-classroom-interior'].includes(area.def.id)) continue;
      const target = area.interactions.find(i => i.eventKey === 'school.classmate');
      if (!target) continue;
      for (let y = 0; y < area.height; y++) for (let x = 0; x < area.width; x++) {
        const p = feetAtTile(x, y);
        if (!canStand(area, p.x, p.y)) continue;
        for (const facing of ['up', 'right', 'down', 'left'] as const) {
          game.player = { areaId: area.def.id, ...p, facing };
          if (game.facingInteraction()?.id === target.id) { game.action(); return; }
        }
      }
    }
    throw new Error('no reachable classmate');
  };
  return { life, story, game, cards, talk, settle, closeDialogs, tick };
}

describe('memo-link ranking security card', () => {
  it.each(['private', 'rank', 'history'] as const)('shows the judgment card once after the conversation (%s)', exposure => {
    const t = setup(exposure);
    t.settle();
    expect(t.story.currentStep?.eventId).toBe(JH_MEMO_RANKING_ID);
    t.talk(); t.settle();
    expect(t.story.stepsDone).toContain(JH_MEMO_RANKING_ID);
    expect(t.story.choices[JH_MEMO_RANKING_ID]).toBe(exposure);
    expect(t.cards).toHaveLength(1);
    const card = t.cards[0];
    expect(card.kind === 'security' && card.report.verdict).toBe(expected[exposure]);
    expect(card.kind === 'security' && card.report.damage).toBe(exposure === 'history');
    // 会話をやり直しても、もう一度は採点も表示もされない。
    t.talk(); t.settle(); t.settle();
    expect(t.cards).toHaveLength(1);
  });

  it('does not show the card again after saving and restoring, and an old save that already finished the step is unaffected', () => {
    const first = setup('history');
    first.settle(); first.talk(); first.settle();
    expect(first.cards).toHaveLength(1);
    const saved = first.story.save();
    const restored = setup('history', saved);
    restored.settle(); restored.talk(); restored.settle();
    expect(restored.cards).toHaveLength(0);
    expect(restored.story.stepsDone.filter(id => id === JH_MEMO_RANKING_ID)).toHaveLength(1);
    expect(restored.story.currentStep?.eventId).not.toBe(JH_MEMO_RANKING_ID);
  });
});
