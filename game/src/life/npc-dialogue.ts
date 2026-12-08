import type { InteractionDef } from '../core/types';
import type { LifeState } from '../events/life-state';
import { JH_ADMISSIONS, JH_COURSES, jhEnrollmentFlag } from '../story/experience/jh-admissions';
import type { StoryPhase } from '../story/state';
import { relationshipMeetsLevel } from './checks';
import { backgroundDialogue, backgroundSchoolName, isBackgroundHighSchool } from './background-dialogue';
import { highSchoolTeacherName, isHighSchoolHomeroomTeacher } from '../story/experience/school-teacher';

interface DialogueContext {
  stage: string;
  phase?: StoryPhase;
  stepId?: string;
  stepsDone: readonly string[];
  choices?: Readonly<Record<string, string>>;
  schoolDay?: 'before-ceremony' | 'after-ceremony';
  life: LifeState;
}

const AOI = 'school.junior-high.classmate';
const HARU = 'town.park.friend';

const EXAM_STEPS: readonly string[] = [JH_ADMISSIONS.exam, JH_ADMISSIONS.retryExam];
const SCHOOL_ACTORS = ['school.high.friend', 'school.high.club', 'school.high.teacher'];
const SCHOOL_SIGNS = ['campus.high-school.sign', 'high-school.main.notice'];

/** Aoi is an acquaintance once the player has talked with her at length or shared the gift event. */
function knowsAoi(life: LifeState): boolean {
  return life.experienced('story.jh.gift') || relationshipMeetsLevel(life.relationship(AOI), 'familiar');
}

function schoolVisit(context: DialogueContext) {
  const { stage, phase, stepId, stepsDone } = context;
  if (phase === 'finished' || stage === 'work' || stage === 'employment' || stage === 'later' || stage === 'university' || stage === 'vocational') return 'visit';
  if (stage !== 'high-school') {
    if (phase === 'milestone') return 'admitted';
    if (stepId && (EXAM_STEPS.includes(stepId) || stepId === JH_ADMISSIONS.legacyExam)) return 'exam';
    if (stepId === JH_ADMISSIONS.reception) return 'reception';
    if (stepsDone.includes(JH_ADMISSIONS.legacyExam)) return 'admitted';
    // Once the enrolment procedure is done the result is known; do not talk as if it were pending.
    if (stepsDone.some(id => EXAM_STEPS.includes(id))) return JH_COURSES.some(course => context.life.flag(jhEnrollmentFlag(course.id))) ? 'admitted' : 'results';
    return 'prospective';
  }
  if (stepId === 'story.hs.entrance' || stepId?.startsWith('story.hs.arrival.')) return 'entrance';
  if (stepId === 'story.hs.festival' || stepId === 'story.hs.festival-materials') return 'festival-prep';
  if (stepId?.startsWith('story.hs.club-')) return 'after-school';
  return 'class';
}

export function schoolConversationName(actor: InteractionDef, context: DialogueContext): string | undefined {
  if (actor.kind !== 'npc') return;
  if (actor.eventKey === 'school.classmate' && context.stage !== 'junior-high' && context.stage !== 'prologue') return '中学校の生徒';
  if (context.stage === 'vocational') {
    if (actor.eventKey === 'school.university.teacher') return '実習の先生';
    if (actor.eventKey === 'school.university.friend') return '実習仲間';
    if (actor.eventKey === 'school.university.circle') return '専門学校の生徒';
  }
  const visit = schoolVisit(context);
  if ((context.stage === 'high-school' || visit === 'visit') && isHighSchoolHomeroomTeacher(actor)) {
    const name = highSchoolTeacherName(context.life);
    if (name) return name;
  }
  if (!SCHOOL_ACTORS.includes(actor.eventKey)) return backgroundSchoolName(actor, visit === 'festival-prep' ? 'class' : visit);
  if (actor.eventKey === 'school.high.teacher') {
    if (visit === 'exam') return '試験監督';
    if (visit === 'reception' || visit === 'results') return '入試受付';
    return;
  }
  if (visit === 'exam' || visit === 'reception' || visit === 'results') return '受験生';
  if (visit === 'prospective' || visit === 'admitted') return '見学に来た生徒';
  if (visit === 'visit') return '高校の生徒';
}

function schoolLines(actor: InteractionDef, context: DialogueContext): readonly string[] | undefined {
  if (!SCHOOL_ACTORS.includes(actor.eventKey) && !SCHOOL_SIGNS.includes(actor.eventKey)) return;
  const visit = schoolVisit(context);
  if (actor.kind === 'sign') {
    // Keep the map's outdoor entrance guidance alongside the visit-specific notice.
    const guidance = (line: string): string[] => [
      actor.eventKey === 'campus.high-school.sign'
        ? `${actor.lines[0] ?? 'みなと高校。正面の入口から入れる。'} ${line}`
        : line,
    ];
    if (visit === 'exam' || visit === 'reception') return guidance('受験で来た方は、玄関の案内を見て受付へ。試験室では自分の受験番号の席に座ってください。');
    if (visit === 'results' || visit === 'admitted') return guidance('合格発表と入学手続きは、学校から届いた案内をご確認ください。');
    if (actor.eventKey === 'high-school.main.notice') return ['今週の時間割と、部活動の連絡が貼ってある。'];
    return guidance('来校した方は、玄関の掲示をご覧ください。');
  }
  if (actor.eventKey === 'school.high.teacher') {
    switch (visit) {
      case 'exam': return ['受験番号を確認して指定の席へ。筆記用具を机の上に出して待ってください。'];
      case 'reception': return ['受験票を確認します。まだ受付をしていない方はこちらへどうぞ。'];
      case 'results': return ['結果は学校からの案内で確認できます。手続きについて分からないことがあれば聞いてください。'];
      case 'prospective': return ['学校見学ですか？ 授業や部活動について知りたいことがあれば、気軽に聞いてください。'];
      case 'admitted': return ['春になったら、玄関にクラスの案内を掲示するよ。入学の書類に抜けがないか見ておこう。'];
      case 'entrance': return context.schoolDay === 'after-ceremony'
        ? ['入学式、お疲れさまでした。明日の持ち物をプリントで確認しておこう。', '帰る前に、机のまわりに忘れ物がないか見てくださいね。']
        : ['入学おめでとう。自分の席を確認したら、教室で待っていてね。', 'ホームルームのあと、クラスのみんなで体育館へ向かいます。'];
      case 'visit': return ['ようこそ。授業や行事の場所を知りたいときは、玄関の案内を見てください。'];
      case 'festival-prep': return ['文化祭の準備は順調かな？ 必要なものがあったら相談してね。', '準備はみんなで分担して、無理のないようにね。'];
      case 'after-school': return ['部活動で困ったことがあったら、顧問の先生にも相談してね。', '学校での生活には慣れたかな？ 何かあったら声をかけてね。'];
      default: return ['学校生活で困っていることはないかな？ いつでも相談してね。', '授業で分からないところがあったら、遠慮せずに質問してね。'];
    }
  }
  switch (visit) {
    case 'prospective': return ['私もこの学校に興味があって見に来たんだ。どのコースを見てる？', '家からどれくらいかかるか、駅から歩いてみたよ。'];
    case 'reception': return ['ここが受付だって。受験票、もう出しやすいところに入れた？', '集合時刻を何度も見直しちゃった。もうすぐだね。'];
    case 'exam': return ['受験番号の席は確認した？ 始まるまでは静かに待とう。', '鉛筆をもう一本用意しておこう。あとで慌てずに済みそう。'];
    case 'results': return ['試験、お疲れさま。駅までの道を歩いたら少し落ち着きそう。', '帰ったらひと休みして、学校からの連絡を待とうと思う。'];
    case 'admitted': return ['春からここに来るんだね。時間割は入学してからだって。', '制服を受け取ったら、通学の準備をしておこうかな。'];
    case 'entrance': return context.schoolDay === 'after-ceremony'
      ? actor.eventKey === 'school.high.club'
        ? ['高校の入学式も終わったね。帰りの電車が一緒だったら、駅まで話しながら行こう。', '部活の見学はいつからかな。案内を確かめておこう。']
        : ['入学式、お疲れさま。教室へ戻る道、もう覚えられた？', '明日の持ち物を、一緒にプリントで確認しておこう。']
      : actor.eventKey === 'school.high.club'
        ? ['高校の体育館も広いね。クラスの案内を見たら、教室で会おう。', '先生と並んで式へ行くんだって。先に教室へ戻っておこう。']
        : ['高校でも同じクラスだね。自分の席は見つかった？', '新しい教室って少し緊張するね。先生が来るまで待っていよう。'];
    case 'festival-prep': return ['文化祭、どんな出し物になるか楽しみだね。', '準備で手が足りないところがあったら教えてね。'];
    case 'after-school': return actor.eventKey === 'school.high.club'
      ? ['放課後は部活を少し見てから帰るつもり。駅で会えたら一緒に帰ろう。', '帰りの電車、一本遅らせようかな。まだ見てない部があるんだ。']
      : ['放課後に時間があったら、図書室に寄ってみない？', '部活の案内は昇降口にあるよ。興味があったら一緒に見よう。'];
    case 'visit': return ['授業の時間じゃないと、廊下も静かになるよ。', '学校の案内は玄関の掲示で見られるよ。'];
    default:
      if (context.stepsDone.includes('story.hs.festival-day')) {
        return ['文化祭の掲示、外すのがちょっと惜しいね。写真で残しておこうかな。', '文化祭が終わって静かになったね。図書室に寄って帰るんだ。'];
      }
      return actor.eventKey === 'school.high.club'
        ? ['部活の予定、あとで確認しておこうかな。', '興味のある活動があったら、一緒に見に行こうよ。']
        : ['この学校の図書室、窓際に席があるんだ。今度一緒に行こうよ。', '外のベンチ、天気がいい日に座ると気持ちいいよ。'];
  }
}

function linesFor(actor: InteractionDef, areaId: string, context: DialogueContext): readonly string[] | undefined {
  const { stage, life } = context;
  const chose = (event: string, choice: string) => context.choices?.[event] === choice || life.chose(event, choice);
  const retired = stage === 'later' && chose('story.later.retire', 'retire');
  const transferred = chose('story.work.job-offer', 'move');
  const school = schoolLines(actor, context);
  if (school) return school;
  switch (actor.eventKey) {
    case 'home.mother':
      if (actor.id !== 'home-mother') return;
      if (stage === 'later' && ['service', 'community-support'].some(choice => chose('story.later.parents', choice))) {
        return ['決めた日にヘルパーさんが買い物や掃除を手伝ってくれるの。家で過ごせて助かってるよ。', '手伝いに来てもらえる日が決まっていると安心ね。'];
      }
      if (stage === 'later' && chose('story.later.parents', 'together')) {
        return ['一緒に暮らせて心強いよ。家のことを分けてもらえて助かってるわ。', '夕飯は何にしようか。できるときは私も台所に立つよ。'];
      }
      if (stage === 'later' && chose('story.later.parents', 'share-support')) {
        return ['手伝ってもらえる日が分かると、買い物の予定も立てやすいね。', 'できることは自分で続けたいし、難しい日は遠慮せず頼むよ。'];
      }
      // Before the first day there is nothing yet to ask about school.
      if ((stage === 'junior-high' || stage === 'high-school') && !context.stepsDone.includes(stage === 'junior-high' ? 'story.jh.entrance' : 'story.hs.entrance')) {
        return [stage === 'junior-high' ? '今日から中学生ね。忘れ物がないか、もう一度かばんを見てから行きなさいね。' : '今日から高校生ね。電車の時間を確かめて、気をつけて行ってらっしゃい。',
          '朝ごはんはちゃんと食べた？ 慌てずに行っておいで。'];
      }
      if (stage === 'junior-high' || stage === 'high-school') {
        return ['学校はどう？ 何か面白いことあった？', 'お茶でもいれようか。少し休んでいったら？'];
      }
      if (stage === 'university' || stage === 'vocational') {
        const away = ['alone', 'move-for-school', 'move-for-work'].some(choice => chose('story.univ.living', choice));
        return [away ? '帰ってきてくれてうれしいよ。学校のほうは順調？' : '学校のほうは順調？ 帰りが遅くなる日は連絡してね。',
          'お茶でもいれようか。少し休んでいったら？'];
      }
      if (stage === 'work' || stage === 'later') {
        const moved = ['alone', 'move-for-school', 'move-for-work'].some(choice => chose('story.univ.living', choice));
        return [moved ? '顔を見せてくれてうれしいよ。お茶でもいれようか。' : '今日はどう？ 少しお茶でも飲もうか。', '昔の写真、今度一緒に見ようね。'];
      }
      return [...actor.lines, '出かけるなら、何時ごろ帰るか教えてね。'];
    case 'home.father':
      if (actor.id !== 'home-father') return;
      if (stage === 'later' && chose('story.later.parents', 'share-support')) {
        return ['買い物の日を分けたから、私も修理会の予定を立てやすくなった。', '困ったことが増えたら、家族だけで抱えず窓口にも相談しよう。'];
      }
      if (stage === 'junior-high' && !context.stepsDone.includes('story.jh.entrance')) {
        return ['今日から中学生だな。忘れ物はないか？ 気をつけて行ってこい。', '困ったことがあったら、いつでも話してくれ。'];
      }
      if (stage === 'junior-high') {
        return ['学校にはもう慣れたか？ 困ったことがあったら話してくれ。', '帰りが遅くなるときは、連絡を入れるんだぞ。'];
      }
      if (stage === 'high-school' || stage === 'university' || stage === 'vocational' || stage === 'employment') {
        return ['駅前は混むから気をつけてな。', '疲れてたら、家ではゆっくりしていいんだぞ。'];
      }
      if (stage === 'work' || stage === 'later') {
        return ['最近はどうだ？ 困ったことがあれば話してくれ。', '時間が合ったら、お茶でも飲みながら話そう。'];
      }
      return [...actor.lines, '何か困ったことがあったら、遠慮せずに話してな。'];
    case 'school.classmate':
      if (actor.id !== 'school-classmate') return;
      if (stage !== 'junior-high' && stage !== 'prologue') return knowsAoi(life)
        ? ['久しぶりだね。今も図書室によく行ってるんだ。', '気になる本があったら、また一緒に探そうよ。']
        : ['こんにちは。学校に何かご用ですか？', '職員室なら1階の案内を見てみてください。'];
      if (context.stepId === 'story.jh.entrance' || context.schoolDay) return context.schoolDay === 'after-ceremony'
        ? ['入学式、お疲れさま。今日は少し緊張したね。', '明日の持ち物、一緒にプリントを見て確認しない？']
        : ['同じクラスだね。自分の席はもう見つけた？', '教室の前の扉から、先生が来るんだって。どんな先生かな。'];
      if (life.experienced('story.jh.gift')) {
        return ['今度、図書室でそれぞれ好きな本を探してみない？', 'またゆっくり話せてうれしいな。'];
      }
      if (relationshipMeetsLevel(life.relationship(AOI), 'familiar')) {
        return ['図書室に気になる本があったんだ。今度一緒に見に行かない？', '休み時間にでも、またゆっくり話そうね。'];
      }
      return ['廊下の掲示、見た？ 図書室に新しい本が入ったみたい。', 'ここ、午後になると窓の近くがあったかいんだ。'];
    case 'park.friend':
      if (actor.id !== 'park-friend') return;
      if (stage === 'junior-high' && life.relationship(HARU).memories.some(memory => memory.id === 'jh.exam.friend')) {
        const eventId = 'story.jh.admissions.ask-friend';
        const chose = (choice: string) => life.chose(eventId, choice) || context.choices?.[eventId] === choice;
        if (chose('listen')) return ['この前、部活の見学で何を聞くか一緒に考えたね。僕は練習の日が気になるな。', 'ベンチで少し休んでいかない？'];
        if (chose('walk')) return ['この前は一緒に歩けて楽しかったよ。高校でも、たまにはこうして話そうね。', 'また池の周りを一周してみない？'];
        // Old saves may retain the common memory without the actual choice.
        return ['高校のこと、少しずつ考えていこうね。', '少し散歩していかない？'];
      }
      if (stage === 'high-school') return ['高校が始まっても、ここに来ると落ち着くよ。', '今度この公園で待ち合わせて、駅まで歩かない？'];
      if (stage === 'work') return ['この公園に来ると、学生のころを思い出すよ。', '時間が合ったら、今度ゆっくり話そうよ。'];
      if (stage === 'later') return ['ここをゆっくり歩くの、気持ちいいね。', 'あそこのベンチで少し休んでいかない？'];
      if (stage !== 'junior-high' && stage !== 'prologue') return ['ここで会うと、昔のことを思い出すよ。', 'よかったら池のほうまで一緒に歩かない？'];
      return ['池のほう、風が気持ちいいよ。ベンチも空いてた。', '今日は遊具の向こう側まで散歩しようかな。'];
    case 'neighborhood.grandma':
      if (actor.id !== 'neighbor-grandma' || areaId !== 'town-main') return;
      return stage === 'later' ? ['この道の木も大きくなったわね。ずいぶん日陰が増えたでしょう。', '急ぐ用事もないから、橋のところまでゆっくり歩いてくるわ。']
        : ['こんにちは。川沿いを歩くと気持ちがいいわね。', '駅前のパン屋さん、いい匂いがするのよ。'];
    case 'school.university.teacher':
      return stage === 'university'
        ? ['最近の講義で、気になったテーマはあるかな？', '資料の探し方で困ったら、いつでも相談してください。']
        : stage === 'vocational'
          ? ['実習で分からないことがあれば、遠慮せず質問してね。', '作ったものを見直すときは、使う人の立場から考えてみよう。']
          : ['大学の見学でしたら、講義の案内が玄関にありますよ。', '図書資料の公開については、入口の案内を見てください。'];
    case 'school.university.friend':
      return stage === 'university'
        ? ['面白そうな講義があったら教えてね。', '空き時間に、交流スペースで話さない？']
        : stage === 'vocational'
          ? ['実習の作品、どんなふうに作ろうか考えてるんだ。', '分からないところがあったら、一緒に考えようよ。']
          : ['見学の人かな？ 奥に掲示があるから、どんな講義か見てみて。', '建物の案内なら玄関にあるよ。'];
    case 'school.university.circle':
      return stage === 'university'
        ? ['サークルの活動に興味があったら、見に来てね。', '空いている日に、また話そうよ。']
        : stage === 'vocational'
          ? ['休み時間には交流スペースで話せるよ。', '作品を見せ合うのも面白そうだね。']
          : ['サークルの紹介は入口に置いてあるよ。興味があったら持っていって。', '見学なら、次の公開日も案内に載ってるよ。'];
    case 'office.colleague':
      if (retired) return ['長いあいだお疲れさまでした。また顔を見せてくださいね。', 'お茶でもどうですか。時間があるときは、いつでも寄ってください。'];
      if (stage === 'work' || stage === 'later') {
        if (transferred && actor.id === 'office-transfer-colleague') return actor.lines;
        if (transferred) return ['今の職場のやり方で分からないことがあったら聞いてね。', '前の会社での経験も、ここで役に立つといいね。'];
      }
      if (stage === 'work' && !context.stepsDone.includes('story.work.first-day')) {
        return ['初めての出社は緊張しますよね。まずは落ち着いて、案内に沿って進んでください。', '分からないことは、近くの人に声をかけてくださいね。'];
      }
      return stage === 'employment' || stage === 'work' || stage === 'later'
        ? ['お疲れさま。少し休憩しない？', '仕事で分からないことがあったら、気軽に聞いてね。']
        : ['どなたかとお約束ですか？ 担当の人に声をかけます。', '会議机の手前でお待ちいただけますか。'];
    case 'office.mentor':
      if (retired) return ['一緒に働けてよかったよ。また話せるのを楽しみにしてる。', 'これからの話も、また聞かせてください。'];
      if (stage === 'work' || stage === 'later') {
        if (transferred && actor.id === 'office-transfer-supervisor') return actor.lines;
        if (transferred) return ['これまでの経験も生かして、今のチームで働いてほしい。', '仕事の進め方で気になることがあれば、遠慮なく相談してください。'];
      }
      if (stage === 'work' && !context.stepsDone.includes('story.work.first-day')) {
        return ['今日からだね。仕事の説明は順番にするから、焦らなくていいよ。', '席や道具で分からないところがあれば、遠慮なく聞いてほしい。'];
      }
      return stage === 'employment' || stage === 'work' || stage === 'later'
        ? ['今日のうちに決めたいことがあったら、順番に見ていこう。', '途中までのメモでも大丈夫だから、手が止まったら早めに見せて。']
        : ['会社の見学の方は、入口で担当者をお呼びください。', '建物の案内が必要でしたら、入口に掲示があります。'];
  }
}

/** Special reactions are interleaved with ordinary lines, not a permanent replacement. */
function repeatLines(actor: InteractionDef, context: DialogueContext): readonly string[] {
  const { eventKey, id, sprite = '' } = actor;
  if (eventKey === 'park.friend' && id === 'park-friend') {
    return ['話しかけすぎ！ でも、話すのは楽しいね。', 'また来た！ 今日はよく会うなあ。', 'ほかの人とも話してきたら？ またあとでね！'];
  }
  if (eventKey === 'school.classmate' && id === 'school-classmate') {
    if (context.stage !== 'junior-high' && context.stage !== 'prologue') return knowsAoi(context.life)
      ? ['あれ、また会ったね。', 'ゆっくり話せてうれしいよ。またあとでね。']
      : ['また会いましたね。何かお探しですか？', '学校のことであれば、先生に聞いてみてくださいね。'];
    const familiar = relationshipMeetsLevel(context.life.relationship(AOI), 'familiar');
    return ['あれ、また来てくれたの？', familiar ? 'もしかして、わたしのこと好きなの？ ……なんてね。' : 'そんなにわたしと話したいの？', 'ふふっ、今日はいっぱい話したね。またあとで話そう。'];
  }
  if (eventKey === 'home.mother') {
    return ['なあに？ 今日はずいぶん話しかけてくるね。', 'そんなにお母さんと話したいの？', 'うれしいけど、ほかにもやることがあるでしょう？'];
  }
  if (eventKey === 'home.father') {
    return ['おっ、また来たな。どうした？', '今日はよく話すなあ。', '父さんの話はもう聞き飽きてないか？'];
  }
  if (eventKey === 'neighborhood.grandma') {
    return ['あら、また来てくれたのね。', 'おしゃべり好きなのねえ。', 'いつでも遊びにおいで。'];
  }
  if (eventKey === 'neighborhood.cat' || sprite === 'cat') {
    return ['にゃ？', 'にゃあ……。しっぽをゆっくり振っている。', 'ふいっと顔をそらした。'];
  }
  if (eventKey.endsWith('.teacher') || sprite.includes('teacher') || eventKey === 'office.mentor') {
    return ['どうした？ 何か聞き忘れたことでもあるのかな。', '何度も来てくれるね。用件はゆっくり話していいよ。', 'また分からないことがあったら聞いてね。'];
  }
  if (eventKey.startsWith('shopping.') || eventKey.includes('station') || sprite.includes('clerk')) {
    return ['何かお探しですか？', 'ご不明な点がありましたら、お声がけください。', 'どうぞごゆっくり。'];
  }
  if (eventKey === 'office.colleague') {
    return ['あれ、またどうしたの？', '今日はよく話すね。', 'また時間があるときに話そうか。'];
  }
  // The town guide gives directions to a stranger; the repeat stays an offer of help, not a friend's remark.
  if (eventKey === 'neighbor.friend') {
    return ['また会ったね。迷ったら大通りの案内を目印にしてね。', '行きたい場所があったら教えて。道なら説明できるよ。', 'ゆっくり歩いていってね。'];
  }
  // A visitor to the university is not a regular: keep the repeat in the same guiding tone.
  if (eventKey.startsWith('school.university.') && context.stage !== 'university' && context.stage !== 'vocational') {
    return ['見学の方ですよね。分からないことがあれば、案内を見てみてください。', '入口の掲示にも、講義の案内が出ていますよ。', 'ゆっくり見ていってくださいね。'];
  }
  if (eventKey.includes('friend') || eventKey.includes('classmate') || eventKey.includes('club') || eventKey.includes('circle') || eventKey.includes('.pupil.') || sprite.includes('student')) {
    return ['あれ、また来たの？', 'そんなに話したいことがあるの？', '今日はいっぱい話したね。またあとでね！'];
  }
  return ['またお会いしましたね。', '何か気になることでもありますか？', 'またお話ししましょうね。'];
}

function isExamConversation(actor: InteractionDef, context: DialogueContext): boolean {
  if (!SCHOOL_ACTORS.includes(actor.eventKey) && !isBackgroundHighSchool(actor)) return false;
  const visit = schoolVisit(context);
  return visit === 'exam' || visit === 'reception' || visit === 'results';
}

/** Ordinary conversation is a UI fallback. It records no effects and never runs for an active event. */
export class NpcDialogue {
  private readonly turns = new Map<string, number>();
  private readonly repeatCounts = new Map<string, number>();
  private repeatContext?: string;

  next(actor: InteractionDef, areaId: string, context: DialogueContext): string[] | undefined {
    if (actor.kind !== 'npc' && !SCHOOL_SIGNS.includes(actor.eventKey)) return;
    const visit = schoolVisit(context);
    const lines = linesFor(actor, areaId, context) ?? backgroundDialogue(actor, areaId, context, visit === 'festival-prep' ? 'class' : visit);
    const situation = JSON.stringify([context.stage, context.phase, context.stepId, context.schoolDay]);
    const key = `${areaId}/${actor.id}/${situation}`;
    if (this.repeatContext !== situation) {
      this.repeatCounts.clear();
      this.repeatContext = situation;
    }
    if (actor.kind === 'npc' && !isExamConversation(actor, context) && (lines?.length || actor.lines.length)) {
      const count = (this.repeatCounts.get(key) ?? 0) + 1;
      this.repeatCounts.set(key, count);
      const backgroundPupil = actor.eventKey.includes('.pupil.') || /\.(?:hall|welcome)\./.test(actor.eventKey);
      if (!backgroundPupil && count >= 4 && (count - 4) % 3 === 0) {
        const reactions = repeatLines(actor, context);
        return [reactions[((count - 4) / 3) % reactions.length]];
      }
    }
    if (!lines?.length) return;
    const turn = this.turns.get(key) ?? 0;
    this.turns.set(key, turn + 1);
    return [lines[turn % lines.length]];
  }
}
