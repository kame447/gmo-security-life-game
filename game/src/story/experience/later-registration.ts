import { LATER_GAME_PAGES } from '../../data/later-game';
import { LATER_REFUND_CALL_MAIL, LATER_REFUND_WEB_PAGES } from '../../data/later-refund-call';
import type { StoryEventDef } from '../score';
import type { ExperienceRegistration, ExperienceWindow } from './registry';
import { LATER_CHILD_GAME, LATER_GAME_LOCATIONS, LATER_NEPHEW_GAME, laterGameActor } from './later-game';
import { LATER_PARENTS, LATER_PARENTS_FATHER, LATER_PARENTS_GIFTS, LATER_PARENTS_GREETING } from './later-parents';
import { LATER_REFUND_AFTERMATH, LATER_REFUND_CALL, LATER_REFUND_FAMILY, LATER_REFUND_FATHER } from './later-refund-call';
import { LATER_REUNION, LATER_REUNION_CONFIRMATION, LATER_REUNION_MAP, LATER_REUNION_MESSAGE } from './later-reunion';
import { WORK_INVOICE_ACTOR } from './work-invoice';

const office = { name: '隣町の会社', areaIds: ['office-interior'], facilityId: 'office' };
const at = (stepId: string): ExperienceWindow => ({ stageId: 'later', stepIds: [stepId] });
const reunion = at(LATER_REUNION.id);
const parents = at(LATER_PARENTS.event.id);
const refundCall = at(LATER_REFUND_CALL.event.id);
const refundAftermath = at(LATER_REFUND_AFTERMATH.id);
const promotionActor = {
  ...WORK_INVOICE_ACTOR,
  lines: ['来月からの仕事の分担について、相談してもいいですか。'],
};

const promotion = {
  id: 'story.later.promotion', title: '後輩と次の仕事を考える', category: 'daily', speaker: '職場の後輩',
  trigger: { eventKey: 'story.later.promotion' },
  intro: [
    'この職場で一緒に仕事を重ねるうちに、私も入ったばかりの人に仕事を教える立場になりました。',
    '上司が、来月の体制について相談したいそうです。課長を引き受ける道も、現場で専門を深める道もあります。',
    'いまのチームだとどちらの人がいても心強いです。あなたはどんな仕事を続けたいですか？',
  ],
  prompt: 'これから職場で何を続けたい？',
  choices: [
    { id: 'mentor', label: '課長を引き受けて、後輩を育てる', result: [
      '課長になり、後輩たちが仕事の相談をできる時間をつくった。給料も上がった（+500,000円）。',
    ], score: { ties: 1, growth: 1, moneyYen: 500_000 }, memory: '仕事ぶりが認められて課長になり、部下を育てた。',
      effects: [{ kind: 'relationship', personId: 'work.office.junior', gain: 'small', reason: '仕事を教え合える場をつくった' }] },
    { id: 'expert', label: '現場に残り、専門を深める', result: [
      '現場から、専門家として後輩が困っている案件を手伝った（+300,000円）。',
    ], score: { growth: 2, moneyYen: 300_000 }, memory: '現場に残り、専門家として頼られた。',
      effects: [{ kind: 'relationship', personId: 'work.office.junior', gain: 'small', reason: '詳しい手順を後輩と確かめた' }] },
  ],
} satisfies StoryEventDef;

const refundAftermathMail = {
  id: 'later-refund-followup', from: '母', fromAddress: 'family@home.example',
  subject: 'この前の電話、大丈夫だった？',
  body: 'ニュースで、払い戻しの話をきっかけにお金を振り込んでしまった人の話を見たの。この前の電話のこと、よかったら一緒に話そう。',
  at: refundAftermath,
};

const games = [LATER_CHILD_GAME, LATER_NEPHEW_GAME] as const;

export const LATER_REGISTRATION = {
  events: [
    promotion, ...games.map(game => game.event),
    LATER_PARENTS_GREETING.event, LATER_PARENTS_FATHER.event, ...LATER_PARENTS_GIFTS.map(gift => gift.scene.event), LATER_PARENTS.event,
    LATER_REFUND_FAMILY.event, LATER_REFUND_FATHER.event, LATER_REFUND_CALL.event, LATER_REFUND_AFTERMATH,
    LATER_REUNION_MAP.event, LATER_REUNION,
  ],
  steps: [
    { eventId: promotion.id, trigger: { kind: 'place', place: office } },
    { eventId: LATER_REFUND_CALL.event.id, trigger: { kind: 'anywhere', afterSeconds: 0 } },
    { eventId: LATER_REFUND_AFTERMATH.id, trigger: { kind: 'anywhere', afterSeconds: 0 },
      when: { eventId: LATER_REFUND_CALL.event.id, choiceIds: ['atm'] } },
  ],
  scenes: [
    { scene: { event: promotion, trigger: { type: 'interact', areaIds: [...office.areaIds, 'office-floor-3'], eventKey: WORK_INVOICE_ACTOR.eventKey } },
      mode: 'required', at: at(promotion.id) },
    ...games.map(scene => ({ scene, mode: 'required' as const, at: at(scene.event.id) })),
    { scene: LATER_PARENTS_GREETING, mode: 'preparation', at: parents },
    { scene: LATER_PARENTS_FATHER, mode: 'preparation', at: parents },
    ...LATER_PARENTS_GIFTS.map(gift => ({ scene: gift.scene, mode: 'preparation' as const, at: parents })),
    { scene: LATER_PARENTS, mode: 'required', at: parents },
    { scene: LATER_REFUND_FAMILY, mode: 'preparation', at: refundCall },
    { scene: LATER_REFUND_FATHER, mode: 'preparation', at: refundCall },
    { scene: LATER_REFUND_CALL, mode: 'required', at: refundCall },
    { scene: { event: LATER_REFUND_AFTERMATH, trigger: { type: 'mail', target: refundAftermathMail.id } },
      mode: 'required', at: refundAftermath },
    { scene: LATER_REUNION_MAP, mode: 'preparation', at: reunion },
    { scene: { event: LATER_REUNION, trigger: LATER_REUNION_MAP.trigger }, mode: 'required', at: reunion },
  ],
  webPages: [...LATER_REFUND_WEB_PAGES, ...LATER_GAME_PAGES],
  mail: [{ ...LATER_REFUND_CALL_MAIL, at: refundCall }, refundAftermathMail],
  placements: [
    { at: at(promotion.id), areaId: office.areaIds[0], interaction: promotionActor },
    { at: { ...at(promotion.id), when: [{ kind: 'chose', eventId: 'story.work.job-offer', choiceId: 'move' }] },
      areaId: office.areaIds[0], removeInteractionIds: [WORK_INVOICE_ACTOR.id] },
    { at: { ...at(promotion.id), when: [{ kind: 'chose', eventId: 'story.work.job-offer', choiceId: 'move' }] },
      areaId: 'office-floor-3', interaction: { ...promotionActor, x: 10, y: 9 } },
    ...games.flatMap(scene => LATER_GAME_LOCATIONS.map(area => ({
      at: at(scene.event.id), areaId: area.id, interaction: laterGameActor(area, scene === LATER_CHILD_GAME),
    }))),
    ...LATER_PARENTS_GIFTS.map(gift => ({ at: parents, areaId: gift.areaId, interaction: gift.interaction })),
  ],
} satisfies ExperienceRegistration;

export const LATER_REUNION_CHAT = { ...LATER_REUNION_MESSAGE, at: reunion };
export { LATER_REUNION_CONFIRMATION };

/** For balance counts only. Keep both stored choice IDs and both registration steps. */
export const INCIDENT_PARENT = {
  'story.work.account-frozen': 'story.work.account-sale',
  'story.work.invoice-aftermath': 'story.work.invoice',
  'story.later.refund-aftermath': 'story.later.refund-call',
} as const;
