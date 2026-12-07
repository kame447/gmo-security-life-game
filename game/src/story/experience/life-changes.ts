/**
 * 選んだ人生の変化を、町の人の配置と会話に反映する（2026-12-06 試遊の指摘）。
 * - 結婚した：中年・老後は家に相手がいて、二人で過ごす出来事がある
 * - 転職した：同じオフィスビルの別の階の新しい会社に通う。前の会社の人ではなく、新しい職場の人がいる
 * - 母の介護にサービスを選んだ：ヘルパーさんが来ている様子と、母の言葉で分かるようにする
 * 文面・金額は試作。
 */
import type { InteractionDef } from '../../core/types';
import type { LifeCondition } from '../../events/life-events';
import type { ExperiencePlacement, ExperienceRegistration, ExperienceWindow } from './registry';

const married: LifeCondition = { kind: 'chose', eventId: 'story.work.partner', choiceId: 'marry' };
const dating: LifeCondition = { kind: 'chose', eventId: 'story.work.partner', choiceId: 'career' };
const movedJob: LifeCondition = { kind: 'chose', eventId: 'story.work.job-offer', choiceId: 'move' };
const careService: LifeCondition = { kind: 'chose', eventId: 'story.later.parents', choiceId: 'service' };

const whole = (stageId: string, ...when: LifeCondition[]): ExperienceWindow => ({ stageId, stepIds: [], anyStep: true, when });

export const LATER_PARTNER_KEY = 'later.partner';

const partner = (x: number, y: number): InteractionDef => ({
  id: 'later-partner', kind: 'npc', name: 'アオイ', sprite: 'aoi', x, y, facing: 'down', solid: true,
  eventKey: LATER_PARTNER_KEY, lines: ['おかえり。今日はどんな一日だった？'],
});

/** 一人暮らしを選んだ人は隣町のアパート、実家から通った人は実家で、相手と暮らしている。 */
const livingChoices = ['alone', 'move-for-school', 'move-for-work'] as const;
const atHome = (at: (living: LifeCondition) => ExperienceWindow, interaction: (x: number, y: number) => InteractionDef): ExperiencePlacement[] => [
  { at: at({ kind: 'chose', eventId: 'story.univ.living', choiceId: 'home' }), areaId: 'home-family-interior', interaction: interaction(4, 6) },
  ...livingChoices.map(choiceId => ({
    at: at({ kind: 'chose', eventId: 'story.univ.living', choiceId }), areaId: 'neighbor-home-interior', interaction: interaction(3, 7),
  })),
];
// 結婚した後（社会人の時期の残りと、中年・老後）は、家に相手がいる。
const partnerPlacements: ExperiencePlacement[] = [
  ...atHome(living => whole('work', married, living), partner),
  ...atHome(living => whole('later', married, living), partner),
];

const datingPartner: InteractionDef = {
  id: 'later-partner', kind: 'npc', name: 'アオイ', sprite: 'aoi-seated',
  x: 5, y: 8, facing: 'left', solid: true, eventKey: 'work.dating.aoi',
  lines: ['今日は読書会の帰りなんだ。時間があったら一緒にお茶しよう。',
    '別々に暮らしていても、次に会う日は二人で決めていこうね。',
    '仕事の予定が変わりそうなら教えて。あなたが続けたいことも聞きたいな。'],
};
const datingPlacements: ExperiencePlacement[] = [
  ...['work', 'later'].map(stageId => ({ at: whole(stageId, dating), areaId: 'neighbor-shop-cafe-interior', interaction: datingPartner })),
  // The decision scene owns this seat until it finishes, including the frame in which its choice is saved.
  { at: { stageId: 'work', stepIds: ['story.work.partner'] }, areaId: 'neighbor-shop-cafe-interior',
    removeInteractionIds: [datingPartner.id] },
];

/** 孫の出来事の間だけ、家に孫がいる（姿が見えないの指摘）。 */
const grandchild = (x: number, y: number): InteractionDef => ({
  id: 'later-grandchild', kind: 'npc', name: '孫', sprite: 'friend', x: x + 2, y, facing: 'left', solid: true,
  eventKey: 'later.grandchild', lines: ['おじいちゃん、おばあちゃん、スマホの使い方教えて！'],
});
const grandchildPlacements = atHome(living => ({ stageId: 'later', stepIds: ['story.later.grandchild'], when: [married, living] }), grandchild);

/** 大学時代の最後、カフェの席でアオイが待っている。 */
const confessionPlacement: ExperiencePlacement = {
  at: { stageId: 'university', stepIds: ['story.univ.confession'] }, areaId: 'neighbor-shop-cafe-interior',
  interaction: { id: 'univ-confession-aoi', kind: 'npc', name: 'アオイ', sprite: 'aoi-seated', x: 5, y: 8, facing: 'left', solid: true,
    eventKey: 'univ.confession.aoi', lines: ['来てくれてありがとう。座って。'] },
};

/** The former team stays on 2F; the new team and later work events are really on 3F. */
const newCompany = (stageId: string): ExperiencePlacement[] => [
  { at: whole(stageId, movedJob), areaId: 'office-interior', removeInteractionIds: ['office-mentor'], interaction: {
    id: 'office-mentor', kind: 'npc', name: '前の職場の先輩', x: 16, y: 6, solid: true, sprite: 'office-senior', facing: 'down',
    eventKey: 'office.former.mentor', lines: ['久しぶり。新しい職場は3階だったね。', 'こちらの仕事も引き継いだメモが役立っているよ。', '困ったときは、これからも相談してね。'],
  } },
  { at: whole(stageId, movedJob), areaId: 'office-interior', removeInteractionIds: ['office-colleague'], interaction: {
    id: 'office-colleague', kind: 'npc', name: '前の職場の同僚', x: 6, y: 5, solid: true, sprite: 'office-worker', facing: 'down',
    eventKey: 'office.former.colleague', lines: ['新しい職場には慣れた？ また9階でご飯にしよう。', '引き継ぎのあとも、同じビルだから会えるね。', '今度、そちらの仕事の話も聞かせて。'],
  } },
  { at: whole(stageId, movedJob), areaId: 'office-floor-3', interaction: {
    id: 'office-transfer-supervisor', kind: 'npc', name: '新しい職場の上司', x: 10, y: 6, solid: true, sprite: 'office-senior', facing: 'down',
    eventKey: 'office.mentor', lines: ['うちの会社はこのビルの3階。前の会社とは階が違うから、入館証を間違えないようにね。', '相談ごとは中央の打ち合わせ席で聞くよ。', 'まずは担当ごとの仕事を一緒に確かめよう。'],
  } },
  { at: whole(stageId, movedJob), areaId: 'office-floor-3', interaction: {
    id: 'office-transfer-colleague', kind: 'npc', name: '新しい職場の同僚', x: 12, y: 10, solid: true, sprite: 'office-worker-2', facing: 'down',
    eventKey: 'office.colleague', lines: ['転職してきたんだよね。前の会社のやり方と違うところがあったら、遠慮なく聞いて。', '来客は北側のホールから案内しているよ。', '資料を探すときは、担当者と更新日を確かめているんだ。'],
  } },
];

const carePlacements: ExperiencePlacement[] = [
  { at: whole('later', careService), areaId: 'home-family-interior', removeInteractionIds: ['home-mother'], interaction: {
    id: 'home-mother', kind: 'npc', name: 'お母さん', x: 13, y: 4, solid: true, sprite: 'mother', facing: 'left',
    eventKey: 'home.mother', lines: ['ヘルパーさんが買い物と掃除を手伝ってくれるから、この家で安心して暮らせているよ。', '週末に顔を見せてくれるのが楽しみなんだ。'],
  } },
  { at: whole('later', careService), areaId: 'home-family-interior', interaction: {
    id: 'later-care-helper', kind: 'npc', name: 'ヘルパーさん', x: 11, y: 6, solid: true, sprite: 'staff', facing: 'left',
    eventKey: 'later.care-helper', lines: ['介護サービスで、週に3回お母さまのお手伝いに来ています。', '困ったことがあれば、地域の窓口にもいつでも相談してくださいね。'],
  } },
];

export const LIFE_CHANGES_REGISTRATION = {
  events: [],
  placements: [...partnerPlacements, ...datingPlacements, ...grandchildPlacements, confessionPlacement, ...newCompany('work'), ...newCompany('later'), ...carePlacements],
} satisfies ExperienceRegistration;
