import type { InteractionDef } from '../core/types';
import type { StoryPhase } from '../story/state';

interface Context {
  stage: string;
  phase?: StoryPhase;
  stepId?: string;
  stepsDone?: readonly string[];
}

type SchoolVisit = 'exam' | 'reception' | 'results' | 'prospective' | 'admitted' | 'entrance' | 'after-school' | 'class' | 'visit';

export function isBackgroundHighSchool(actor: InteractionDef): boolean {
  return actor.kind === 'npc' && [actor.id, actor.eventKey].some(value => /^(high-school-|school-preview-high-school-)/.test(value));
}

function isSchoolTeacher(actor: InteractionDef): boolean {
  return /teacher|principal|professor/.test(actor.sprite ?? '') || /先生/.test(actor.name);
}

function isBackgroundJuniorSchool(actor: InteractionDef): boolean {
  return actor.eventKey === 'school.teacher' || /^school-(classroom|staff-room|gym)/.test(actor.eventKey);
}

export function backgroundSchoolName(actor: InteractionDef, visit: SchoolVisit): string | undefined {
  if (!isBackgroundHighSchool(actor)) return;
  if (!['exam', 'reception', 'results'].includes(visit)) return;
  const examRoom = actor.eventKey.startsWith('high-school-interior.');
  if (isSchoolTeacher(actor)) return examRoom && visit === 'exam' ? '試験監督' : '入試係';
  return examRoom ? '受験生' : '高校の生徒';
}

// Give pupils different starting topics, without randomising event-critical guidance.
function personalOrder(actor: InteractionDef, lines: readonly string[]): string[] {
  let offset = 0;
  for (const char of actor.id) offset = (offset * 31 + char.charCodeAt(0)) % lines.length;
  return [...lines.slice(offset), ...lines.slice(0, offset)];
}

const JUNIOR_TOPICS = [
  'ノートの余白に、あとで見直したいところを書いてるんだ。',
  '図書室で借りた本、続きが気になるなあ。',
  '体育で使う上履き、ちゃんと名前を書いておこう。',
  '理科の実験って、結果が予想と違うこともあるから面白いよね。',
  '給食の献立を見て、好きなものの日に印をつけてるんだ。',
  '係の仕事、忘れないようにメモしてるよ。',
  '窓際の席って、黒板とは違う景色が見えていいな。',
  '漢字を覚えるとき、声に出すと覚えやすい気がする。',
  '委員会って、教室以外の人とも知り合えるんだね。',
  '教科書が重くならないように、持ち物を整理してるんだ。',
] as const;

const HIGH_TOPICS = [
  'レポートの資料をまとめるのに、付箋を使うようにしたんだ。',
  '駅から学校まで歩く道、何通りかあるよね。',
  '図書室に、普段は読まない分野の本もあるから面白いよ。',
  '数学の解き方って、人によって結構違うんだね。',
  'お弁当のおかず、何を入れるかいつも迷うな。',
  '授業のノート、見返しやすいように書き方を工夫してるよ。',
  '部活動の紹介を読むと、知らなかった活動もあるね。',
  '進路って、興味のあることから考えると少し絞れる気がする。',
  '自習するとき、短い目標を決めてから始めるようにしてる。',
  '学校の写真を撮るなら、他の人が写らないように気をつけたいね。',
] as const;

function schoolBackground(actor: InteractionDef, context: Context, visit: SchoolVisit): readonly string[] | undefined {
  const high = isBackgroundHighSchool(actor), junior = isBackgroundJuniorSchool(actor);
  if (!high && !junior) return;
  const teacher = isSchoolTeacher(actor);
  const staffRoom = actor.eventKey.includes('staff-room');
  const principal = actor.eventKey.endsWith('.principal');
  if (high && ['exam', 'reception', 'results'].includes(visit)) {
    const examRoom = actor.eventKey.startsWith('high-school-interior.');
    if (visit === 'exam') {
      if (!examRoom) return teacher
        ? ['入試の受付は玄関の案内をご確認ください。', '試験会場の近くでは静かにお願いします。', '試験室の場所が分からない方は係員にお尋ねください。']
        : personalOrder(actor, ['試験を受けに来たの？ 会場の案内は玄関に出ているよ。', '今日は入試の日だから、試験室の近くでは静かにしよう。', '受験の案内は先生に聞くと分かるよ。']);
      return teacher
        ? ['受験番号と座席を確認してください。', '筆記用具を用意して、試験の指示を待ちましょう。', '試験室では静かにお願いします。']
        : personalOrder(actor, ['受験番号、間違えないようにもう一度確認しよう。', '少し緊張するね。始まるまでは静かにしておこう。', '筆記用具を確認したら、あとは落ち着いて待とう。']);
    }
    if (!examRoom && !teacher) return personalOrder(actor, [
      '受験の案内は玄関の掲示を確認してね。', '入試のことなら近くの先生に聞いてみるといいよ。', '帰りは玄関から駅に向かえるよ。']);
    if (visit === 'reception') return teacher
      ? ['受験票をお手元にご用意ください。', '受付の案内に従って試験室へお進みください。', '場所が分からない方は入試係にお尋ねください。']
      : personalOrder(actor, ['受験票はすぐ出せるところに入れておこう。', '受付の案内を確認してから移動しよう。', '集合場所、もう一度確認しておこうかな。']);
    return teacher
      ? ['試験結果は学校からの案内をご確認ください。', '入学手続きの詳細は案内に記載されています。', 'お帰りの際は玄関をご利用ください。']
      : personalOrder(actor, ['試験、お疲れさま。少し気持ちが落ち着いてきたよ。', '結果が出るまでは、学校からの案内を待とうと思う。', '帰り道で忘れ物がないか確認しておこう。']);
  }

  const entrance = high ? visit === 'entrance' : context.stage === 'junior-high' && context.stepId === 'story.jh.entrance';
  const ownSchool = high ? context.stage === 'high-school' && visit !== 'visit'
    : context.stage === 'junior-high' && context.phase !== 'finished';
  if (junior && teacher && context.stage === 'prologue') return [
    'もうすぐ入学ですね。分からないことがあれば聞いてください。', '学校の場所や通学路は確認できましたか？', '入学の案内も確認しておいてくださいね。'];
  if (entrance) {
    if (actor.id.includes('-welcome-')) return actor.lines;
    if (principal) return ['入学おめでとうございます。クラスごとの席を確認してください。', '困ったときは近くの先生に声をかけてくださいね。', '新しい学校生活を楽しみにしてください。'];
    if (teacher) return ['入学おめでとう。新しい学校生活を始めようね。', 'クラスと集合場所は昇降口の掲示を確認してね。', '校舎の場所が分からなければ、遠慮なく聞いてください。'];
    // Upperclassmen need not pretend to be new entrants.
    if (/-classroom-[23]-/.test(actor.eventKey)) return personalOrder(actor, ['新入生かな？ 入学おめでとう！', '教室の場所は昇降口の案内で確認できるよ。', '困ったら近くの先生に聞くといいよ。']);
    return personalOrder(actor, ['新しい学校、ちょっと緊張するね。', '自分のクラス、間違えないように確認しよう。', 'これからどんな学校生活になるのかな。', '校舎の場所、少しずつ覚えていきたいな。']);
  }
  if (!ownSchool) {
    if (principal) return ['こんにちは。学校へようこそ。', 'ご用のある方は職員室へお越しください。', '校内では案内に従ってくださいね。'];
    if (teacher) return ['こんにちは。ご用件があればお聞かせください。', '見学については職員室でお尋ねください。', '校内を移動するときは案内に従ってくださいね。'];
    return personalOrder(actor, ['こんにちは。学校に用事があるんですか？', '玄関に教室の案内が出ていますよ。', '初めて来ると階段の場所が分かりにくいですよね。', '学校のことなら先生に聞くと詳しいと思います。']);
  }
  if (actor.eventKey === 'school.teacher') {
    if (context.stepId === 'story.jh.club' && context.stepsDone?.includes('story.jh.entrance')) return [
      '部活は見学してから決めていいんだよ。興味のある活動はあるかな？', '自分に合う過ごし方を見つけてね。', '部活について分からないことがあったら聞いてね。'];
    if (context.stepId?.startsWith('story.jh.admissions.') || context.stepId === 'story.jh.career') return [
      '進路のことで迷っていたら相談してね。', '受験の準備で分からないところは、一緒に確認しよう。', '気になる学校の案内を調べてみよう。'];
  }
  if (principal) return ['体育館を使うときは、用具を大切に扱ってくださいね。', 'みんなが気持ちよく使えるように、片付けにも協力してね。', 'けがをしないよう、周りを確認して活動しましょう。'];
  if (staffRoom) return ['何か相談があれば、担当の先生に声をかけてね。', '提出物は名前を書いてから持ってきてください。', '困っていることがあれば、一人で抱え込まなくていいよ。'];
  if (teacher) return ['分からないところは、質問できるように印をつけておこう。', '提出物の名前と締切は確認しておいてね。', '教室を使ったら、机や椅子を元の位置に戻そう。', '自分に合う勉強の仕方を少しずつ見つけていこうね。'];
  return personalOrder(actor, high ? HIGH_TOPICS : JUNIOR_TOPICS);
}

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
  const school = schoolBackground(actor, context, visit);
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
