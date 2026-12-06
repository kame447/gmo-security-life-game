import type { StoryEventDef } from '../score';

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
    intro: ['おはよう。今日から、届いた荷物を確かめて棚に分ける仕事を一緒に覚えよう。', '最初は分からなくて当たり前だよ。どう覚えていく？'],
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
    id: UNIV_EMPLOYMENT.payday, title: '初めての給料', category: 'daily', speaker: 'お母さん', trigger: { eventKey: UNIV_EMPLOYMENT.payday },
    intro: ['おかえり。今日は初めてのお給料日だったんでしょう？', '自分で働いて受け取ったお金だね。どう使うの？'],
    prompt: '初めての給料をどう使う？',
    choices: [
      {
        id: 'save', label: '半分は貯金して、残りで生活の分を分けておく',
        result: ['給料の半分を貯金用の口座に移し、残りを生活費と自分の分に分けた。', '「しっかりしてるね」とお母さんが笑った。'],
        score: { moneyYen: 30_000, growth: 1 }, memory: '初めての給料の半分を貯金した。',
      },
      {
        id: 'gift', label: '家族にお礼のケーキを買って帰る',
        result: ['帰りに駅前でケーキを買い、家族みんなで食べた。', '「ありがとう。働くって大変でしょう」と言われ、少し照れくさかった。'],
        score: { ties: 2 }, memory: '初めての給料で、家族にケーキを買って帰った。',
      },
    ],
  },
];
