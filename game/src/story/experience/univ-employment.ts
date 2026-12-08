import type { StoryEventDef } from '../score';
import { narrationLine } from '../../events/dialog';
import { shopCatalog } from '../../data/shop-catalogs';

// Four ordinary breads for the family, at the existing bakery price.
const FAMILY_BREAD_COST = 4 * shopCatalog('bakery')!.offers.find(offer => offer.itemId === 'bread')!.priceYen;

/**
 * 高校を出て就職した人の「新社会人」の時期だけの場面。大学生・専門学校生のカフェのアルバイトと就職活動の代わりに、
 * 職場で先輩に仕事を教わる場面と、初めての給料の場面を置く。
 */
export const UNIV_EMPLOYMENT = {
  mentor: 'story.univ.employment.mentor',
  payday: 'story.univ.employment.payday',
} as const;

export const UNIV_EMPLOYMENT_EVENTS: readonly StoryEventDef[] = [
  {
    id: UNIV_EMPLOYMENT.mentor, title: '先輩に仕事を教わる', category: 'daily', speaker: '職場の先輩', trigger: { eventKey: UNIV_EMPLOYMENT.mentor },
    intro: [narrationLine('店舗で働き始めてからしばらくして、本部での研修に来た。店でも使う荷物の受け取り方を、先輩と練習する。'),
      '接客や売り場の仕事にも慣れてきたね。最初に覚えた備品の手配に続いて、届いた荷物を確かめて棚に分けるところも、一緒に覚えよう。',
      '新しい作業で分からないことがあるのは当たり前だよ。どう覚えていく？'],
    prompt: '仕事をどう覚える？',
    choices: [
      {
        id: 'notes', label: '分からないことをメモして、まとめて質問する',
        result: ['手順をメモに書き、昼休みに先輩へまとめて質問した。', '「よく見てるね。次はこの棚も任せるよ」と言ってもらえた。'],
        score: { growth: 1 }, memory: '働き始めのころ、手順をメモして先輩に質問した。',
      },
      {
        id: 'watch', label: '先輩のやり方を横で見て、まねしてみる',
        result: ['先輩の手元を見ながら、同じ順番で荷物を分けてみた。', '途中で間違えたところを、先輩が笑いながら一緒に直してくれた。'],
        score: { ties: 1 }, memory: '働き始めのころ、先輩の横で仕事のやり方を覚えた。',
      },
    ],
  },
  {
    id: UNIV_EMPLOYMENT.payday, title: '初めての給料の使い道', category: 'daily', speaker: 'お母さん', trigger: { eventKey: UNIV_EMPLOYMENT.payday },
    intro: ['おかえり。この前受け取った初めてのお給料、使い道は考えた？', '自分で働いて受け取ったお金だね。これからの生活にどう使うか、一緒に考えてみようか。'],
    prompt: '初めての給料をどう使う？',
    choices: [
      {
        id: 'save', label: '使い道を決めて、なるべく貯金しておく',
        result: ['これからの生活費を考え、使わない分は取っておくことにした。', '「しっかりしてるね」とお母さんが笑った。'],
        score: { growth: 1 }, memory: '初めての給料の使い道を考え、貯金することにした。',
      },
      {
        id: 'gift', label: `家族にお礼のパンを買ってくる（${FAMILY_BREAD_COST}円）`,
        result: [`パン屋で家族の分のパンを4個、${FAMILY_BREAD_COST}円で買い、みんなで食べた。`, '「ありがとう。働くって大変でしょう」と言われ、少し照れくさかった。'],
        score: { moneyYen: -FAMILY_BREAD_COST, ties: 2 }, memory: '初めての給料で、家族にパンをごちそうした。',
      },
    ],
  },
];
