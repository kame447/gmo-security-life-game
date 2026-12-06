import type { LifeCheckDef } from '../../../src/life';
import type { LifeEventDef } from '../../../src/events/life-events';

export const CLASSMATE = 'school.junior-high.classmate';
export const CHECK_ID = 'fixture.admission';
export const sharedStudy = { id: 'study-together', label: 'アオイと勉強会' };

export const admissionCheck: LifeCheckDef = {
  id: CHECK_ID,
  base: 'standard',
  abilities: [{ ability: 'study', weight: 'main' }],
  help: [{ personId: CLASSMATE, memoryId: sharedStudy.id, label: 'アオイと勉強会' }],
  preparation: [{ flag: 'prepared', label: '学校案内を確認', bonus: 'small' }],
  success: { id: 'creative', label: '情報技術科', result: ['情報技術科に進みます。'] },
  failure: { id: 'general', label: '普通科', result: ['併願の普通科に進めます。'] },
  reveal: 'later',
};

/** Browser fixture for the life panel and save migration. It uses an actor without a contact introduction. */
export const foundationDemoEvents: readonly LifeEventDef[] = [
  {
    id: 'fixture.prepare', category: 'daily', title: '公園で試験対策', trigger: { eventKey: 'neighborhood.grandma' },
    intro: ['練習問題を持ってきたよ。'], prompt: '一緒に勉強してみる？',
    choices: [
      { id: 'study', label: 'アオイと勉強する', result: ['問題の解き方を教え合った。'], effects: [
        { kind: 'ability', ability: 'study', gain: 'large', reason: sharedStudy.label },
        { kind: 'relationship', personId: CLASSMATE, gain: 'large', memory: sharedStudy, reason: sharedStudy.label },
        { kind: 'flag', flag: 'prepared' },
      ] },
      { id: 'pass', label: 'また今度', result: ['今日は帰ることにした。'], defer: true },
    ],
  },
  {
    id: 'fixture.application', category: 'daily', title: '高校への出願', trigger: { eventKey: 'neighborhood.grandma' },
    when: [{ kind: 'experienced', eventId: 'fixture.prepare' }],
    intro: ['そろそろどの進路に出願するか決めようか。'], prompt: 'どの進路に出願する？', showWallet: true,
    choices: [
      { id: 'apply', label: '情報技術科に出願する', result: ['出願を受け付けました。'], check: admissionCheck,
        effects: [{ kind: 'ability', ability: 'study', gain: 'small', reason: '出願書類を書いた' }] },
      { id: 'general', label: '普通科に出願する', result: ['出願を受け付けました。'], check: {
        ...admissionCheck, abilities: [{ ability: 'communication', weight: 'main' }],
        success: { id: 'general', label: '普通科', result: ['普通科に進みます。'] },
        failure: { id: 'creative', label: '情報技術科', result: ['併願の情報技術科に進めます。'] },
      } },
      { id: 'defer', label: '準備に戻る', result: ['もう少し準備してから出願しよう。'], defer: true },
    ],
  },
  {
    id: 'fixture.retry', category: 'daily', title: '次の募集', trigger: { eventKey: 'neighborhood.grandma' },
    when: [{ kind: 'check-route', checkId: CHECK_ID, routeId: 'general', succeeded: false }],
    intro: ['次の募集が始まったよ。'], prompt: 'もう一度挑戦する？',
    choices: [
      { id: 'apply', label: '次の募集に応募する', result: ['申し込みを受け付けました。'],
        check: { ...admissionCheck, attempt: 2, reveal: 'now' } },
      { id: 'continue', label: '普通科に進む', result: ['普通科に進みます。'] },
    ],
  },
];
