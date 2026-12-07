import { characterLine, innerLine } from '../../events/dialog';
import type { StoryEventDef } from '../score';
import type { ExperienceRegistration } from './registry';

export const JH_MEMO_RANKING_ID = 'story.jh.memo-link-ranking';
const event: StoryEventDef = {
  id: JH_MEMO_RANKING_ID, title: 'メモリンクのランキング', category: 'security', speaker: 'アオイ',
  trigger: { eventKey: JH_MEMO_RANKING_ID },
  intro: ['最近、メモリンクってゲームが流行ってるみたい。クラスの子が話してたから、ランキングを見てみたんだ。'],
  prompt: '公開設定の結果',
  choices: [
    { id: 'private', label: 'ランキングに成績を公開しなかった', score: { judgment: 'safe' },
      result: [characterLine('面白そうだったよ。ゲームって普段どんなものを遊ぶの？', 'アオイ'),
        innerLine('公開設定をオフにしても、友達との対戦は普通にできる。')],
      memory: 'メモリンクの成績を公開せず、ハルと対戦を楽しんだ。' },
    { id: 'rank', label: 'ランキングに成績を公開した', score: { judgment: 'normal' },
      result: [characterLine('ランキングで名前と得点を見かけたよ。対戦したんだね！', 'アオイ'),
        innerLine('名前と得点は知らない人にも見えるんだ。公開範囲は設定から変えられる。')],
      memory: 'メモリンクのランキングで名前と得点が見えることを知った。' },
    { id: 'history', label: '対戦履歴まで公開された', score: { judgment: 'risky', damage: true },
      result: [characterLine('ランキングで名前を見かけたよ。プロフィールにはハルって人と対戦したことまで載ってたね！', 'アオイ'),
        innerLine('対戦相手まで知らない人に見られていたんだ。メモリンクの設定で公開範囲を確認できる。')],
      memory: '初期設定のまま遊んで、メモリンクの対戦相手まで公開されていた。' },
  ],
};
export const JH_MEMO_RANKING_REGISTRATION: ExperienceRegistration = {
  events: [event],
  scenes: [{
    scene: { event, trigger: { type: 'interact', eventKey: 'school.classmate', areaIds: ['school-classroom-interior'] } },
    mode: 'required', at: { stageId: 'junior-high', stepIds: [JH_MEMO_RANKING_ID] },
  }],
};
