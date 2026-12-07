import { narrationLine } from '../../events/dialog';
import type { LifeGrowthEffect } from '../../life/types';
import { UNIV_DAILY } from './univ-daily';
import type { ExperienceRegistration, ExperienceWindow } from './registry';
import type { ExperienceScene } from './scene';

export const UNIV_FATHER = {
  notebook: 'story.univ.father.notebook',
  firstDay: 'story.univ.father.first-day',
  personId: 'family.father',
  memoryId: 'post-school.father-first-day',
} as const;

const father = { type: 'interact', eventKey: 'home.father', areaIds: ['home-family-interior'] } as const;
const beforeMoving: ExperienceWindow = { stageId: 'university', stepIds: [UNIV_DAILY.living] };

const sharedMemory: LifeGrowthEffect = {
  kind: 'relationship', personId: UNIV_FATHER.personId, gain: 'small',
  memory: { id: UNIV_FATHER.memoryId, label: '父と初日の支度をした' },
  reason: '父と初日の段取りを試した',
};

const notebook: ExperienceScene = {
  trigger: father,
  handoff: {
    kind: 'receive', itemId: 'notebook',
    unavailable: ['かばんに空きができたら渡そう。住まいの相談は先に進められるよ。'],
  },
  event: {
    id: UNIV_FATHER.notebook, title: '父からノートを受け取る', category: 'daily', speaker: '父',
    trigger: { eventKey: UNIV_FATHER.notebook },
    intro: [
      '初日は、着いてすぐ使うものが出てこないと困る。要るものと順番を、これに一緒に書いてみよう。',
      narrationLine('父からノートを受け取った。'),
    ],
  },
};

const firstDay: ExperienceScene = {
  trigger: father,
  event: {
    id: UNIV_FATHER.firstDay, title: '父と初日の支度をする', category: 'daily', speaker: '父',
    trigger: { eventKey: UNIV_FATHER.firstDay },
    when: [{ kind: 'experienced', eventId: UNIV_FATHER.notebook }],
    intro: ['鍵、筆記具、先方からの案内。玄関に並べてみた。初日のつもりで、一回動いてみようか。'],
    prompt: '父と何から確かめる？',
    choices: [
      {
        id: 'pack', label: '到着してすぐ使う物を出す順に並べる',
        result: [
          '父が案内を読む役を引き受けた。筆記具より先に案内が要ると分かり、手に取りやすいポケットへ移した。',
          '鍵をいつもの場所に置き、ノートに「最初に出す物」を書いた。',
        ],
        effects: [
          { kind: 'ability', ability: 'living', gain: 'small', reason: '初日に使う順に荷物を整えた' },
          sharedMemory,
        ],
        score: { growth: 1, ties: 1 },
        memory: '父と、初日に使う物を取り出す順にそろえた。',
      },
      {
        id: 'walk-through', label: '着く時刻から、家を出るまでの手順を確認する',
        result: [
          '父が受付の時刻を読み、何時に家を出るか、出る前に何をするかを順に伝えた。',
          '荷物を探す時間が見込まれていなかった。前の晩に玄関へ置くと決めて、ノートに書いた。',
        ],
        effects: [
          { kind: 'ability', ability: 'communication', gain: 'small', reason: '初日の手順を父に順を追って伝えた' },
          sharedMemory,
        ],
        score: { growth: 1, ties: 1 },
        memory: '父と、家を出る前の段取りを確認した。',
      },
    ],
  },
};

export const UNIV_FATHER_EXPERIENCE: ExperienceRegistration = {
  events: [notebook.event, firstDay.event],
  scenes: [
    { scene: notebook, mode: 'preparation', at: beforeMoving },
    { scene: firstDay, mode: 'preparation', at: beforeMoving },
  ],
};
