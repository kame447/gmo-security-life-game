import { innerLine } from '../../events/dialog';
import type { LifeEffect } from '../../events/life-events';
import type { ExperienceRegistration, ExperienceWindow } from './registry';
import type { ExperienceScene } from './scene';

const home = { name: '実家', areaIds: ['home-family-interior'], facilityId: 'home-family' };
const father = { type: 'interact', eventKey: 'home.father', areaIds: home.areaIds } as const;
const id = 'story.later.father-tools';
const at: ExperienceWindow = { stageId: 'later', stepIds: [id] };

const ask: ExperienceScene = {
  trigger: father,
  event: {
    id: `${id}.ask`, title: '父から修理会の話を聞く', category: 'daily', speaker: '父',
    trigger: { eventKey: `${id}.ask` },
    intro: [
      '仕事を辞めてから、月に一度、近所の修理会に通ってる。次は初めて来る人にも道具を貸す日だ。',
      '食卓に道具箱を出してある。初めてふたを開けたつもりで、どこで迷いそうか見てくれないか。',
    ],
  },
};

const toolboxKey = `${id}.toolbox`;
const inspect: ExperienceScene = {
  trigger: { type: 'interact', eventKey: toolboxKey, areaIds: home.areaIds },
  event: {
    id: `${id}.inspect`, title: '食卓の道具箱を確かめる', category: 'daily', speaker: '自分',
    trigger: { eventKey: `${id}.inspect` },
    when: [{ kind: 'experienced', eventId: ask.event.id }],
    intro: [
      innerLine('似た大きさのドライバーが何本も入っている。初めて使う人は、どれを選べばいいか迷いそうだ。'),
      innerLine('貸出メモと鉛筆も入っている。お父さんに気づいたことを伝えよう。'),
    ],
  },
};

const sharedMemory: LifeEffect = {
  kind: 'relationship', personId: 'family.father', gain: 'small',
  memory: { id: 'later.father-repair-tools', label: '父と修理会の道具を整えた' },
  reason: '借りる人の目線で父と道具箱を整えた',
};

const prepare: ExperienceScene = {
  trigger: father,
  event: {
    id, title: '父と修理会の道具を整える', category: 'daily', speaker: '父', trigger: { eventKey: id },
    when: [{ kind: 'experienced', eventId: inspect.event.id }],
    intro: ['この二本、よく似てるが先の形が違う。私は見慣れてるけど、初めて借りる人なら迷うな。手を貸してくれるか。'],
    prompt: '借りる人のために、父とどう準備する？',
    choices: [
      {
        id: 'sort', label: '道具を用途ごとに分け、仕切りに札を付ける',
        result: [
          '父に道具の使いどころを教わり、仕切りを分けた。札には「小さなねじ」「つかむ道具」と用途を書いた。',
          '父は札を見て道具を探し、「これなら、私が別の人の相手をしていても見つけられるな」とうなずいた。',
        ],
        effects: [
          { kind: 'ability', ability: 'living', gain: 'small', reason: '道具の用途を聞いて、手に取りやすく整理した' },
          sharedMemory,
        ],
        score: { growth: 1, ties: 1 },
        memory: '父と道具を用途ごとに分け、修理会で借りる人に向けて札を付けた。',
      },
      {
        id: 'lend', label: 'よく使う道具を一組にし、貸出メモを整える',
        result: [
          '父が修理会でよく使う道具を選び、その一組を手前に置いた。メモには道具の名前と返す場所を書いた。',
          '父と借りる役、受け取る役を交代して試した。「これなら受け渡しも任せられそうだな。次、一緒に来るか？」',
        ],
        effects: [
          { kind: 'ability', ability: 'communication', gain: 'small', reason: '初めて借りる人にも分かる貸出メモを作った' },
          sharedMemory,
        ],
        score: { growth: 1, ties: 1 },
        memory: '父と、修理会でよく使う道具を一組にして貸出メモを作った。',
      },
    ],
  },
};

export const LATER_FATHER_EXPERIENCE = {
  events: [ask.event, inspect.event, prepare.event],
  steps: [{ eventId: id, trigger: { kind: 'place', place: home } }],
  scenes: [
    { scene: ask, mode: 'preparation', at },
    { scene: inspect, mode: 'preparation', at },
    { scene: prepare, mode: 'required', at },
  ],
  placements: [{
    at: { ...at, when: [
      { kind: 'experienced', eventId: ask.event.id },
      { kind: 'experienced', eventId: inspect.event.id, value: false },
    ] },
    areaId: home.areaIds[0],
    interaction: {
      id: toolboxKey, name: '父の道具箱', kind: 'object', x: 10, y: 8, w: 2, solid: false,
      eventKey: toolboxKey, lines: ['食卓に父の道具箱がある。'],
    },
  }],
} satisfies ExperienceRegistration;

export const LATER_FATHER_LEGACY_INSERTIONS = [{
  stageId: 'later', beforeEventId: 'story.later.parents', stepIds: [id],
}] as const;
