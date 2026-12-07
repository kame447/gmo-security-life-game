import type { Facing } from '../core/coords';
import type { AreaDef, InteractionDef } from '../core/types';
import { furnish } from './indoor-room';

const WELCOME_LINES = [
  ['おはよう！ クラスの案内、もう見た？ 私は1年2組だったよ。'],
  ['新しい上履き、まだ少し固いな。名前を書いておいてよかった。'],
  ['入口の花、きれいだね。帰るときにもう一度見ていこうかな。'],
  ['1年1組はこの先の左側だって。教室の札を見ながら行こう。'],
  ['クラス案内の前は、次の人も見られるように空けておこうっと。'],
  ['同じ小学校の子を見つけた！ あとで声をかけてみよう。'],
  ['先生の紹介が終わったら、クラスごとに体育館へ行くんだって。'],
  ['校舎が広くて、少し迷いそう。まずは自分の教室を覚えよう。'],
] as const;

const EVERYDAY_LINES = [
  ['次の授業の前に、友達へノートを返してくるところ。'],
  ['上履きのかかとを踏まないようにしないとね。'],
  ['今日の掲示、もう見た？ 委員会のお知らせが増えてたよ。'],
  ['廊下を走ると危ないから、少し早めに教室へ行こう。'],
  ['休み時間に水を飲んだら、次の授業の準備をしようかな。'],
  ['階段の前では立ち止まらないようにしよう。'],
  ['職員室にプリントを届けてきたところなんだ。'],
  ['窓の外が明るいね。昼休みは校庭へ出ようかな。'],
] as const;

function pupil(area: AreaDef, high: boolean, index: number, x: number, y: number,
  welcome: boolean, facing: Facing = 'down'): void {
  const sprites = high ? ['hs-student', 'hs-student-girl'] : ['school-student-short', 'school-student-bob', 'school-student-tied'];
  area.interactions.push({
    id: `${area.id}-${welcome ? 'welcome' : 'hall'}-pupil-${index}`, kind: 'npc',
    name: welcome ? '新入生' : '廊下の生徒', x, y, facing, solid: true,
    sprite: sprites[index % sprites.length], eventKey: `${area.id}.${welcome ? 'welcome' : 'hall'}.${index}`,
    lines: [...(welcome ? WELCOME_LINES : EVERYDAY_LINES)[index % WELCOME_LINES.length]],
  });
}

/** Keep the broad middle lanes clear for free walking and the two-column procession. */
export function addSchoolHallLife(area: AreaDef, high: boolean, grade: number, welcome: boolean): void {
  const positions = [[10, 2], [13, 2], [16, 7], [31, 2], [45, 7], [53, 2], [61, 2], [68, 3]] as const;
  positions.forEach(([x, y], index) => pupil(area, high, index, x, y, welcome, index % 2 ? 'left' : 'right'));
  if (grade !== 1) return;
  pupil(area, high, 8, 33, 14, welcome, 'right');
  pupil(area, high, 9, 43, 15, welcome, 'left');
  if (welcome) {
    const guide: InteractionDef = {
      id: `${area.id}-welcome-guide`, kind: 'npc', name: '案内の先生', x: 41, y: 10,
      facing: 'down', solid: true, sprite: high ? 'hs-teacher' : 'teacher',
      eventKey: `${area.id}.welcome.guide`,
      lines: ['入学おめでとうございます！ 靴を履き替えたら、真ん中のクラス案内を確認してください。',
        '1年1組の教室は左の廊下です。席で待っていてくださいね。担任の先生と一緒に体育館へ向かいます。'],
    };
    area.interactions.push(guide);
  }
}

export function decorateSchoolWelcome(area: AreaDef): void {
  for (const x of [31, 44]) {
    furnish(area, 'school-flowers', x, 16, 1, 1, true, 'welcome');
    furnish(area, 'school-flowers', x, 9, 1, 1, true, 'welcome');
  }
  furnish(area, 'school-ceremony-sign', 40, 16, 3, 1, true, 'entrance');
  area.interactions.push({ id: `${area.id}-welcome-sign`, kind: 'sign', name: '入学式の立て看板',
    x: 40, y: 16, w: 3, solid: false, eventKey: `${area.id}.welcome.sign`,
    lines: ['入学おめでとうございます。', 'クラス案内を確認したら教室へ。ホームルームのあと、クラスごとに体育館へ向かいます。'] });
  for (const x of [32, 39]) furnish(area, 'school-celebration-ribbon', x, 12, 4, 1, false);
}
