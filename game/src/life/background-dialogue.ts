import type { InteractionDef } from '../core/types';
import { schoolBackgroundDialogue, type SchoolDialogueContext as Context, type SchoolVisit } from './school-dialogue';
export { backgroundSchoolName, isBackgroundHighSchool } from './school-dialogue';

const CUSTOMER_LINES: Readonly<Record<string, readonly string[]>> = {
  'customer.konbini.after-school': ['飲み物の種類が多くて迷うな。', 'おにぎりにするか、パンにするか考えてるんだ。', '買うものを決めてからレジに行こうっと。', '新しい味のお菓子があると、つい見ちゃうんだ。'],
  'customer.greengrocer.dinner': ['野菜を見ていると献立の候補が増えるね。', '果物は食べる分だけ選ぶようにしてるんだ。', '重いものは袋の下に入れると持ち帰りやすいよ。', '何を作るか考えながら買い物するのも楽しいね。'],
  'optional.bookstore.friend': ['本の表紙を見ているだけでも楽しいね。', '普段読まないジャンルも手に取ってみようかな。', '気になる本を見つけると、ついあらすじまで読んじゃう。', '読み終えた本の感想を残すのも面白いよ。'],
  'customer.candy.snack': ['どれを買おうかな。小さいお菓子ならいくつか選べそう！', 'すっぱいのと甘いの、両方食べたいな。', 'このパッケージ、見てるだけでも楽しいね。', 'おこづかいを使い切らないように計算してるんだ。'],
  'customer.bakery.bread': ['パン屋さんの香りっていいよね。', '食事に合わせて、甘くないパンも選ぼうかな。', 'どれもおいしそうだから、少し迷ってるの。', '家に帰ったら温め直して食べようかな。'],
  'customer.cafe.reader': ['本を読むときは、静かな席が落ち着くのよ。', '一度に読み切らず、少しずつ楽しむのが好きなの。', '飲み物を片手にページをめくる時間っていいものね。', 'このしおり、ずっと使っているの。'],
  'optional.cafe.friend': ['落ち着いた場所で話すのもいいね。', '飲み物を選ぶとき、いつも少し迷うんだ。', 'たまには何もしない時間も大切だよね。', '窓から外を眺めていると気分が変わるな。'],
  'customer.pharmacy.care': ['日用品は残りを確認してから買いに来るんだ。', '似た商品があるから、用途をよく確かめないとね。', '必要なものをリストにしておくと便利だよ。', '分からないことは店員さんに聞くようにしてるんだ。'],
};

const CLERK_LINES: Readonly<Record<string, readonly string[]>> = {
  konbini: ['いらっしゃいませ。お探しの商品はございますか？', 'お飲み物やお菓子、文房具もございます。', 'ご購入の商品が決まりましたらレジへどうぞ。'],
  greengrocer: ['いらっしゃい。野菜や果物を見ていってね。', '料理に合う野菜を探しているなら相談に乗るよ。', '持ち帰りやすいように袋に入れるね。'],
  bookstore: ['いらっしゃいませ。お探しの本があればお声がけください。', '読みたいジャンルが決まっていなければ、棚をご覧ください。', '本が決まりましたらレジまでお持ちください。'],
  candy: ['いらっしゃい。好きなお菓子をゆっくり選んでいきな。', '小さなお菓子もいろいろあるよ。', 'お会計の前に、値段を確かめておくといいぞ。'],
  bakery: ['いらっしゃいませ。いろいろな種類のパンをご用意しています。', '甘いパンと食事向けのパンがございます。', '選んだパンはレジへお持ちください。'],
  cafe: ['いらっしゃいませ。メニューをご覧ください。', '飲み物や軽食の種類については、お気軽にお尋ねください。', 'ご注文がお決まりでしたらお知らせください。'],
  pharmacy: ['いらっしゃいませ。お探しの日用品はございますか？', '商品の用途が分からないときは、遠慮なくお尋ねください。', 'お薬については薬剤師にご相談ください。'],
};

export function backgroundDialogue(actor: InteractionDef, areaId: string, context: Context, visit: SchoolVisit): readonly string[] | undefined {
  if (actor.kind !== 'npc') return;
  const school = schoolBackgroundDialogue(actor, areaId, context, visit);
  if (school) return school;
  const customer = CUSTOMER_LINES[actor.eventKey];
  if (customer) return customer;
  if (actor.eventKey === 'station.staff' || actor.eventKey === 'neighbor.station.staff') {
    return [...actor.lines, '行き先や乗り場が分からないときは、案内表示をご確認ください。', '改札を通る前に、切符やICカードのご準備をお願いします。'];
  }
  const shop = actor.eventKey.match(/^shopping\.(\w+)(?:\.clerk)?$/)?.[1];
  if (shop && CLERK_LINES[shop]) return CLERK_LINES[shop];
  switch (actor.eventKey) {
    case 'shopping.office-cafeteria.clerk': return ['いらっしゃいませ。定食・カレー・うどんをご用意しています。', '食券の代わりに、このカウンターでお会計をお願いします。', 'お食事はテーブルでどうぞ。食器は返却口へお戻しください。'];
    case 'neighborhood.cat': return ['にゃあ。', '前足で顔を洗っている。', '耳をぴくりと動かした。', 'ゆっくりまばたきをした。', 'しっぽを丸めて座っている。'];
    case 'school.guard': return context.stage === 'prologue' || context.stage === 'junior-high'
      ? ['道路を渡るときは、左右をよく確認しようね。', '歩くときは車や自転車に気をつけてね。', '信号のあるところで安全に渡ろう。', '急いでいるときこそ、周りをよく見ようね。']
      : ['こんにちは。気をつけてお通りくださいね。', '車や自転車が通りますから、歩道を使ってください。', 'この辺りは通学する子もいるので、譲り合っていきましょう。'];
    case 'neighbor.friend': return ['駅を利用すれば、向こうの町にも行けるよ。', 'この辺りを歩くなら、大通りの案内が目印になるよ。', '買い物なら、町のお店をのぞいてみるのもいいね。', '住宅街のほうは静かな道が多いよ。'];
  }
  // Keep editor-added dialogue verbatim unless it is a supported location/role.
  if (actor.lines.length > 1 && areaId) return actor.lines;
}
