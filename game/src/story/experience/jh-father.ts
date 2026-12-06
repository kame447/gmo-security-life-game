import { characterLine } from '../../events/dialog';

export const JH_FATHER_BIKE_ID = 'story.optional.jh.father-bike';

const fatherMemory = (id: string, label: string) => ({
  kind: 'relationship' as const,
  personId: 'family.father',
  gain: 'small' as const,
  reason: label,
  memory: { id, label },
});

// The registration is checked against OptionalStoryEvent on the integration branch.
export const JH_FATHER_BIKE = {
  stageIds: ['junior-high'],
  areaId: 'home-family-interior',
  eventKey: 'home.father',
  event: {
    id: JH_FATHER_BIKE_ID,
    title: '父と自転車の点検',
    category: 'daily' as const,
    trigger: { eventKey: JH_FATHER_BIKE_ID },
    speaker: 'お父さん',
    once: true,
    intro: ['自転車、乗り慣れてきたか。そうだ、玄関先で点検しよう。こっちで車体を支えるから、気になるところを見てくれる？'],
    prompt: '父とどこを点検する？',
    choices: [
      {
        id: 'check-tires',
        label: '前と後ろのタイヤを押し比べる',
        result: [
          '（父が車体を支えている間に、前と後ろのタイヤを押し比べた。前のほうがやわらかい。）',
          characterLine('前だけ空気が減ってるな。タイヤに書いてある目安を見て、ポンプで補おう。押した感じ、さっきと違うだろ。'),
        ],
        effects: [
          { kind: 'ability' as const, ability: 'living' as const, gain: 'small' as const, reason: '前後のタイヤを比べて空気を補った' },
          fatherMemory('jh.father.bike-tires', '父に車体を支えてもらい、前後のタイヤを比べた'),
        ],
        memory: '中学で、父と自転車のタイヤを点検した。',
      },
      {
        id: 'check-light',
        label: 'ライトを点けて光の向きを父に伝える',
        result: [
          '（父がハンドルをまっすぐにしている間にライトを点けた。「光が壁の左に寄ってる」と父に伝えた。）',
          characterLine('左寄りか。じゃあ少し向きを直すから、真ん中に来たら教えて。……うん、これなら前が見えるな。'),
        ],
        effects: [
          { kind: 'ability' as const, ability: 'communication' as const, gain: 'small' as const, reason: 'ライトの向きと変化を父に伝えた' },
          fatherMemory('jh.father.bike-light', '父と光の位置を伝え合い、ライトの向きを合わせた'),
        ],
        memory: '中学で、父と自転車のライトの向きを確かめた。',
      },
      {
        id: 'later',
        label: 'また今度にする',
        result: [characterLine('わかった。時間があるときに声をかけてくれ。')],
        defer: true as const,
      },
    ],
  },
};
