import type { Facing } from '../core/coords';
import type { AreaDef, InteractionDef } from '../core/types';
import { furnish } from './indoor-room';

const WELCOME_LINES = [
  ['おはよう！ クラスの案内、もう見た？ 私は1年2組だったよ。', '小学校とは違うクラスになって、ちょっと緊張してる。', '教室に入ったら、近くの席の子に挨拶してみようかな。'],
  ['新しい上履き、まだ少し固いな。名前を書いておいてよかった。', '下駄箱も自分の場所を覚えないとね。', '靴をそろえたら、クラスの案内を見に行こう。'],
  ['入口の花、きれいだね。帰るときにもう一度見ていこうかな。', '入学式の看板を見ると、中学生になるんだなって思う。', '家族にも、入口がどんな感じだったか話したいな。'],
  ['1年1組はこの先の左側だって。教室の札を見ながら行こう。', '同じ階にいくつも教室があるんだね。', '曲がるところの目印を覚えておこうっと。'],
  ['クラス案内の前は、次の人も見られるように空けておこうっと。', '名簿で知っている名前を見つけたよ。', '先に教室へ行って、席を探してみよう。'],
  ['同じ小学校の子を見つけた！ あとで声をかけてみよう。', '違う小学校から来た子とも仲良くなりたいな。', '好きなものの話からなら、声をかけられそう。'],
  ['先生の紹介が終わったら、クラスごとに体育館へ行くんだって。', '列で歩くときは、前の人と少し間を空けようね。', '体育館への道も見ながら歩いておきたいな。'],
  ['校舎が広くて、少し迷いそう。まずは自分の教室を覚えよう。', '階段の近くにも教室の案内があるんだね。', '分からなくなったら、案内の先生に聞いてみよう。'],
  ['制服のボタン、出かける前に全部確かめてきたんだ。', 'まだ少し大きいけど、そのうち慣れるかな。', 'みんな同じ制服なのに、顔を覚えるのは意外と難しいね。'],
  ['入学のプリントを入れるために、ファイルを持ってきたよ。', 'かばんの中で折れないようにしておきたくて。', '明日の持ち物が書いてあったら、家でも見直そう。'],
] as const;

const HIGH_WELCOME_LINES = [
  ['クラス案内で自分の名前を見つけたよ。高校の三年間が始まるんだね。', '普通教室は学年ごとに階が違うんだって。', 'まずは教室で、同じクラスの人に挨拶してみよう。'],
  ['電車の時間を調べて、少し早めに来てみたんだ。', '駅から歩く道も、これから毎日覚えていくんだね。', '帰るときは、乗る方向を間違えないようにしよう。'],
  ['高校の入口にも花が飾ってあって、写真を撮りたくなったよ。', 'ここを毎日通うようになるんだね。', '帰りに撮るなら、ほかの人が写らない場所に立とうかな。'],
  ['1年1組へ行くなら左の廊下だよ。教室の札が目印になるね。', '特別教室には、別の連絡通路から行けるんだって。', '今日はまず、自分の教室までの道を覚えよう。'],
  ['選んだコースが違っても、同じ校舎で会えるんだね。', '授業や部活で、ほかのクラスとも話せるといいな。', '先生の紹介で、どんな授業か聞けるのが楽しみ。'],
  ['同じ中学校だった子と、玄関で会えたよ。', '別の中学校から来た人も多いんだね。', '知っている人も初めての人も、少しずつ名前を覚えようと思ってる。'],
  ['ホームルームが済んだら、みんなで体育館へ向かうんだって。', '先に一人で行かず、教室で待っていよう。', '先生と歩けば、体育館の場所も分かりそう。'],
  ['図書室は2階の特別教室棟にあるって、案内に書いてあったよ。', '調べものができる自習席も気になるな。', '入学式が終わって落ち着いたら、場所を覚えに行きたい。'],
  ['中学のときと制服が変わって、まだ着慣れないんだ。', 'かばんも少し大きめのものにしてみたよ。', '新しい教科書がそろったら、持ち物を整理しないとね。'],
  ['部活の紹介、写真や作品が並んでいて気になったよ。', 'まずは見学できる日を確かめてみようかな。', '今日はクラスの予定を聞いてから、帰りの時間を決めよう。'],
] as const;

const EVERYDAY_LINES = [
  ['借りたノートを、教室に戻るついでに返してくるよ。', '貸してくれた人に、お礼も言っておこう。', '自分の名前を書いた物でも、貸すときは一声かけたいね。'],
  ['上履きのかかとを踏まないようにしないとね。', '靴ひもがほどけていたら、端に寄って結ぼう。', '床がぬれている場所は、ゆっくり歩いた方がいいね。'],
  ['廊下の掲示、委員会のお知らせがまとまってるよ。', '日付を見てから、必要なところをメモしてる。', '友達に教えるときも、場所と時間を一緒に伝えたいな。'],
  ['廊下を走ると危ないから、少し早めに教室へ行こう。', '角を曲がるときは、向こうから来る人にも気をつけようね。', '教室の扉の前を空けておくと、出入りしやすいよ。'],
  ['水筒のお茶を飲んで、一息ついてるところ。', '次に使う教科書を、かばんの手前に入れておこうかな。', '短い休み時間でも、少し休めると違うね。'],
  ['階段の前では立ち止まらないようにしよう。', '誰かを待つなら、廊下の端がよさそう。', '荷物が大きい人には、道を譲って通ってもらおう。'],
  ['プリントを出す場所が、職員室か教室か確かめてたんだ。', '提出先が分からないときは、先生に聞いてみるよ。', '渡す前に名前を書いたか、もう一度見ておこう。'],
  ['窓から校庭を見ると、外に出たくなるね。', '天気がよければ、休み時間に少し歩いてみようかな。', '戻る時間を忘れないように、時計も見ておこう。'],
  ['下駄箱の前で、靴の向きをそろえておいたよ。', '帰るときは忘れ物がないか、ここで一度確認してる。', '同じ形の靴があっても、名前を見れば間違えないね。'],
  ['玄関からの風が入ると、廊下の空気が変わるね。', '落ちている紙があったら、近くの先生に渡そうかな。', 'みんなが通るところは、荷物を置かずに空けておこう。'],
] as const;

function pupil(area: AreaDef, high: boolean, index: number, x: number, y: number,
  welcome: boolean, facing: Facing = 'down'): void {
  const sprites = high ? ['hs-student', 'hs-student-girl'] : ['school-student-short', 'school-student-bob', 'school-student-tied'];
  area.interactions.push({
    id: `${area.id}-${welcome ? 'welcome' : 'hall'}-pupil-${index}`, kind: 'npc',
    name: welcome ? '新入生' : '廊下の生徒', x, y, facing, solid: true,
    sprite: sprites[index % sprites.length], eventKey: `${area.id}.${welcome ? 'welcome' : 'hall'}.${index}`,
    lines: [...(welcome ? high ? HIGH_WELCOME_LINES : WELCOME_LINES : EVERYDAY_LINES)[index]],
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
