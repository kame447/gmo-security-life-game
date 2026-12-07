import { LATER_GAME_PAGES } from '../../data/later-game';
import { LATER_REFUND_CALL_MAIL, LATER_REFUND_WEB_PAGES } from '../../data/later-refund-call';
import type { StoryEventDef } from '../score';
import type { LifeCondition } from '../../events/life-events';
import type { ExperienceRegistration, ExperienceWindow } from './registry';
import { LATER_CHILD_GAME, LATER_GAME_LOCATIONS, LATER_NEPHEW_GAME, laterGameActor } from './later-game';
import { LATER_PARENTS, LATER_PARENTS_FATHER, LATER_PARENTS_GIFTS, LATER_PARENTS_GREETING } from './later-parents';
import { LATER_REFUND_AFTERMATH, LATER_REFUND_CALL, LATER_REFUND_CONTACT_CHECK, LATER_REFUND_FAMILY, LATER_REFUND_FATHER } from './later-refund-call';
import { LATER_REUNION, LATER_REUNION_CONFIRMATION, LATER_REUNION_MAP, LATER_REUNION_MESSAGE } from './later-reunion';
import { WORK_INVOICE_ACTOR } from './work-invoice';
import { LATER_PARTNER_KEY } from './life-changes';

const office = { name: '隣町の会社', areaIds: ['office-interior'], facilityId: 'office' };
const at = (stepId: string): ExperienceWindow => ({ stageId: 'later', stepIds: [stepId] });
const reunion = at(LATER_REUNION.id);
const parents = at(LATER_PARENTS.event.id);
const refundCall = at(LATER_REFUND_CALL.event.id);
const refundAftermath = at(LATER_REFUND_AFTERMATH.id);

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
  id: 'later-refund-followup', from: '取引メモ', fromAddress: 'memo@phone.example',
  subject: '振込の記録を確認する',
  body: '還付金を受け取るつもりだったのに、ATMの明細には知らない相手への振込が記録されている。実際に送った金額と振込先を確認し、銀行と警察へすぐ連絡しよう。',
  at: refundAftermath,
};

const games = [LATER_CHILD_GAME, LATER_NEPHEW_GAME] as const;
const homeAreas = ['home-family-interior', 'neighbor-home-interior'];
const homeConditions = (areaId: string): LifeCondition[][] => areaId === 'home-family-interior'
  ? [[{ kind: 'chose', eventId: 'story.univ.living', choiceId: 'home' }],
    [{ kind: 'experienced', eventId: 'story.univ.living', value: false }]]
  : ['alone', 'move-for-school', 'move-for-work'].map(choiceId => [{ kind: 'chose', eventId: 'story.univ.living', choiceId }]);
const conversation = (id: string, title: string, eventKey: string, areaIds: string[]) => ({
  scene: { event: { id, title, category: 'daily' as const, trigger: { eventKey: id }, intro: [title] },
    trigger: { type: 'interact' as const, eventKey, areaIds } },
  mode: 'required' as const, at: at(id),
});

export const LATER_REGISTRATION = {
  events: [
    promotion, ...games.map(game => game.event),
    LATER_PARENTS_GREETING.event, LATER_PARENTS_FATHER.event, ...LATER_PARENTS_GIFTS.map(gift => gift.scene.event), LATER_PARENTS.event,
    LATER_REFUND_FAMILY.event, LATER_REFUND_FATHER.event, LATER_REFUND_CONTACT_CHECK.event, LATER_REFUND_CALL.event, LATER_REFUND_AFTERMATH,
    LATER_REUNION_MAP.event, LATER_REUNION,
  ],
  steps: [
    { eventId: promotion.id, trigger: { kind: 'place', place: office } },
    { eventId: LATER_REFUND_CALL.event.id, trigger: { kind: 'anywhere', afterSeconds: 0 } },
    { eventId: LATER_REFUND_AFTERMATH.id, trigger: { kind: 'anywhere', afterSeconds: 0 },
      when: { eventId: LATER_REFUND_CALL.event.id, choiceIds: ['atm', 'atm-transfer'] } },
  ],
  scenes: [
    { scene: { event: promotion, trigger: { type: 'interact', areaIds: [...office.areaIds, 'office-floor-3'], eventKey: WORK_INVOICE_ACTOR.eventKey } },
      mode: 'required', at: at(promotion.id) },
    conversation('story.later.retire', '定年を前に、仕事を引き継ぐ', WORK_INVOICE_ACTOR.eventKey!, [...office.areaIds, 'office-floor-3']),
    conversation('story.later.partner-time', 'アオイと過ごす時間', LATER_PARTNER_KEY, homeAreas),
    conversation('story.later.grandchild', '孫とスマホ', 'later.grandchild', homeAreas),
    ...games.map(scene => ({ scene, mode: 'required' as const, at: at(scene.event.id) })),
    { scene: LATER_PARENTS_GREETING, mode: 'preparation', at: parents },
    { scene: LATER_PARENTS_FATHER, mode: 'preparation', at: parents },
    ...LATER_PARENTS_GIFTS.map(gift => ({ scene: gift.scene, mode: 'preparation' as const, at: parents })),
    { scene: LATER_PARENTS, mode: 'required', at: parents },
    { scene: LATER_REFUND_FAMILY, mode: 'preparation', at: refundCall },
    { scene: LATER_REFUND_FATHER, mode: 'preparation', at: refundCall },
    { scene: LATER_REFUND_CONTACT_CHECK, mode: 'preparation', at: refundCall },
    { scene: LATER_REFUND_CALL, mode: 'required', at: refundCall },
    { scene: { event: LATER_REFUND_AFTERMATH, trigger: { type: 'mail', target: refundAftermathMail.id } },
      mode: 'required', at: refundAftermath },
    { scene: LATER_REUNION_MAP, mode: 'preparation', at: reunion },
    { scene: { event: LATER_REUNION, trigger: LATER_REUNION_MAP.trigger }, mode: 'required', at: reunion },
  ],
  webPages: [...LATER_REFUND_WEB_PAGES, ...LATER_GAME_PAGES],
  mail: [{ ...LATER_REFUND_CALL_MAIL, at: refundCall }, refundAftermathMail],
  placements: [
    { at: at(promotion.id), areaId: office.areaIds[0], interaction: { ...WORK_INVOICE_ACTOR,
      lines: ['これからのチームのことを、一緒に考えてもらえますか。'] } },
    { at: { ...at(promotion.id), when: [{ kind: 'chose', eventId: 'story.work.job-offer', choiceId: 'move' }] },
      areaId: office.areaIds[0], removeInteractionIds: [WORK_INVOICE_ACTOR.id], interaction: undefined },
    { at: { ...at(promotion.id), when: [{ kind: 'chose', eventId: 'story.work.job-offer', choiceId: 'move' }] },
      areaId: 'office-floor-3', interaction: { ...WORK_INVOICE_ACTOR, x: 10, y: 9,
        lines: ['これからのチームのことを、一緒に考えてもらえますか。'] } },
    { at: at('story.later.retire'), areaId: office.areaIds[0], interaction: { ...WORK_INVOICE_ACTOR,
      lines: ['引き継ぎの資料、一緒に確認してもらえますか。これからの働き方も聞かせてください。'] } },
    { at: { ...at('story.later.retire'), when: [{ kind: 'chose', eventId: 'story.work.job-offer', choiceId: 'move' }] },
      areaId: office.areaIds[0], removeInteractionIds: [WORK_INVOICE_ACTOR.id], interaction: undefined },
    { at: { ...at('story.later.retire'), when: [{ kind: 'chose', eventId: 'story.work.job-offer', choiceId: 'move' }] },
      areaId: 'office-floor-3', interaction: { ...WORK_INVOICE_ACTOR, x: 10, y: 9,
        lines: ['引き継ぎの資料、一緒に確認してもらえますか。これからの働き方も聞かせてください。'] } },
    ...games.flatMap(scene => LATER_GAME_LOCATIONS.flatMap(area => homeConditions(area.id).map(when => ({
      at: { ...at(scene.event.id), when }, areaId: area.id, interaction: laterGameActor(area, scene === LATER_CHILD_GAME),
    })))),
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
