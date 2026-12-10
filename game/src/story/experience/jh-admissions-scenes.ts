import { characterLine, innerLine, narrationLine, systemLine } from '../../events/dialog';
import type { LifeCondition, LifeEffect } from '../../events/life-events';
import type { AbilityId, GrowthAmount, LifeCheckDef } from '../../life';
import { EXAM_TICKET_ITEM_ID } from '../../data/items';
import type { StoryChoiceDef, StoryEventDef } from '../score';
import {
  JH_ADMISSIONS, JH_CHECK_ID, JH_COURSES, JH_COURSE_SEARCH, JH_GUIDE_READ_FLAG,
  JH_HIGH_SCHOOL_TEACHER_ID, JH_RETRY_PRACTICE_FLAG, jhAlternativeEnrollmentId, jhEnrollmentFlag, type JhCourse, type JhCourseId,
} from './jh-admissions';
import { JH_EXAM_QUESTIONS, type JhExamAttempt } from './jh-exam-questions';
import type { ExperienceScene } from './scene';

function scene(event: Omit<StoryEventDef, 'category' | 'trigger'>): StoryEventDef {
  return { ...event, category: 'daily', trigger: { eventKey: event.id } };
}

export const JH_ORIENTATION_ACTOR = 'school.teacher';
export const JH_TEACHER_PRACTICE_ACTOR = 'school.admissions.practice';
export const JH_RECEPTION_ACTOR = 'school.high.teacher';

export const JH_SCHOOL_LIFE = scene({
  id: JH_ADMISSIONS.schoolLife, title: '班で発表の準備', speaker: '担任の先生',
  intro: ['もうすぐ2年生の学年発表会です。班で身近な町について調べたことを発表してもらいます。',
    'どんな役割なら班のみんなと協力できそうかな？'],
  prompt: '発表の準備で何を担当する？',
  choices: [
    { id: 'research', label: '資料を集めて内容を整理する', result: ['班のみんなと資料を読み、発表に必要な情報を整理した。'],
      effects: [{ kind: 'ability', ability: 'study', gain: 'small', reason: '班の発表資料を整理した' }], memory: '中学2年生で班の発表資料をまとめた。' },
    { id: 'design', label: '発表用のポスターを作る', result: ['みんなの意見を聞いて、写真や図の位置を工夫した。'],
      effects: [{ kind: 'ability', ability: 'creativity', gain: 'small', reason: '発表ポスターを工夫した' }], memory: '中学2年生で発表ポスターを制作した。' },
    { id: 'present', label: '班の発表を担当する', result: ['班のみんなと練習し、当日は落ち着いて発表できた。'],
      effects: [{ kind: 'ability', ability: 'communication', gain: 'small', reason: '班の発表を担当した' }], memory: '中学2年生で班の発表を担当した。' },
  ],
});

export const JH_ORIENTATION = scene({
  id: JH_ADMISSIONS.orientation, title: '進路の準備', speaker: '担任の先生',
  intro: [
    '3年生になって半年ほど経ったね。そろそろ高校のことを考え始めようか。まだ志望先を決めていなくても大丈夫。',
    `みなと高校には3つのコースがあるよ。授業や部活の違いを、スマホで「${JH_COURSE_SEARCH}」と検索して調べてみよう。学校の公式サイトや在校生の話が参考になるよ。`,
    '教卓に入試対策のプリントを用意したよ。やってみたい人は、あとで教卓から取っていってね。友達と勉強するのもいいよ。練習は自由だけど、受験の準備にもなるからね。',
    '行きたいコースが決まったら、私に話しかけてね。そこで出願の手続きをしよう。',
  ],
});

interface PreparationOption extends StoryChoiceDef {
  abilities: readonly [AbilityId, GrowthAmount][];
}

interface PreparationScene extends ExperienceScene<StoryEventDef & { choices: StoryChoiceDef[] }> {
  personId: string;
  memoryId: string;
}

function preparation(eventKey: string, personId: string, memoryId: string,
  event: Omit<StoryEventDef, 'category' | 'trigger' | 'choices'> & { choices: PreparationOption[] },
  choiceIds?: readonly string[]): PreparationScene {
  const choices = event.choices.map(({ abilities, ...choice }) => {
    if (choice.defer) return choice;
    const reason = event.title;
    const effects: LifeEffect[] = abilities.map(([ability, gain]) => ({ kind: 'ability', ability, gain, reason }));
    effects.push({ kind: 'relationship', personId, gain: 'small', memory: { id: memoryId, label: reason }, reason });
    return { ...choice, effects };
  });
  return { trigger: { type: 'interact', eventKey }, personId, memoryId, event: { ...scene(event), choices }, choiceIds };
}

/** Each conversation gives a different piece of advice or a task to do together. */
export const JH_PREPARATION: readonly PreparationScene[] = [
  preparation('school.teacher', 'school.junior-high.teacher', 'jh.exam.teacher', {
    id: 'story.jh.admissions.ask-teacher', title: '教卓の入試対策プリント', speaker: '自分',
    intro: [
      narrationLine('教卓に「高校入試対策」と書かれたプリントが置いてある。一枚取って、席で開いてみる。'),
      narrationLine('問題：図書室の利用者は4月が80人、5月が100人でした。4月に比べて5月は何％増えましたか？'),
    ],
    prompt: '4月80人、5月100人。何％増えたか、どの方法で解く？',
    choices: [
      { id: 'evidence', label: '計算して増加率を求める（学力）', abilities: [['study', 'medium']],
        result: [
          narrationLine('100人から80人を引いて、増えた20人を求めた。次に20人を4月の80人で割った。'),
          innerLine('20÷80×100＝25。25％増えた。割合を求めるときは、何を基準にしているか確認しよう。'),
        ],
        memory: '教卓のプリントで、増えた人数から割合を求める練習をした。' },
      { id: 'diagram', label: '図を描いて増えた割合を考える（創造力）', abilities: [['creativity', 'medium']],
        result: [
          narrationLine('4月の80人を20人ずつ4つの区画で表し、5月の100人はそこに20人分の区画を足して描いた。'),
          innerLine('もとの4区画に1区画増えたから、4分の1、つまり25％。図にすると割合が分かりやすい。'),
        ],
        memory: '教卓のプリントで、図を描いて割合を説明する練習をした。' },
      { id: 'leave', label: 'あとで取り組む', abilities: [], defer: true,
        result: [narrationLine('プリントは教卓に戻しておいた。やりたくなったら、また取りに来よう。')] },
    ],
  }),
  preparation('school.classmate', 'school.junior-high.classmate', 'jh.exam.study-together', {
    id: 'story.jh.admissions.study-together', title: 'アオイと出題し合う', speaker: 'アオイ',
    intro: [
      '一緒に受験勉強しない？ 割合の問題を作ってきたよ。「120人のうち30人が電車通学。電車通学の人は何パーセント？」',
      '答えに丸をつけるだけだと私も分からないままだから、どう考えたか教えて。次は私が、あなたの苦手な問題を説明するね。',
    ],
    prompt: 'アオイにどう説明する？',
    choices: [
      { id: 'divide', label: '30を120で割って、100を掛ける', abilities: [['study', 'medium'], ['communication', 'small']],
        result: [characterLine('25%だね。そうか、比べるもとの数は120だ。'), narrationLine('今度はアオイが、あなたのノートの速さの問題に図を描いてくれた。')],
        memory: 'アオイと割合と速さの問題を教え合った。' },
      { id: 'diagram', label: '120人を30人ずつの4組に分けて描く', abilities: [['study', 'small'], ['communication', 'medium']],
        result: [characterLine('4組のうち1組だから、25%か。図だと分かる！'), narrationLine('今度はアオイが、速さの問題を線分で表すところを一緒に考えてくれた。')],
        memory: 'アオイと、図を使ってお互いの苦手な問題を説明した。' },
    ],
  }),
  preparation('home.mother', 'family.mother', 'jh.exam.family', {
    id: 'story.jh.admissions.ask-mother', title: '母と志望コースの相談', speaker: '母',
    intro: ['そろそろ高校を決める時期だよね。コースが3つあるそうだけど、気になっているところはある？ 高校でどんなことをしたいか、一緒に考えてみようか。'],
    prompt: '何を相談する？',
    choices: [
      // route / travel-help / question were the earlier exam-day consultation. They stay defined so existing
      // saves keep their memories and exam help; the course consultation below uses new ids.
      { id: 'route', label: '駅から会場まで、地図を見ながら決める', abilities: [['living', 'medium']],
        result: ['駅の出口から歩く道を指でたどった。母は「迷ったら駅の人に高校の方向を聞けばいいよ」と地図の端に書いてくれた。'],
        memory: '母と、駅から受験会場までの道を地図で確かめた。' },
      { id: 'travel-help', label: '電車が止まったときの対応を相談する', abilities: [['living', 'medium']],
        result: ['「まず駅員さんに、いつ運転が再開しそうか聞いてみて。それでも間に合うか心配なら、どうするか一緒に考えよう」。'],
        memory: '受験の日に電車が止まったらどうするか、母に相談した。' },
      { id: 'question', label: '受付で困ったときの聞き方を練習する', abilities: [['communication', 'medium']],
        result: ['母が受付係になって「どちらのコースを受けますか？」と聞いた。コース名を言ってから聞きたいことを伝えると、話が早かった。'],
        memory: '母と、受付で名前を伝えたり質問したりする練習をした。' },
      { id: 'course-fit', label: '普通科・情報技術科・総合実務科のうち、自分に合うコースを相談する', abilities: [['communication', 'medium']],
        result: [
          '好きな授業や、時間を忘れてやっていることを母に話した。調べて発表する、作って直す、町の人と動く。どれが近いか、コース案内を見ながら考えた。',
          '母は「どの授業なら続けられそう？ 好きな順に並べてみたら、見えてくるかもしれないよ」と聞いてくれた。「決めるのはあなた。選んだ理由が言えれば、それでいいと思う」。',
        ],
        memory: '母と、自分に合う高校のコースを、好きなことから考えた。' },
      { id: 'after-graduation', label: '高校を卒業したあとの進路を、コースごとに相談する', abilities: [['study', 'medium']],
        result: [
          'コース案内の「卒業後の進路」に書かれた、大学や専門学校、仕事を母と見比べた。まだ一つに決めなくても、近づきたい方向なら話せそうだと思った。',
          '母は「今すぐ将来を決めなくていいよ。やってみたいことに近いのはどのコースか、そこから選んでもいいんじゃない？」と言った。',
        ],
        memory: '母と、卒業後の進路を見据えて高校のコースを考えた。' },
      { id: 'school-life', label: '電車での通学や、部活のある日の帰りを相談する', abilities: [['living', 'medium']],
        result: [
          '本町駅から隣町駅まで電車で通い、駅から学校までは歩いて7〜9分かかる。コースによって違う道と時間を、母と確かめた。',
          '母は「朝は何時に家を出ればいい？ 部活がある日は帰りが遅くなるから、そのときの連絡も決めておこうか」と、一緒に生活の見通しを立ててくれた。',
        ],
        memory: '母と、高校への通学と放課後の過ごし方を考えた。' },
      { id: 'leave', label: '今は相談しない', abilities: [], defer: true,
        result: ['そう。決める前に話したくなったら、いつでも聞くよ。'] },
    ],
  }, ['course-fit', 'after-graduation', 'school-life', 'leave']),
  preparation('park.friend', 'town.park.friend', 'jh.exam.friend', {
    id: 'story.jh.admissions.ask-friend', title: 'ハルと放課後の話', speaker: 'ハル',
    intro: ['高校のことばっかり考えてたら肩がこってきた。少し歩かない？ 入学したら放課後に何してみたいか、聞きたいな。'],
    prompt: 'ハルとどう過ごす？',
    choices: [
      { id: 'walk', label: '公園を一周しながら話す', abilities: [['fitness', 'medium']],
        result: ['歩くうちに体が温まった。ハルは「一緒のコースじゃなくても、帰りの電車で最近のことを話せるよ」と笑った。'],
        memory: '受験前、ハルと歩きながら高校の放課後を想像した。' },
      { id: 'listen', label: 'ベンチでお互いの気になる部活を話す', abilities: [['communication', 'medium']],
        result: ['ハルは話を聞いて「見学で聞きたいことが一つ決まったね。僕は練習の日を聞こうかな」とメモした。'],
        memory: 'ハルと部活の見学で尋ねたいことを考えた。' },
    ],
  }),
];

const SECOND_ROUND_ROUTE = 'second-round';
const ADMISSION_ATTEMPTS = [1, 2] as const;
const FIRST_ADMISSION_FAILED = {
  kind: 'check-route', checkId: JH_CHECK_ID, attempt: 1, routeId: SECOND_ROUND_ROUTE, succeeded: false,
} satisfies LifeCondition;

/** The check is committed at the exam submission; `answers` adds the score of the questions the player answered. */
export function admissionCheck(course: JhCourse, attempt: 1 | 2, answers?: LifeCheckDef['answers']): LifeCheckDef {
  return {
    id: JH_CHECK_ID, attempt, base: 'standard', abilities: course.abilities,
    help: JH_PREPARATION.map(({ personId, memoryId, event }) => ({ personId, memoryId, label: event.title })),
    preparation: [
      { flag: JH_GUIDE_READ_FLAG, label: '学校案内を確認', bonus: 'small' },
      ...(attempt === 2 ? [{ flag: JH_RETRY_PRACTICE_FLAG, label: '二次募集のために見直した', bonus: 'small' as const }] : []),
    ],
    ...(answers ? { answers } : {}),
    success: { id: course.id, label: course.name, result: [`${course.name}に合格した。`] },
    failure: { id: SECOND_ROUND_ROUTE, label: '別コースの入学案内', result: ['入学を受け付けている別のコースを確認しよう。'] },
    reveal: 'later',
  };
}

export const JH_EXAM_SUBMIT_PREFIX = 'submit-';
export const jhExamSubmitId = (courseId: string, correct: number) => `${JH_EXAM_SUBMIT_PREFIX}${courseId}-${correct}`;
export const jhExamSubmittedCorrect = (choiceId: string | undefined): number | undefined => {
  const match = choiceId && /^submit-[a-z]+-(\d+)$/.exec(choiceId);
  return match ? Number(match[1]) : undefined;
};

/** One submit choice per course and number of correct answers; the bound exam offers only the applied course's. */
export function jhExamSubmitChoices(attempt: JhExamAttempt): StoryChoiceDef[] {
  const total = JH_EXAM_QUESTIONS[attempt].length;
  return JH_COURSES.flatMap(course => Array.from({ length: total + 1 }, (_, correct): StoryChoiceDef => ({
    id: jhExamSubmitId(course.id, correct), label: '解答を提出する',
    check: admissionCheck(course, attempt, { label: '入試の解答', correct, total }),
    result: ['解答を提出した。', '試験監督の「そこまでです」を聞いて鉛筆を置いた。合格発表は数日後だ。'],
    memory: attempt === 1 ? '高校入試で、国語・数学・英語の問題に答えた。' : '二次募集の試験で、国語・数学・英語の問題に答えた。',
  })));
}

function applicationChoices(attempt: 1 | 2): StoryChoiceDef[] {
  const courses = JH_COURSES.map((course): StoryChoiceDef => ({
    id: course.id, label: `${course.name}に出願する`, estimate: admissionCheck(course, attempt),
    result: attempt === 1
      ? [`${course.name}の出願を受け付けた。受験票を受け取ったら、試験の日はみなと高校の受付で見せよう。`]
      : [`${course.name}の二次募集への出願を受け付けた。受験票はそのまま使えます。`],
    memory: attempt === 1 ? `みなと高校の${course.name}に出願した。` : `準備し直して、${course.name}の二次募集に出願した。`,
  }));
  return [...courses, {
    id: 'prepare-more', label: '準備に戻る', defer: true,
    result: [attempt === 1 ? 'まだ決めなくて大丈夫だよ。学校案内を見たり、教卓のプリントで練習したりしてね。行きたいコースが決まったら、また私に話しかけて。'
      : 'もう少し考えて、準備ができたら高校の先生に声をかけよう。'],
  }];
}

export const JH_APPLICATION = scene({
  id: JH_ADMISSIONS.application, title: '出願先を決める', speaker: '担任の先生',
  intro: ['授業や通学のことも考えて、今いちばん通ってみたいコースを選ぼう。まだ決められないなら、いつでも準備に戻れるよ。'],
  prompt: 'どのコースに出願する？',
  choices: applicationChoices(1),
});

export const JH_TICKET = scene({
  id: JH_ADMISSIONS.ticket, title: '受験票を受け取る', speaker: '担任の先生',
  intro: [
    'こちらが受験票です。名前と受験番号を確かめて、当日はみなと高校の受付で見せてね。',
    '隣町駅を出たら、地図で高校の場所を確かめてね。駅の西側の踏切を渡ると近いよ。',
  ],
});

export const JH_RECEPTION = scene({
  id: JH_ADMISSIONS.reception, title: '受験票を見せる', speaker: '受付係',
  intro: ['受験票を確認しました。1階の1年1組へどうぞ。黒板に近い列の、窓側から3番目があなたの席です。スマホは電源を切って、かばんにしまってください。', systemLine('受験番号の席を調べて試験を始めましょう。')],
});

export const JH_EXAM_WAITING_LINES = ['まもなく試験が始まります。席で静かにお待ちください。'];

export const JH_EXAM = scene({
  id: JH_ADMISSIONS.exam, title: '高校入試', speaker: '試験監督',
  intro: [narrationLine('（受験票と同じ番号の席に座り、筆記用具を机に並べた。）'), '始めてください。', narrationLine('最初のページに、解き方がすぐに思いつかない問題があった。')],
  prompt: '何から手をつける？',
  choices: [
    { id: 'mark', label: '印をつけて、次の問題を先に読む', noReplay: true,
      result: ['解ける問題から進め、最後に印のところへ戻った。途中までの考えを書いて提出した。', '試験監督の「そこまでです」を聞いて鉛筆を置いた。合格発表は数日後だ。'],
      memory: '高校入試では解ける問題を進め、最後に難しい問題へ戻った。' },
    { id: 'draw', label: '分かっていることを図に描き出す', noReplay: true,
      result: ['図を描いてみると、どこまで考えられたか整理できた。次のページも見直して提出した。', '試験監督の「そこまでです」を聞いて鉛筆を置いた。合格発表は数日後だ。'],
      memory: '高校入試では難しい問題を図にして、考えを整理した。' },
    ...jhExamSubmitChoices(1),
  ],
});

export const JH_NEXT_OPPORTUNITY = scene({
  id: JH_ADMISSIONS.nextOpportunity, title: 'これからの進路', speaker: '高校の先生',
  when: [{ kind: 'experienced', eventId: JH_ADMISSIONS.exam }, FIRST_ADMISSION_FAILED],
  intro: ['どうするか、ここで一緒に考えよう。興味がある別のコースには、今から入学の手続きができるよ。',
    'もう一度試したければ、ここで問題を見直してから二次募集に申し込める。二次募集でうまくいかなかったときも、別のコースを選べるよ。'],
  prompt: '次はどうする？',
  choices: [
    { id: 'alternate', label: '今から入学できる別のコースを選ぶ', result: ['学校案内を見直し、今から選べるコースのことを考えた。'] },
    { id: 'retry', label: '問題を見直して二次募集に出願する', result: ['間違えたところを整理するために、ノートを開いた。'] },
  ],
});

function retryPracticeEffects(ability: AbilityId): LifeEffect[] {
  return [
    { kind: 'flag', flag: JH_RETRY_PRACTICE_FLAG },
    { kind: 'ability', ability, gain: 'medium', reason: '二次募集の準備' },
    { kind: 'relationship', personId: JH_HIGH_SCHOOL_TEACHER_ID, gain: 'small', reason: '二次募集の準備',
      memory: { id: 'jh.exam.retry-practice', label: '二次募集に向けて解き方を見直した' } },
  ];
}

function examFor(attempt: 1 | 2): string {
  return attempt === 1 ? JH_ADMISSIONS.exam : JH_ADMISSIONS.retryExam;
}

function applicationFor(attempt: 1 | 2): string {
  return attempt === 1 ? JH_ADMISSIONS.application : JH_ADMISSIONS.retryApplication;
}

export const JH_ADMITTED_ENROLLMENTS = ADMISSION_ATTEMPTS.flatMap(attempt => JH_COURSES.map(course => ({
  attempt, course,
  event: scene({
    id: `${JH_ADMISSIONS.schoolChoice}.admitted.${attempt}.${course.id}`, title: '入学の手続き', speaker: '高校の先生',
    when: [{ kind: 'experienced', eventId: examFor(attempt) },
      { kind: 'check-route', checkId: JH_CHECK_ID, attempt, routeId: course.id, succeeded: true }],
    intro: [`${course.name}の入学手続きができたよ。春からはこの校舎に通うことになるね。`],
    effects: [{ kind: 'flag', flag: jhEnrollmentFlag(course.id) }],
  }),
})));

export const JH_RETRY_PRACTICE = scene({
  id: JH_ADMISSIONS.retryPractice, title: '二次募集の準備', speaker: '高校の先生',
  when: [{ kind: 'chose', eventId: JH_ADMISSIONS.nextOpportunity, choiceId: 'retry' }],
  intro: ['似た問題をもう一度見る前に、最初の試験でどこから手が止まったか思い出してみよう。'],
  prompt: 'もう一度試す前に、何を整理する？',
  choices: [
    { id: 'conditions', label: '問題文で与えられた条件を一つずつ書き出す',
      result: ['先生と書き出した条件を見比べると、読み飛ばしていた行が分かった。'],
      effects: retryPracticeEffects('study') },
    { id: 'explain', label: '途中の考えを先生に説明してみる',
      result: ['先生が「そこで何を決めたの？」と聞いた。迷ったところを言葉にすると、次に確かめることが分かった。'],
      effects: retryPracticeEffects('communication') },
  ],
});

export const JH_RETRY_APPLICATION = scene({
  id: JH_ADMISSIONS.retryApplication, title: '二次募集に出願する', speaker: '高校の先生',
  when: [{ kind: 'experienced', eventId: JH_ADMISSIONS.retryPractice }, FIRST_ADMISSION_FAILED],
  intro: ['今回も、入学してからどんなふうに過ごしたいかで決めよう。最初に出願したコースも選べるよ。'],
  prompt: '二次募集では、どのコースに出願する？',
  choices: applicationChoices(2),
});

export const JH_RETRY_EXAM = scene({
  id: JH_ADMISSIONS.retryExam, title: '二次募集の試験', speaker: '試験監督',
  when: [{ kind: 'experienced', eventId: JH_ADMISSIONS.retryApplication }, FIRST_ADMISSION_FAILED],
  intro: [narrationLine('二次募集の受験番号の席に座った。'), 'では問題を配ります。三つの場面から、説明しやすいものを一つ選んでください。'],
  prompt: '最初の一行に何を書く？',
  choices: [
    { id: 'outline', label: '気づいた違いを並べ、最初に話すことを決める', noReplay: true, result: ['一つずつ比べて書き、最後に自分の結論をまとめて提出した。'] },
    { id: 'example', label: '自分が経験した似た場面を思い出す', noReplay: true, result: ['同じところと違うところを文章にして、読み直してから提出した。'] },
    ...jhExamSubmitChoices(2),
  ],
});

/** After a failed application the other courses remain open. */
export const JH_ALTERNATIVE_ENROLLMENTS = ADMISSION_ATTEMPTS.flatMap(attempt => JH_COURSES.map(rejected => ({
  attempt, rejected: rejected.id,
  event: scene({
    id: jhAlternativeEnrollmentId(rejected.id, attempt), title: '進学するコースを決める', speaker: '高校の先生',
    when: [
      { kind: 'experienced', eventId: examFor(attempt) },
      { kind: 'check-route', checkId: JH_CHECK_ID, attempt, routeId: SECOND_ROUND_ROUTE, succeeded: false },
      { kind: 'chose', eventId: applicationFor(attempt), choiceId: rejected.id },
      ...(attempt === 1 ? [{ kind: 'chose', eventId: JH_ADMISSIONS.nextOpportunity, choiceId: 'alternate' } as const] : []),
    ],
    intro: ['入学できるコースを二つ案内するよ。授業や放課後の過ごし方を思い出して決めよう。'],
    prompt: '春からどのコースで過ごす？',
    choices: JH_COURSES.filter(course => course.id !== rejected.id).map(course => ({
      id: course.id, label: `${course.name}への進学を決める`,
      result: [`春からみなと高校の${course.name}へ通う。${course.commute}`],
      memory: `みなと高校の${course.name}で高校生活を始めた。`,
      effects: [{ kind: 'flag', flag: jhEnrollmentFlag(course.id) }],
    })),
  }),
})));

export function jhAlternativeEnrollment(rejected: JhCourseId, attempt: 1 | 2 = 1): StoryEventDef {
  return JH_ALTERNATIVE_ENROLLMENTS.find(entry => entry.attempt === attempt && entry.rejected === rejected)!.event;
}

export const JH_ADMISSIONS_OPERATIONS = [
  { event: JH_ORIENTATION, trigger: { type: 'interact', eventKey: JH_ORIENTATION_ACTOR } },
  { event: JH_APPLICATION, trigger: { type: 'interact', eventKey: JH_ORIENTATION_ACTOR } },
  { event: JH_TICKET, trigger: { type: 'interact', eventKey: JH_ORIENTATION_ACTOR },
    handoff: { kind: 'receive', itemId: EXAM_TICKET_ITEM_ID, unavailable: ['受験票をかばんに入れられない。持ち物を確かめてから声をかけよう。'] } },
  { event: JH_RECEPTION, trigger: { type: 'interact', eventKey: JH_RECEPTION_ACTOR },
    handoff: { kind: 'show', itemId: EXAM_TICKET_ITEM_ID, unavailable: ['受験票を確認できません。かばんの中を確かめてください。'] } },
] as const satisfies readonly ExperienceScene[];

/** Those registering the experience can add these to the existing story event catalogue. */
export const JH_ADMISSIONS_EVENTS = [
  JH_SCHOOL_LIFE, JH_ORIENTATION, ...JH_PREPARATION.map(entry => entry.event), JH_APPLICATION, JH_TICKET, JH_RECEPTION, JH_EXAM,
  JH_NEXT_OPPORTUNITY, JH_RETRY_PRACTICE, JH_RETRY_APPLICATION, JH_RETRY_EXAM,
  ...JH_ADMITTED_ENROLLMENTS.map(entry => entry.event),
  ...JH_ALTERNATIVE_ENROLLMENTS.map(entry => entry.event),
] as const;
