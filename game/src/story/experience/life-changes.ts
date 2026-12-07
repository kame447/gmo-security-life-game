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
  { at: at({ kind: 'experienced', eventId: 'story.univ.living', value: false }), areaId: 'home-family-interior', interaction: interaction(4, 6) },
  ...livingChoices.map(choiceId => ({
    at: at({ kind: 'chose', eventId: 'story.univ.living', choiceId }), areaId: 'neighbor-home-interior', interaction: interaction(3, 7),
  })),
];
// The café decision starts preparation. Cohabitation begins at newlife, a few months later.
// Later checkpoints also keep a spouse visible in older saves that lack the newlife record.
const householdSteps = [
  'story.work.newlife', 'story.work.invoice', 'story.work.invoice-aftermath',
  'story.work.career-review', 'story.work.job-offer', 'story.work.next-team',
];
const notExperienced = (eventId: string): LifeCondition => ({ kind: 'experienced', eventId, value: false });
const partnerPlacements: ExperiencePlacement[] = [
  ...atHome(living => ({ stageId: 'work', stepIds: householdSteps,
    when: [married, living, ...householdSteps.map(notExperienced)] }), partner),
  ...householdSteps.flatMap((eventId, index) => atHome(living => whole('work', married, living,
    { kind: 'experienced', eventId }, ...householdSteps.slice(0, index).map(notExperienced)), partner)),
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

/** The visit remains visible after talking, including while looking back on life. */
const grandchild = (x: number, y: number): InteractionDef => ({
  id: 'later-grandchild', kind: 'npc', name: '孫', sprite: 'friend', x: x + 2, y, facing: 'left', solid: true,
  eventKey: 'later.grandchild', lines: ['教えてくれてありがとう。また一緒に写真を撮ろうね。'],
});
const grandchildPlacements = [
  ...atHome(living => ({ stageId: 'later', stepIds: ['story.later.grandchild'], when: [married, living,
    { kind: 'experienced', eventId: 'story.later.grandchild', value: false }] }), (x, y) => ({
    ...grandchild(x, y), lines: ['初めて自分のスマホを買ってもらったんだ。一緒に使ってみよう！'],
  })),
  ...atHome(living => whole('later', married, living, { kind: 'experienced', eventId: 'story.later.grandchild' }), grandchild),
];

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
    eventKey: 'office.former.mentor', lines: stageId === 'work'
      ? ['3階の仕事はどう？ 引き継いだメモを見ながら、こちらの案件も進んでいるよ。', '同じビルだから、これからも9階で話そう。']
      : ['一緒に仕事をしていたころが懐かしいね。', '今もこうして顔を合わせられるのはうれしいよ。最近の暮らしの話も聞かせて。'],
  } },
  { at: whole(stageId, movedJob), areaId: 'office-interior', removeInteractionIds: ['office-colleague'], interaction: {
    id: 'office-colleague', kind: 'npc', name: '前の職場の同僚', x: 6, y: 5, solid: true, sprite: 'office-worker', facing: 'down',
    eventKey: 'office.former.colleague', lines: stageId === 'work'
      ? ['別の階で働くようになっても、9階でご飯にできるね。', '今度、そちらの案件の進め方も聞かせて。']
      : ['会社が変わってからも、長い付き合いになったね。', 'また時間を合わせて、ご飯にしよう。'],
  } },
  { at: whole(stageId, movedJob), areaId: 'office-floor-3', interaction: {
    id: 'office-transfer-supervisor', kind: 'npc', name: stageId === 'later' ? '今の職場の上司' : '新しい職場の上司', x: 10, y: 6, solid: true, sprite: 'office-senior', facing: 'down',
    eventKey: 'office.mentor', lines: stageId === 'work'
      ? ['この3か月で、こちらの仕事の進め方もつかめてきたね。', 'これまでの経験を生かせる担当を、中央の打ち合わせ席で相談しよう。']
      : ['この会社で一緒に仕事を重ねてきたね。', '経験してきたことを次の人へ伝えられるよう、今の担当や相談の時間も確かめよう。'],
  } },
  { at: whole(stageId, movedJob), areaId: 'office-floor-3', interaction: {
    id: 'office-transfer-colleague', kind: 'npc', name: stageId === 'later' ? '今の職場の同僚' : '新しい職場の同僚', x: 12, y: 10, solid: true, sprite: 'office-worker-2', facing: 'down',
    eventKey: 'office.colleague', lines: stageId === 'work'
      ? ['一緒に進めている案件の資料、更新しておいたよ。', '気づいたことがあったら声をかけ合おう。来客はいつもの北側のホールへ案内するね。']
      : ['これまで一緒に確かめた資料が、今も仕事の助けになっているよ。', '都合のよいときに、また9階でゆっくり話そう。'],
  } },
];

const carePlacements: ExperiencePlacement[] = ['service', 'community-support'].flatMap(choiceId => {
  const selected: LifeCondition = { kind: 'chose', eventId: 'story.later.parents', choiceId };
  return [
  { at: whole('later', selected), areaId: 'home-family-interior', removeInteractionIds: ['home-mother'], interaction: {
    id: 'home-mother', kind: 'npc', name: 'お母さん', x: 13, y: 4, solid: true, sprite: 'mother', facing: 'left',
    eventKey: 'home.mother', lines: ['決めた日にヘルパーさんが買い物と掃除を手伝ってくれるから、この家で安心して暮らせているよ。', '家族にも手伝う日を分けてもらっているよ。また一緒にお茶を飲もうね。'],
  } },
  { at: { stageId: 'later', stepIds: ['story.later.retire'], when: [selected] }, areaId: 'home-family-interior', interaction: {
    id: 'later-care-helper', kind: 'npc', name: 'ヘルパーさん', x: 14, y: 5, solid: true, sprite: 'staff', facing: 'left',
    eventKey: 'later.care-helper', lines: ['今日は、相談して決めたお手伝いの日です。買い物と掃除を一緒に進めています。', '次の訪問日も、ご本人とご家族の予定に合わせて確かめましょう。'],
  } },
  ];
});

const sharedCare: ExperiencePlacement[] = [
  { at: whole('later', { kind: 'chose', eventId: 'story.later.parents', choiceId: 'share-support' }),
    areaId: 'home-family-interior', removeInteractionIds: ['home-mother'], interaction: {
      id: 'home-mother', kind: 'npc', name: 'お母さん', x: 13, y: 4, solid: true, sprite: 'mother', facing: 'left',
      eventKey: 'home.mother', lines: ['手伝ってもらえる日が分かると、買い物の予定も立てやすいね。', 'できることは自分で続けたいし、難しい日は遠慮せず頼むよ。'],
    } },
  { at: whole('later', { kind: 'chose', eventId: 'story.later.parents', choiceId: 'share-support' }),
    areaId: 'home-family-interior', removeInteractionIds: ['home-father'], interaction: {
      id: 'home-father', kind: 'npc', name: 'お父さん', x: 7, y: 4, solid: true, sprite: 'father', facing: 'down',
      eventKey: 'home.father', lines: ['買い物の日を分けたから、私も修理会の予定を立てやすくなった。', '困ったことが増えたら、家族だけで抱えず窓口にも相談しよう。'],
    } },
];

const laterWorkplaces = [
  { areaId: 'office-interior', id: 'office-mentor', x: 16, y: 6,
    route: { kind: 'chose', eventId: 'story.work.job-offer', choiceId: 'stay' } as LifeCondition },
  { areaId: 'office-interior', id: 'office-mentor', x: 16, y: 6,
    route: { kind: 'experienced', eventId: 'story.work.job-offer', value: false } as LifeCondition },
  { areaId: 'office-floor-3', id: 'office-transfer-supervisor', x: 10, y: 6,
    route: movedJob },
];
const retiredWork: ExperiencePlacement[] = laterWorkplaces.flatMap(place => ['stay', 'retire'].map(choiceId => ({
  at: whole('later', place.route, { kind: 'chose', eventId: 'story.later.retire', choiceId }),
  areaId: place.areaId, removeInteractionIds: [place.id], interaction: {
    id: place.id, kind: 'npc', name: '職場の仲間', x: place.x, y: place.y, solid: true, sprite: 'office-senior', facing: 'down',
    eventKey: 'office.later.mentor', lines: choiceId === 'stay'
      ? ['今は週3日の勤務ですね。後輩の相談は、出勤日にまとめるようにしています。', '休みの日の楽しみも大事にしてください。また町の話を聞かせてくださいね。']
      : ['今日は顔を見せてくれてありがとう。引き継いだメモが、今も役に立っています。', '仕事を離れてから、どんなことを楽しんでいますか？'],
  },
})));

export const LIFE_CHANGES_REGISTRATION = {
  events: [],
  placements: [...partnerPlacements, ...datingPlacements, ...grandchildPlacements, confessionPlacement, ...newCompany('work'), ...newCompany('later'),
    ...carePlacements, ...sharedCare, ...retiredWork],
} satisfies ExperienceRegistration;
