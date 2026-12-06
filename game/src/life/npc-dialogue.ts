import type { InteractionDef } from '../core/types';
import type { LifeState } from '../events/life-state';
import { JH_ADMISSIONS } from '../story/experience/jh-admissions';
import type { StoryPhase } from '../story/state';
import { relationshipMeetsLevel } from './checks';
import { backgroundDialogue, backgroundSchoolName, isBackgroundHighSchool } from './background-dialogue';

interface DialogueContext {
  stage: string;
  phase?: StoryPhase;
  stepId?: string;
  stepsDone: readonly string[];
  choices?: Readonly<Record<string, string>>;
  life: LifeState;
}

const AOI = 'school.junior-high.classmate';
const HARU = 'town.park.friend';

const EXAM_STEPS: readonly string[] = [JH_ADMISSIONS.exam, JH_ADMISSIONS.retryExam];
const SCHOOL_ACTORS = ['school.high.friend', 'school.high.club', 'school.high.teacher'];
const SCHOOL_SIGNS = ['campus.high-school.sign', 'high-school.main.notice'];

function schoolVisit(context: DialogueContext) {
  const { stage, phase, stepId, stepsDone } = context;
  if (phase === 'finished' || stage === 'work' || stage === 'later' || stage === 'university' || stage === 'vocational') return 'visit';
  if (stage !== 'high-school') {
    if (phase === 'milestone' || stepsDone.includes('story.jh.exam')) return 'admitted';
    if (stepId && EXAM_STEPS.includes(stepId)) return 'exam';
    if (stepId === JH_ADMISSIONS.reception || stepId === 'story.jh.exam') return 'reception';
    if (stepsDone.some(id => EXAM_STEPS.includes(id))) return 'results';
    return 'prospective';
  }
  if (stepId === 'story.hs.entrance' || stepId?.startsWith('story.hs.arrival.')) return 'entrance';
  if (phase === 'milestone') return 'visit';
  if (stepId?.startsWith('story.hs.club-') || stepId === 'story.hs.festival-materials' || stepId === 'story.hs.study') return 'after-school';
  return 'class';
}

export function schoolConversationName(actor: InteractionDef, context: DialogueContext): string | undefined {
  if (actor.kind !== 'npc') return;
  const visit = schoolVisit(context);
  if (!SCHOOL_ACTORS.includes(actor.eventKey)) return backgroundSchoolName(actor, visit);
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
        ? `${actor.lines[0] ?? '隣町高校。正面の入口から入れる。'} ${line}`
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
      case 'prospective': return ['高校の見学かな。コースによって同じ校舎でも実習や時間割が少し違うよ。'];
      case 'admitted': return ['春になったら、玄関にクラスの案内を掲示するよ。入学の書類に抜けがないか見ておこう。'];
      case 'entrance': return ['入学おめでとう。クラスと集合場所は、昇降口の案内で確認してね。'];
      case 'visit': return ['ようこそ。授業や行事の場所を知りたいときは、玄関の案内を見てください。'];
      default: return ['次に使う教室を、時間割で確かめておこう。', '何か困ったことがあったら、放課後に職員室へおいで。'];
    }
  }
  switch (visit) {
    case 'prospective': return ['私もこの学校に興味があって見に来たんだ。どのコースを見てる？', '家からどれくらいかかるか、駅から歩いてみたよ。'];
    case 'reception': return ['ここが受付だって。受験票、もう出しやすいところに入れた？', '集合時刻を何度も見直しちゃった。もうすぐだね。'];
    case 'exam': return ['受験番号の席は確認した？ 始まるまでは静かに待とう。', '鉛筆をもう一本用意しておこう。あとで慌てずに済みそう。'];
    case 'results': return ['試験、お疲れさま。駅までの道を歩いたら少し落ち着きそう。', '帰ったらひと休みして、学校からの連絡を待とうと思う。'];
    case 'admitted': return ['春からここに来るんだね。時間割は入学してからだって。', '制服を受け取ったら、通学の準備をしておこうかな。'];
    case 'entrance': return ['今日からこの学校だね。まず自分のクラスを確かめよう。', 'まだ教室の場所を覚えてないんだ。案内を見ながら歩こう。'];
    case 'after-school': return actor.eventKey === 'school.high.club'
      ? ['放課後は部活を少し見てから帰るつもり。駅で会えたら一緒に帰ろう。', '帰りの電車、一本遅らせようかな。まだ見てない部があるんだ。']
      : ['今日は授業が終わったから、図書室に寄って帰るんだ。', '昇降口に新しい部活の案内が出てたよ。帰りに見ていかない？'];
    case 'visit': return ['今は授業の時間じゃないから、廊下も静かだね。', '用事の前に、玄関の掲示だけ見て帰るつもりだよ。'];
    default:
      if (context.stepsDone.includes('story.hs.festival-materials')) {
        return ['文化祭の掲示、外すのがちょっと惜しいね。写真で残しておこうかな。', '文化祭が終わって静かになったね。図書室に寄って帰るんだ。'];
      }
      return actor.eventKey === 'school.high.club'
        ? ['次の教室はこっちだっけ。時間割をもう一度見ておこうかな。', '休み時間に、部の新しい掲示を見てきたよ。']
        : ['この学校の図書室、窓際に席があるんだ。今度一緒に行こうよ。', 'お昼、外のベンチが空いてたら行かない？'];
  }
}

function linesFor(actor: InteractionDef, areaId: string, context: DialogueContext): readonly string[] | undefined {
  const { stage, life } = context;
  const retired = stage === 'later' && context.choices?.['story.later.retire'] === 'retire';
  const school = schoolLines(actor, context);
  if (school) return school;
  switch (actor.eventKey) {
    case 'home.mother':
      if (actor.id !== 'home-mother') return;
      if (stage === 'junior-high' || stage === 'high-school') {
        return ['おかえり。今日は学校で何か面白いことがあった？', 'お茶をいれたところよ。帰ってからひと息つけるといいね。'];
      }
      if (stage === 'work' || stage === 'later') {
        return ['顔を見せてくれてうれしいよ。お茶でもいれようか。', 'この前、押し入れから昔の写真が出てきたの。今度、一緒に見ようね。'];
      }
      return [...actor.lines, 'もうすぐお昼ね。出かけるなら、帰る時間だけ教えてね。'];
    case 'home.father':
      if (actor.id !== 'home-father') return;
      if (stage === 'high-school' || stage === 'university' || stage === 'vocational') {
        return ['朝は駅前が混むぞ。帰ってくる時間が分かったら教えてな。', '新しい場所に慣れるまでは、疲れるもんだ。家ではゆっくりしていけ。'];
      }
      return [...actor.lines, '台所の時計、やっと直ったよ。電池を替えるだけだったみたいだ。'];
    case 'school.classmate':
      if (actor.id !== 'school-classmate') return;
      if (life.experienced('story.jh.gift')) {
        return ['今度、図書室でそれぞれ好きな本を探してみない？', 'またゆっくり話せてうれしいな。'];
      }
      if (relationshipMeetsLevel(life.relationship(AOI), 'familiar')) {
        return ['この間話した本、図書室にあったよ。もう一冊、好きそうなのも見つけたんだ。', '次の休み時間もここにいるよ。時間があったら話そう。'];
      }
      return ['廊下の掲示、見た？ 図書室に新しい本が入ったみたい。', 'ここ、午後になると窓の近くがあったかいんだ。'];
    case 'park.friend':
      if (actor.id !== 'park-friend') return;
      if (life.relationship(HARU).memories.some(memory => memory.id === 'jh.exam.friend')) {
        return ['部活の見学で何を聞くか、この前一緒に考えたよね。帰りの電車で話したいな。', '今日は池の向こうまで行こうかな。前に話した近道、覚えてる？'];
      }
      return stage === 'high-school'
        ? ['高校が始まっても、ここに来ると落ち着くよ。', '今度この公園で待ち合わせて、駅まで歩かない？']
        : ['池のほう、風が気持ちいいよ。ベンチも空いてた。', '今日は遊具の向こう側まで散歩しようかな。'];
    case 'neighborhood.grandma':
      if (actor.id !== 'neighbor-grandma' || areaId !== 'town-main') return;
      return stage === 'later' ? ['この道の木も大きくなったわね。ずいぶん日陰が増えたでしょう。', '急ぐ用事もないから、橋のところまでゆっくり歩いてくるわ。']
        : ['おかえり。今日は川のほうから涼しい風が来るね。', 'さっき駅前で焼きたてのパンを買ってきたの。いい匂いでしょう？'];
    case 'school.university.teacher':
      return stage === 'university'
        ? ['講義で気になったことを、自分の問いにしてみよう。', '次に読む文献は、授業のあとで一緒に探せるよ。']
        : ['大学の見学でしたら、講義の案内が玄関にありますよ。', '図書資料の公開については、入口の案内を見てください。'];
    case 'school.university.friend':
      return stage === 'university'
        ? ['共同発表で使う資料を探してるんだ。あとでお互いに見せ合わない？', 'このあと、交流スペースでノートを整理するつもり。']
        : ['見学の人かな？ 奥に掲示があるから、どんな講義か見てみて。', '建物の案内なら玄関にあるよ。'];
    case 'school.university.circle':
      return stage === 'university'
        ? ['今度の活動、空いている日があったら教えてね。', '今日は準備を早めに切り上げるから、帰る前に少し話せるよ。']
        : ['サークルの紹介は入口に置いてあるよ。興味があったら持っていって。', '見学なら、次の公開日も案内に載ってるよ。'];
    case 'office.colleague':
      if (retired) return ['長いあいだお疲れさまでした。また顔を見せてくださいね。', 'お茶でもどうですか。時間があるときは、いつでも寄ってください。'];
      return stage === 'employment' || stage === 'work' || stage === 'later'
        ? ['お茶をいれてくるけど、何か飲む？', '作業が一段落したら声をかけて。先に共有しておきたいことがあるんだ。']
        : ['どなたかとお約束ですか？ 担当の人に声をかけます。', '会議机の手前でお待ちいただけますか。'];
    case 'office.mentor':
      if (retired) return ['一緒に働けてよかったよ。また話せるのを楽しみにしてる。', 'これからの話も、また聞かせてください。'];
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
    const lines = linesFor(actor, areaId, context) ?? backgroundDialogue(actor, areaId, context, schoolVisit(context));
    const key = `${areaId}/${actor.id}`;
    const situation = JSON.stringify([context.stage, context.phase, context.stepId]);
    if (this.repeatContext !== situation) {
      this.repeatCounts.clear();
      this.repeatContext = situation;
    }
    if (actor.kind === 'npc' && !isExamConversation(actor, context) && (lines?.length || actor.lines.length)) {
      const count = (this.repeatCounts.get(key) ?? 0) + 1;
      this.repeatCounts.set(key, count);
      if (count >= 4 && (count - 4) % 3 === 0) {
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
