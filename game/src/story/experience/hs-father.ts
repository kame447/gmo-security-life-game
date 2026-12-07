import { characterLine } from '../../events/dialog';
import type { LifeEffect } from '../../events/life-events';
import { HS_CAREER_CHECK, HS_CAREER_RETRY } from './hs-career';
import { HS_CAREER_SURVEY_ID } from './hs-career-flow';
import { HS_STUDY_ID } from './hs-career-scenes';
import { HS_FESTIVAL_ID, HS_FESTIVAL_MATERIALS_ID } from './hs-daily';
import type { ExperienceRegistration, RegisteredExperienceScene } from './registry';
import type { ExperienceTrigger } from './scene';

export const HS_FATHER_FESTIVAL_ID = 'story.optional.hs.father-festival';
export const HS_FATHER_CAREER_ID = 'story.optional.hs.father-career';

const father = { type: 'interact', eventKey: 'home.father', areaIds: ['home-family-interior'] } satisfies ExperienceTrigger;
const fatherMemory = (id: string, label: string): LifeEffect =>
  ({ kind: 'relationship', personId: 'family.father', gain: 'small', memory: { id, label }, reason: label });

const festival: RegisteredExperienceScene = {
  mode: 'preparation',
  at: { stageId: 'high-school', stepIds: [HS_FESTIVAL_ID, HS_FESTIVAL_MATERIALS_ID] },
  scene: {
    trigger: father,
    handoff: {
      kind: 'show', itemId: 'notebook',
      unavailable: ['文化祭の案内板は、遠くから見ると小さい字が読みにくい。ノートがあれば、一緒に下書きを試せるぞ。'],
    },
    event: {
      id: HS_FATHER_FESTIVAL_ID, title: '父と案内板の下書き', category: 'daily',
      trigger: { eventKey: HS_FATHER_FESTIVAL_ID }, speaker: 'お父さん',
      intro: [
        'ノート、ちょっと見せてくれるか。文化祭の案内板なら、まず離れたところから読んでみよう。',
        '入口まで下がると、細い矢印が見えにくいな。いったん戻って、この線を太くしてみようか。',
        'うん。描き直した矢印なら入口からでも見える。教室でも、みんなに離れて読んでもらうといい。',
      ],
      effects: [
        { kind: 'ability', ability: 'creativity', gain: 'small', reason: '離れた場所から読める案内板を考えた' },
        fatherMemory('hs.father.festival-board', '父と文化祭の案内板を離れて読み、矢印を太く描き直した'),
      ],
    },
  },
};

const career: RegisteredExperienceScene = {
  mode: 'preparation',
  at: { stageId: 'high-school', stepIds: [HS_CAREER_SURVEY_ID, HS_STUDY_ID, HS_CAREER_CHECK, HS_CAREER_RETRY] },
  scene: {
    trigger: father,
    event: {
      id: HS_FATHER_CAREER_ID, title: '父と卒業後の段取りを考える', category: 'daily',
      trigger: { eventKey: HS_FATHER_CAREER_ID }, speaker: 'お父さん',
      intro: ['大学も、専門学校も、就職も、最初のころは分からないことだらけだ。三つとも、朝から帰るまでを想像してみようか。'],
      prompt: '父と何を一緒に考える？',
      choices: [
        { id: 'compare-weekdays', label: '通う時間と帰る時間を、三つの進路で並べる',
          result: [
            characterLine('家を出る時間と帰る時間を並べたら、授業や実習、仕事のあとに使える時間が見えてきたな。'),
            characterLine('まだ空いてる欄が、次に学校や職場で聞くことだな。'),
          ],
          effects: [
            { kind: 'ability', ability: 'living', gain: 'small', reason: '卒業後の生活時間を具体的に考えた' },
            fatherMemory('hs.father.career-planning', '父と卒業後の通学・通勤と帰宅の時間を並べた'),
          ],
          score: { growth: 1 }, memory: '高校で、卒業後の一日の過ごし方を父と比べた。' },
        { id: 'rehearse-first-day', label: '初日に分からないことを、誰にどう聞くか練習する',
          result: [
            characterLine('教室、実習道具の置き場所、仕事の集合場所。さっきの聞き方なら、何が分からないか伝わったぞ。'),
            characterLine('初日に聞けるなら、あとはやりながら覚えていけるよ。'),
          ],
          effects: [
            { kind: 'ability', ability: 'communication', gain: 'small', reason: '初日に伝える質問を父と練習した' },
            fatherMemory('hs.father.career-planning', '父と進路先の初日に尋ねることを練習した'),
          ],
          score: { growth: 1 }, memory: '高校で、進路先の初日に尋ねたいことを父と練習した。' },
        { id: 'later', label: '今日は自分で考えてみる', defer: true,
          result: [characterLine('わかった。話したくなったら、また声をかけて。')] },
      ],
    },
  },
};

/** Append this registration next to HS_REGISTRATION. Both scenes leave the active story step in place. */
export const HS_FATHER_REGISTRATION = {
  events: [festival.scene.event, career.scene.event],
  scenes: [festival, career],
} satisfies ExperienceRegistration;
