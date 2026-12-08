import type { InteractionDef } from '../core/types';
import type { StoryPhase } from '../story/state';

export interface SchoolDialogueContext {
  stage: string;
  phase?: StoryPhase;
  stepId?: string;
  stepsDone?: readonly string[];
  schoolDay?: 'before-ceremony' | 'after-ceremony';
}

export type SchoolVisit = 'exam' | 'reception' | 'results' | 'prospective' | 'admitted' | 'entrance' | 'after-school' | 'class' | 'visit';

export function isBackgroundHighSchool(actor: InteractionDef): boolean {
  return actor.kind === 'npc' && [actor.id, actor.eventKey].some(value => /^(high-school-|school-preview-high-school-)/.test(value));
}

function isJuniorSchool(actor: InteractionDef): boolean {
  return actor.eventKey === 'school.teacher' || /^school-(classroom|staff-room|gym|corridor)/.test(actor.eventKey);
}

function isTeacher(actor: InteractionDef): boolean {
  return /teacher|principal|professor/.test(actor.sprite ?? '') || /先生/.test(actor.name);
}

export function backgroundSchoolName(actor: InteractionDef, visit: SchoolVisit): string | undefined {
  if (!isBackgroundHighSchool(actor) || !['exam', 'reception', 'results'].includes(visit)) return;
  const examRoom = actor.eventKey.startsWith('high-school-interior.');
  return isTeacher(actor) ? examRoom && visit === 'exam' ? '試験監督' : '入試係'
    : examRoom ? '受験生' : '高校の生徒';
}

/** Seat numbers keep classmates on their own topic, even after saving or changing rooms. */
function pupilIndex(actor: InteractionDef): number {
  const seat = actor.id.match(/-pupil-(\d+)$/)?.[1] ?? actor.eventKey.match(/\.pupil\.(\d+)$/)?.[1];
  if (seat) return Number(seat);
  let value = 0;
  for (const char of actor.id) value = (value * 31 + char.charCodeAt(0)) >>> 0;
  return value;
}

const PUPIL_TOPICS = [
  ['ノートは絵を入れてまとめる派なんだ。図があると覚えやすくて。', '文章だけで分からないときは、矢印を一本足してみるよ。', '色を増やしすぎると、どこが大事か分からなくなっちゃうね。'],
  ['本を選ぶとき、最初の一ページを読んでみるんだ。', '図書室の返却日を忘れないように、しおりに書いてる。', '読み終わったら、好きだった場面を誰かと話したいな。'],
  ['ボールを投げるときの足の向き、意外と大事なんだね。', '運動する前は、靴ひもがほどけてないか確かめてる。', 'うまくいった動きを、次もできるように覚えておきたいな。'],
  ['理科の図を見ると、実物はどうなってるんだろうって気になる。', '予想と違う結果が出たら、条件を一つずつ見直してみたい。', '小さな違いを見つけるのが、実験の面白いところだと思う。'],
  ['お昼の時間には、ゆっくり食べられるといいな。', '好きな食べ物の話って、人によって全然違って面白いね。', '苦手なものも、一口だけなら試してみようかな。'],
  ['係の仕事は、終わったらメモに印をつけてるよ。', '誰かと分担するときは、どこまでやるか先に決めたいな。', '見落としを教えてもらったら、次は忘れずにできそう。'],
  ['窓から見える木、季節によって色が変わるんだろうね。', '風の強い日は、プリントを飛ばさないようにしてる。', '教室の中から外を見ると、歩いているときと景色が違うね。'],
  ['漢字を覚えるときは、似ている字を横に並べてる。', '読めるけど書けない字って、意外とあるんだね。', '間違えたところだけ、短く練習し直すことにしてるよ。'],
  ['放送で話す人って、聞き取りやすい速さを考えてるんだね。', '伝えたいことを短くまとめる練習をしてみたいな。', '一度声に出してみると、長すぎる文に気づけるよ。'],
  ['かばんの中は、よく使う物を手前に入れてる。', 'プリントが折れないように、ファイルを一枚持ってきたよ。', '探し物がすぐ見つかると、ちょっと得した気分になるね。'],
  ['音楽を聴くと、つい同じところを口ずさんじゃう。', 'みんなで音を合わせるとき、ほかの音も聞いてみたいな。', '好きな曲を紹介するなら、どこが好きかも伝えたい。'],
  ['地図を見るのが好きなんだ。道がつながっているのが面白くて。', '目印を一つ覚えると、帰り道も分かりやすいね。', '初めての場所へ行くときは、少し時間に余裕を持つよ。'],
  ['絵の下書きは、薄い線から描くようにしてる。', '同じ物を見ても、人によって描き方が違うんだね。', '消しゴムを使う前に、少し離れて見てみようかな。'],
  ['英語は、短い言い方から声に出してみるつもり。', '知らない単語を全部一度に覚えるのは大変だね。', '通じたところを一つ増やせたら、次も話せそう。'],
  ['数学で別の解き方を見つけると、ちょっとうれしい。', '答えだけじゃなくて、途中の考え方も残しておくよ。', '分からないところは、どの行からか印をつけてる。'],
  ['植物に水をやるなら、土が乾いているか先に見ないとね。', '同じ鉢でも、窓との距離で日当たりが違うんだ。', '小さな葉が増えると、毎日見るのが楽しみになりそう。'],
  ['人前で話すのは緊張するけど、最初の一言は決めておこうかな。', '話を聞く側のときは、うなずいて反応するようにしてる。', '言い直してもいいと思うと、少し気が楽になるね。'],
  ['写真に残すなら、光の向きも気にしてみたいな。', '友達を撮るときは、先にいいか聞くようにしてる。', '同じ場所でも、見る向きで写真の印象が変わるね。'],
  ['短い休み時間にも、机の上だけは片付けようと思ってる。', '消しゴムが転がらないように、筆箱の横に置いてるんだ。', '次に使う物が分かると、準備も落ち着いてできるね。'],
  ['ものを作るとき、最初に小さな試作品を作ってみたい。', '使ってくれる人の話を聞くと、直す場所が見つかりそう。', '一度で完成しなくても、直す前の案は残しておこうかな。'],
  ['歴史の資料を見ると、当時の暮らしが気になるんだ。', '同じ出来事でも、立場が違うと見え方も変わるんだね。', '年号と一緒に、何が変わったかを覚えたいな。'],
  ['予定を立てるなら、休む時間も入れておきたい。', '大きな課題は、一回でやる分を小さく分けるつもり。', '終わらなかったら、計画を見直してまた続ければいいよね。'],
  ['掃除は端から順にやると、まだの場所が分かりやすいよ。', '机を動かすときは、隣の人にも声をかけようと思ってる。', '道具を戻す場所が決まっていると、次の人も使いやすいね。'],
  ['知らないことを聞ける友達ができたら、心強いな。', '自分が分かるところなら、ゆっくり説明してみたい。', '答えを急がず、一緒に考える時間もあっていいよね。'],
] as const;

const ENTRANCE_TOPICS = [
  ['席の名前を見つけたら、急に実感がわいてきたよ。', 'どんなクラスになるんだろう。隣の席の人にも挨拶してみよう。'],
  ['新しい筆箱、開けるたびにちょっとうれしくなる。', '今日もらうプリントは、折れないようにしまっておくよ。'],
  ['体育館へは、クラスごとに並んで行くんだって。', '教室に戻るときも迷わないように、通る道を見ておこう。'],
  ['名前を呼ばれたら、聞こえる声で返事できるかな。', '緊張するけど、みんなも同じ気持ちかもしれないね。'],
  ['入口に花が飾ってあったね。入学の日って感じがした。', '帰りに立て看板をもう一度見てみようかな。'],
  ['クラスの案内、同じ名前を二回探しちゃった。', '間違えずにこの教室へ来られて、ほっとしたよ。'],
  ['教室の窓から、校庭がどれくらい見えるか気になるな。', '学校の場所を、少しずつ覚えていきたいね。'],
  ['上履きに書いた名前、にじんでないか確かめてた。', '新しい靴だと、歩く感じも少し違うね。'],
  ['先生はどんな人なんだろう。自己紹介を聞くのが楽しみ。', '分からないことがあったら、ちゃんと質問したいな。'],
  ['新しい教科書、まだページがぴんとしてるね。', '家に帰ったら、名前を書くところを確かめておこう。'],
  ['このクラスで、何か一緒にできることが増えるといいな。', 'まずは近くの人の名前から覚えようと思ってる。'],
  ['学校へ来るまで、曲がる場所を何度も確認したよ。', '明日はもう少し落ち着いて来られるかな。'],
  ['掲示板の部活案内、まだ全部は読めてないんだ。', '今日は入学式の予定を先に確かめておこう。'],
  ['最初の挨拶って、短くても緊張するね。', '顔を見て話しかけてもらえると、少し安心する。'],
  ['机の横にかばんを置いたら、通路が狭くならないかな。', '並ぶときに困らないよう、足元を空けておくよ。'],
  ['新しいクラスの名簿、知らない名前がたくさんあった。', 'どんな話が好きなのか、少しずつ知れたらいいな。'],
  ['体育館で座る場所も、クラスごとに決まってるんだね。', '先生の話を聞いて、慌てずについていこう。'],
  ['入学の写真、家族に頼まれたけど少し照れるな。', '撮るときは、ほかの人の邪魔にならないところに立とう。'],
  ['配られた物をしまう場所だけ、先に決めてきたんだ。', '教室に忘れ物をしないように、帰る前に見るつもり。'],
  ['学校の中って、同じような扉がいくつもあるね。', '教室の札を見てから入ると安心だね。'],
  ['新しい時間割は、いつ配られるんだろう。', '今日は式の案内をちゃんと聞いておきたいな。'],
  ['玄関で知っている顔を見つけて、少し緊張がほぐれたよ。', 'このクラスでも、話せる人を増やしたいな。'],
  ['制服の袖、まだ着慣れない感じがする。', 'みんなで並ぶときは、前の人と少し間を空けようね。'],
  ['この教室で過ごす一年が、これから始まるんだね。', '入学の日のこと、あとで思い出せるように覚えておこう。'],
] as const;

const HIGH_PUPIL_TOPICS = [
  ['高校のレポートは、参考にした資料もメモしておこうと思ってる。', '本とウェブで説明が違ったら、どちらが何をもとに書いたのか確かめたい。', '集めるだけじゃなくて、自分が気になったことも一行残しておくよ。'],
  ['電車で読むなら、かばんから出しやすい本を選びたいな。', '乗り過ごさないように、降りる駅の少し前で読むのをやめてる。', '学校の図書室にも、通学中に読める本を探しに行こうかな。'],
  ['部活と帰りの電車の時刻を、手帳に一緒に書いておくつもり。', '練習が長くなる日は、家にも帰る時間を伝えておこう。', '無理のない予定なら、勉強とも続けていけそうだね。'],
  ['高校の理科室には、実験用の大きな机があるんだね。', '測った値は、あとで比べられるように単位も書いておきたい。', '予想と違ったときこそ、条件を見直すのが面白そう。'],
  ['お弁当は、かばんの中で傾かない場所に入れてるよ。', '好きなおかずの話って、家によって作り方が違って面白いね。', '空になった弁当箱を持って帰るのも、忘れないようにしないと。'],
  ['選択科目の案内を見て、自分で決めることが増えたなって思った。', '興味のある授業でも、どんな課題をするか先に知りたいな。', '迷ったら先生や先輩に、普段の様子を聞いてみようかな。'],
] as const;

const AFTER_TOPICS = [
  ['式が終わって、肩の力が少し抜けたよ。', '明日の持ち物は、家に帰ってもう一度見ておくつもり。'],
  ['体育館って、教室よりずっと声が響くんだね。', '先生の話を聞くとき、前を向いて座るのを意識してたよ。'],
  ['みんなと歩いたから、体育館への道を覚えられたよ。', '次は案内がなくても迷わず行けそう。'],
  ['校長先生の話、緊張しながら聞いてた。', '新しいことを一つずつ始められたらいいな。'],
  ['入学式の花、体育館にも飾ってあったね。', '教室へ戻る途中も、入口が明るく見えたよ。'],
  ['並ぶとき、隣の人と歩く速さを合わせてみたんだ。', '一人で歩くのと少し違って、クラスの一員なんだなって思った。'],
  ['体育館から戻ると、この教室が少し身近に感じるね。', '明日もまず自分の席を目印に来ようかな。'],
  ['式の間は静かにしていたから、今は少し話したくなった。', 'ここで好きなことの話ができる友達が増えるといいな。'],
  ['先生の声と顔、これで覚えられたと思う。', '困ったら相談していいって言ってもらえて安心したよ。'],
  ['配られたプリントを、帰る前にファイルへ入れておこう。', '明日の準備をしておけば、朝に慌てずにすみそう。'],
  ['入学式で学年のみんなが集まると、人数が多く感じたね。', 'ほかのクラスの人とも、どこかで話せるといいな。'],
  ['学校からの帰り道も、曲がる場所を見ながら歩くつもり。', '今日は家で、どんな教室だったか話してみよう。'],
  ['式が済んだら、部活の案内も気になってきた。', '見学できる日を確かめてから、行くところを考えようかな。'],
  ['初日は緊張したけど、誰かと一言話せると落ち着くね。', '明日は自分からも挨拶してみようかな。'],
  ['列に入る前に荷物をまとめておいてよかった。', '帰る前にも、机のまわりを確かめておくよ。'],
  ['同じクラスの顔を、少しずつ覚えられそう。', '名前を間違えたら、遠慮なく教えてね。'],
  ['体育館では前の人と間を空けて座れたよ。', '帰りも押し合わずに、ゆっくり出ようね。'],
  ['式の看板の前は、写真を撮る人が集まりそうだね。', '通る人のために、入口の前は空けておこう。'],
  ['今日は受け取った物が多いから、忘れ物をしないようにするよ。', '家に着いたら、机の上で一度並べてみようかな。'],
  ['教室の札と廊下の目印が、行きより分かるようになった。', '明日は玄関からここまで、自分で覚えた道を歩いてみるよ。'],
  ['最初の一日が終わると、明日の授業が気になってくるね。', '持ち物は配られた案内を見て準備しておこう。'],
  ['違うクラスになった知り合いにも、あとで挨拶してみようかな。', 'このクラスのことも、少し話せるようになったよ。'],
  ['制服のままでずっと座っていたら、ちょっと肩がこった。', '帰ったら着替えて、ゆっくりしようと思う。'],
  ['入学の日のこと、家で短く日記に書いてみようかな。', '一年後に読んだら、どんな気持ちになるんだろうね。'],
] as const;

const SPECIAL_FOLLOWUPS: Readonly<Record<string, readonly string[]>> = {
  'high-school.career.guide': ['資料は進学と就職に分けています。興味のある方から手に取ってください。', '面談で聞きたいことがまとまらなくても、メモを一つ持ってきてもらえれば一緒に整理できます。'],
  'high-school.health.teacher': ['体調が気になるときは、我慢せずに相談してくださいね。', '休んでいる人がいるので、保健室では小さな声でお願いします。'],
  'high-school.library.committee': ['探している本が見つからなければ、棚の番号から一緒に見てみよう。', '一人で読む席と、相談する机を使い分けられるよ。'],
  'high-school.science.teacher': ['実験を始める前に、使う器具と手順を確認しよう。', '片付けるときも、薬品と器具を置く場所を間違えないようにね。'],
  'high-school.computer.helper': ['作品はこまめに保存しておくと、直す前の案とも比べられるよ。', '共用のパソコンを使い終えたら、ログアウトも忘れずにね。'],
  'high-school.art.student': ['絵の具を混ぜる前に、小さな紙で色を試してるんだ。', '大きな作品は机の端から落ちない位置に置いているよ。'],
  'high-school.music.student': ['音を出す前に、隣の人の譜面も準備できたか見てる。', '楽器を運ぶときは、ケースを通路に置かないようにしようね。'],
  'high-school.activities.student': ['冊子のページ順を、机に広げて確かめているんだ。', '原稿を読んでもらうと、自分では気づかなかった直し方が見つかるね。'],
};

/** 朝や昼休みの話は、放課後の場面では合わない。 */
const AFTER_SCHOOL_MISFIT = /今朝|朝の|お昼|昼休み|次の授業/;

/** 入学して最初の週の話は、部活を決めたあとの中学生活には合わない。 */
const FIRST_WEEK_MISFIT = /どの教室から見て回る|最初は何をするんだろう|どの階段が近い|新しい上履き|体育館まで行ってみた/;

function distinct(lines: readonly string[]): string[] { return [...new Set(lines)]; }

function hallAfter(actor: InteractionDef, high: boolean): readonly string[] {
  if (isTeacher(actor)) return ['式は無事に終わりました。教室で帰りの案内を確かめてくださいね。', '下駄箱では取り違えのないよう、靴の名前を見てください。', '帰る前に忘れ物がないか、かばんの中も確認しましょう。'];
  const index = pupilIndex(actor);
  return [...AFTER_TOPICS[index % AFTER_TOPICS.length], high
    ? '帰りの電車の時刻は、駅に着いたら確認してみよう。'
    : '家に帰ったら、中学校の教室のことを話したいな。'];
}

function outdoorWelcomeDialogue(actor: InteractionDef, after: boolean): readonly string[] {
  if (!after) return actor.lines;
  if (actor.name === '保護者') return actor.id.endsWith('-5')
    ? ['いい入学式だったね。子どもの新しい学校生活が楽しみだわ。',
      '家に帰ったら、明日の持ち物を子どもと一緒に確認しようと思っているの。', '式の看板の前は人が集まるから、通る人のために場所を空けておこうね。']
    : ['入学式、無事に終わったね。帰る前に、子どもと花のそばで記念写真を撮るつもりなんだ。',
      'どんな教室だったか、帰り道で聞いてみようかな。', '配られた物は、家に帰ってから子どもと一緒に見てみるつもり。'];
  if (isTeacher(actor)) return ['入学式、お疲れさまでした。帰りの案内は教室で確かめてください。',
    '正門の前では立ち止まりすぎず、道路に出るときは周りを確認してくださいね。',
    '忘れ物や分からないことがあれば、帰る前に声をかけてください。'];
  const index = Number(actor.id.match(/-person-(\d+)$/)?.[1] ?? 0);
  return [
    ['式が終わって、少しほっとしたよ。明日は自分で教室まで行けそう。',
      '帰ったら、家の人に校長先生の話やクラスのことを話してみようかな。', '今日は配られた物が多いから、忘れ物がないか確かめて帰ろう。'],
    ['入学式の写真、花のそばで撮ってもらうつもりなんだ。',
      '家に帰ったら、明日の持ち物をプリントで確認しておくよ。', '入学の日のこと、あとで思い出せるように覚えておきたいな。'],
    ['校長先生の話、緊張しながら聞いてた。新しいことを一つずつ始めたいな。',
      '教室から玄関までの道、行きより覚えられた気がする。', '帰り道で知っている人に会ったら、今日のクラスのことを話したいな。'],
  ][index % 3];
}

export function schoolBackgroundDialogue(actor: InteractionDef, areaId: string, context: SchoolDialogueContext,
  visit: SchoolVisit): readonly string[] | undefined {
  // Outdoor parents and guides have their own role; a school prefix does not make them classmates.
  if (actor.kind === 'npc' && /^(school|high-school)-outdoor-welcome-person-\d+$/.test(actor.id)) {
    return outdoorWelcomeDialogue(actor, context.schoolDay === 'after-ceremony');
  }
  const high = isBackgroundHighSchool(actor), junior = isJuniorSchool(actor);
  if (!high && !junior) return;
  const teacher = isTeacher(actor), principal = actor.eventKey.endsWith('.principal');
  const examRoom = areaId === 'high-school-interior';
  if (high && ['exam', 'reception', 'results'].includes(visit)) {
    if (visit === 'exam') return teacher
      ? examRoom ? ['受験番号と座席を確認してください。', '筆記用具を用意して、試験の指示を待ちましょう。', '試験室では静かにお願いします。']
        : ['入試の受付は玄関の案内をご確認ください。', '試験会場の近くでは静かにお願いします。', '試験室の場所が分からない方は係員にお尋ねください。']
      : examRoom ? ['受験番号、間違えないようにもう一度確認しよう。', '少し緊張するね。始まるまでは静かにしておこう。', '筆記用具を確認したら、あとは落ち着いて待とう。']
        : ['今日は入試の日だから、試験室の近くでは静かにしよう。', '受験の案内は玄関の掲示に出ているよ。', '会場が分からなければ入試係に聞いてみてね。'];
    if (visit === 'reception') return teacher
      ? ['受験票をお手元にご用意ください。', '受付の案内に従って試験室へお進みください。', '場所が分からない方は入試係にお尋ねください。']
      : ['受験の案内は玄関の掲示を確認してね。', '集合場所をもう一度見ておこう。', '入試のことなら近くの先生に聞いてみるといいよ。'];
    return teacher ? ['試験結果は学校からの案内をご確認ください。', '入学手続きの詳細は案内に記載されています。', 'お帰りの際は玄関をご利用ください。']
      : ['試験、お疲れさま。少し気持ちが落ち着いてきたよ。', '結果が出るまでは、学校からの案内を待とうと思う。', '帰り道で忘れ物がないか確認しておこう。'];
  }
  const entrance = high ? visit === 'entrance' : context.stage === 'junior-high' &&
    (context.stepId === 'story.jh.entrance' || context.schoolDay !== undefined);
  const ownSchool = high ? context.stage === 'high-school' && visit !== 'visit'
    : context.stage === 'junior-high' && context.phase !== 'finished';
  if (junior && teacher && context.stage === 'prologue') return ['もうすぐ入学ですね。分からないことがあれば聞いてください。', '学校の場所や通学路は確認できましたか？', '入学の案内も確認しておいてくださいね。'];
  if (!ownSchool && !entrance) return principal
    ? ['こんにちは。学校へようこそ。', 'ご用のある方は職員室へお越しください。', '校内では案内に従ってくださいね。']
    : teacher ? ['こんにちは。ご用件があればお聞かせください。', '見学については職員室でお尋ねください。', '校内を移動するときは案内に従ってくださいね。']
      : ['こんにちは。学校に用事があるんですか？', '玄関に教室の案内が出ていますよ。', '学校のことなら先生に聞くと詳しいと思います。'];
  if (entrance) {
    const after = context.schoolDay === 'after-ceremony';
    if (/\.welcome\.|\.hall\./.test(actor.eventKey)) return after ? hallAfter(actor, high) : actor.lines;
    const special = SPECIAL_FOLLOWUPS[actor.eventKey];
    if (special) return distinct([...actor.lines, ...special]);
    if (principal) return after
      ? ['新しい学校での一日はいかがでしたか。', '明日からも、一つずつ経験を重ねていきましょう。', '気をつけてお帰りください。']
      : ['入学おめでとうございます。クラスごとの席を確認してください。', 'まもなく式が始まります。落ち着いて座って待ちましょう。', '新しい学校生活を楽しみにしてください。'];
    if (teacher) return after
      ? ['入学式、お疲れさまでした。明日の持ち物は配った案内で確認してください。', '教室へ戻ったら、忘れ物がないか確かめましょう。', '新しいクラスで、少しずつ顔と名前を覚えていこうね。']
      : areaId.includes('gym') ? ['1年生はクラスごとの列へどうぞ。', '前の人を押さず、席の間をゆっくり進んでください。', '式の間は前を向いて、話を聞きましょう。']
        : ['入学おめでとう。新しい学校生活を始めようね。', '教室では自分の席を確認して待っていてください。', 'クラスのみんながそろったら、先生と体育館へ向かいます。'];
    if (/-classroom-[23]-/.test(areaId)) return [
      after ? '入学式、お疲れさま。新しい教室はもう覚えた？' : '新入生かな？ 入学おめでとう！',
      ...actor.lines, '分からない場所があれば、教室の札や玄関の案内を一緒に見ようか。'];
    const topic = (after ? AFTER_TOPICS : ENTRANCE_TOPICS)[pupilIndex(actor) % ENTRANCE_TOPICS.length];
    return high && pupilIndex(actor) % ENTRANCE_TOPICS.length === 0
      ? [after ? '高校の入学式が終わったね。帰りの電車も一緒だったら話そう。' : '高校までの電車、降りる駅を何度も確かめちゃった。', ...topic]
      : topic;
  }
  // After school, a remark about this morning or lunch break no longer fits the scene.
  // Once the club step is behind the player, the first-week remarks no longer fit either.
  const lateJunior = junior && context.stage === 'junior-high' && !!context.stepsDone?.includes('story.jh.club');
  const misfit = visit === 'after-school' ? AFTER_SCHOOL_MISFIT : lateJunior ? FIRST_WEEK_MISFIT : undefined;
  const ownLines = misfit ? actor.lines.filter(line => !misfit.test(line)) : actor.lines;
  if (principal) return ['体育館を使うときは、用具を大切に扱ってくださいね。', 'みんなが気持ちよく使えるように、片付けにも協力してね。', 'けがをしないよう、周りを確認して活動しましょう。'];
  const special = SPECIAL_FOLLOWUPS[actor.eventKey];
  if (special) return distinct([...ownLines, ...special]);
  if (/\.hall\./.test(actor.eventKey) && ownLines.length) return ownLines;
  if (actor.eventKey.includes('staff-room')) return distinct([...ownLines,
    '提出先が分からないプリントは、ここで一緒に確認できますよ。', '相談したい先生がいなければ、戻る時間を聞いておきますね。']);
  if (actor.eventKey === 'school.teacher') {
    if (context.stepId === 'story.jh.club' && context.stepsDone?.includes('story.jh.entrance')) return [
      '部活は見学してから決めていいんだよ。興味のある活動はあるかな？', '自分に合う過ごし方を見つけてね。', '部活について分からないことがあったら聞いてね。'];
    if (context.stepId?.startsWith('story.jh.admissions.') || context.stepId === 'story.jh.career') return [
      '進路のことで迷っていたら相談してね。', '受験の準備で分からないところは、一緒に確認しよう。', '気になる学校の案内を調べてみよう。'];
  }
  if (teacher) return distinct([...ownLines,
    areaId.includes('gym') ? '動く前に、周りの人との間隔を確認しましょう。' : '分からなかったところを一つ持ってきてくれれば、一緒に考えられるよ。',
    areaId.includes('gym') ? '使った用具は、決まった場所へ片付けてください。' : '提出する前には、名前と書き忘れがないか確かめてね。']);
  const index = pupilIndex(actor) % PUPIL_TOPICS.length;
  const topics = high && index < HIGH_PUPIL_TOPICS.length ? HIGH_PUPIL_TOPICS[index] : PUPIL_TOPICS[index];
  // Authored classroom/role remarks survive; seated classmates each keep a whole topic of their own.
  return actor.eventKey.includes('.pupil.') ? distinct([...topics, ...ownLines])
    : distinct([...ownLines, topics[1], topics[2]]);
}
