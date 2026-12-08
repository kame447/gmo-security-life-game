import { HIGH_SCHOOL_LOCATIONS } from '../../world/school-layout';
import type { ItemDefinition } from '../../data/items';
import { characterLine } from '../../events/dialog';
import type { ShopOffer } from '../../shop/purchase';
import type { PlayerAssets } from '../../state/assets';
import type { ExperienceScene } from './scene';
import { HS_AOI, HS_PREPARATION, HS_TEACHER } from './hs-career';

export const HS_SCHOOL_AREA = 'high-school-interior';
export const HS_STUDY_ID = 'story.hs.study';
export const HS_CONSULTATION_ID = 'story.optional.hs.study';
export const HS_PRACTICE_ID = 'story.optional.hs.career-practice';
export const HS_REFERENCE_BOOK = {
  id: 'hs-reference-book',
  name: '進路の参考書',
  description: '練習問題と、学びたいことを整理する書き込み欄がある。',
  category: 'normal',
  maxQuantity: 1,
} satisfies ItemDefinition;
export const HS_REFERENCE_OFFER = {
  itemId: HS_REFERENCE_BOOK.id,
  priceYen: 2_000,
} satisfies ShopOffer;

export const HS_STUDY: ExperienceScene = {
  trigger: { type: 'interact', eventKey: 'school.high.friend', areaIds: [HIGH_SCHOOL_LOCATIONS.study.areaId] },
  event: {
    id: HS_STUDY_ID, title: '放課後の進路準備', category: 'daily',
    trigger: { eventKey: HS_STUDY_ID }, speaker: 'アオイ',
    intro: ['希望調査、書けた？ 私は面接がちょっと不安なんだ。気になる道に合わせて、一緒に準備しない？ まだ決まっていなくても、今日は相談だけで大丈夫。'],
    prompt: '今日はどう準備する？', showWallet: true,
    choices: [
      { id: 'use-book', label: '参考書を開いて練習問題を解く', result: ['苦手だった問題にしるしを付けて解き直した。アオイが別の解き方を見せてくれた。'],
        effects: [{ kind: 'ability', ability: 'study', gain: 'medium', reason: '購入した参考書で復習した' },
          { kind: 'relationship', personId: 'town.bookstore.clerk', gain: 'small', reason: '隣町の本屋で参考書を選んだ',
            memory: { id: 'hs.study.bookshop', label: '高校の頃、隣町の本屋で進路の参考書を選んだ' } },
          { kind: 'flag', flag: HS_PREPARATION.book }], score: { growth: 1 },
        memory: '高校で、隣町の本屋で買った参考書を使って勉強した。' },
      { id: 'group', label: 'アオイと勉強会を開く', result: ['私が問題の解き方を話したあと、アオイは自分のやりたい仕事を話した。お互いに分かりにくいところを聞き返した。'],
        effects: [{ kind: 'ability', ability: 'communication', gain: 'medium', reason: 'アオイと考えを説明し合った' },
          { kind: 'relationship', personId: HS_AOI, gain: 'medium', reason: '放課後に勉強会を開いた',
            memory: { id: 'hs.study.with-aoi', label: '高校の放課後、勉強や面接の話をした' } },
          { kind: 'flag', flag: HS_PREPARATION.group }], score: { growth: 1, ties: 1 },
        memory: '受験勉強は友達と教え合って乗り切った。' },
      { id: 'prepare-book', label: '本屋で参考書を探してから戻る', defer: true,
        result: [characterLine('隣町の本屋にあるよ。無理に買わなくても、進路相談はできるからね。')] },
      { id: 'ready', label: '今日は相談だけにして、担任と候補を比べる', result: ['まだ空欄もある。今の考えを持って、担任と次の春の話をすることにした。'] },
    ],
  },
};

export function canChooseHighSchoolStudy(assets: Pick<PlayerAssets, 'quantity'>, choiceId: string): boolean {
  return choiceId !== 'use-book' || assets.quantity(HS_REFERENCE_BOOK.id) > 0;
}

export const HS_PRACTICE: ExperienceScene = {
  trigger: HS_STUDY.trigger,
  event: {
    ...HS_STUDY.event, id: HS_PRACTICE_ID, trigger: { eventKey: HS_PRACTICE_ID },
    title: '応募前にもう一度準備する',
    intro: [characterLine('面談の前に、まだ不安なところがあったら一緒に確認しようか。', 'アオイ')],
    choices: [...HS_STUDY.event.choices!.filter(choice => choice.id !== 'ready'),
      { id: 'defer', label: '今日は見送る', defer: true, result: [characterLine('わかった。また話したくなったら来てね。', 'アオイ')] }],
  },
};

const teacherConsulted = (reason: string) => ({
  kind: 'relationship', personId: HS_TEACHER, gain: 'small', reason,
  memory: { id: 'hs.career.consultation', label: '高校の進路について放課後に相談した' },
} as const);

export const HS_CONSULTATION: ExperienceScene = {
  trigger: { type: 'interact', eventKey: 'school.high.teacher', areaIds: [HIGH_SCHOOL_LOCATIONS.career.areaId] },
  event: {
    id: HS_CONSULTATION_ID, title: '放課後の進路相談', category: 'daily',
    trigger: { eventKey: HS_CONSULTATION_ID }, speaker: '高校の担任',
    intro: ['気になっている分野があったら話してごらん。まだ一つに決めていなくてもいいよ。',
      '図書室では、アオイも進路の資料を広げて、先生に聞く質問を考えているみたいだよ。'],
    prompt: '何から相談する？',
    choices: [
      { id: 'compare-routines', label: 'それぞれの進路の一日を聞く', result: ['授業、実習、働き始める日の時間割を並べた。来年の暮らしを考えやすくなった。'],
        effects: [teacherConsulted('担任と進路ごとの一日を比較した')],
        score: { growth: 1 }, memory: '高校で、大学・専門学校・就職の一日を担任と比べた。' },
      { id: 'bring-questions', label: 'アオイと質問を考えてから先生に相談する', result: ['アオイと気になることをメモして先生に見せた。学校と職場のどちらでも聞ける質問を一緒に書き足した。'],
        effects: [teacherConsulted('担任に準備した質問を持って行った')],
        score: { growth: 1, ties: 1 }, memory: 'アオイと考えた進路の質問を持って、担任と話した。' },
      { id: 'skip', label: '今日は自分で考える', result: ['困ったら話しに来て、と先生が言ってくれた。'] },
    ],
  },
};
