import type { LifeState } from '../../events/life-state';
import type { LifeCheckDef, LifeCheckResult } from '../../life';
import { NEIGHBOR_PLAN } from '../../world/towns/neighbor-plan';

export const JH_ADMISSIONS = {
  schoolLife: 'story.jh.admissions.school-life',
  orientation: 'story.jh.admissions.orientation',
  application: 'story.jh.admissions.application',
  ticket: 'story.jh.admissions.ticket',
  reception: 'story.jh.admissions.reception',
  exam: 'story.jh.admissions.exam',
  schoolChoice: 'story.jh.admissions.enroll',
  nextOpportunity: 'story.jh.admissions.next-opportunity',
  retryPractice: 'story.jh.admissions.retry-practice',
  retryApplication: 'story.jh.admissions.retry-application',
  retryExam: 'story.jh.admissions.retry-exam',
  // The old dialogue choices are still evaluated with their original catalogue definitions.
  legacyCareer: 'story.jh.career',
  legacyExam: 'story.jh.exam',
} as const;

export const JH_COURSE_GUIDE_ADDRESS = 'https://tonarimachi-hs.example/courses';
export const JH_APPLICATION_ADDRESS = 'https://tonarimachi-hs.example/admissions';
export const JH_COURSE_SEARCH = '隣町 高校';
export const JH_CHECK_ID = 'story.jh.admissions.check';
export const JH_GUIDE_READ_FLAG = 'jh.admissions.guide-read';
export const JH_RETRY_PRACTICE_FLAG = 'jh.admissions.retry-practice';
export const JH_HIGH_SCHOOL_TEACHER_ID = 'school.high-school.teacher';


export const JH_ADMISSIONS_NOTICE = {
  from: '中学校 進路指導室', fromAddress: 'career@school.example',
  subject: '進路のお知らせ　隣町高校のコース案内',
  body: '隣町高校には3つのコースがあります。授業や放課後の過ごし方を比べてから、志望先を決めましょう。出願前に相談したいことがあれば、教室で声をかけてください。',
  links: [{ label: '隣町高校のコース案内', href: JH_COURSE_GUIDE_ADDRESS }],
} as const;

export type JhCourseId = 'academic' | 'technical' | 'applied';

export interface JhCourse {
  id: JhCourseId;
  name: string;
  summary: string;
  lessons: string;
  clubs: string;
  event: string;
  commute: string;
  paths: string;
  examFocus: string;
  abilities: NonNullable<LifeCheckDef['abilities']>;
  voices: readonly { name: string; comment: string }[];
  firstDay: {
    meeting: { x: number; y: number; label: string };
    teacher: string;
    teacherLine: string;
    /** 登校中に会う同級生。名前はハル・アオイと同じくカタカナ。 */
    classmate: string;
    /** 同級生の見た目（高校の制服）。 */
    classmateSprite: 'hs-student' | 'hs-student-girl';
    classmateLine: string;
    clubLine: string;
  };
}

/** Course names, walking times and classmates are provisional playtest content. */
export const JH_COURSES: readonly JhCourse[] = [
  {
    id: 'academic', name: '普通科',
    summary: '本や資料から問いを立てて、仲間と確かめる授業。図書室での調べものや発表が好きな人へ。',
    lessons: '国語・数学・理科などを幅広く学び、少人数で一つの題材を調べて発表します。',
    clubs: '文芸部は短編の冊子を制作。吹奏楽部では初心者と経験者が一緒に練習します。',
    event: '探究発表会では、同じ資料を読んだ人たちの結論が違う理由を話し合います。',
    commute: '本町駅から隣町駅へ。西の踏切を渡り、歩道を通って学校まで約7分。',
    paths: '大学で教育や理学を学ぶ、専門学校で編集を学ぶ、事務や販売の仕事に就くなど。',
    examFocus: '文章や資料から根拠を見つけ、自分の考えを説明する力。',
    abilities: [{ ability: 'study', weight: 'main' }, { ability: 'communication', weight: 'supporting' }],
    voices: [
      { name: 'シオリ・1年', comment: '図書室で気になった本を借りて、翌日みんなに話す時間が好き。資料を読む宿題は思ったより多いです。' },
      { name: '奏・2年', comment: '部活が終わる時間はパートで違うので、帰りは駅で待ち合わせています。' },
    ],
    firstDay: {
      meeting: { ...NEIGHBOR_PLAN.commuteMeetings.academic, label: '西の踏切' },
      teacher: '森先生', teacherLine: '普通科の森です。最初の授業では同じ短い記事を読み、どこが気になったか聞き合いましょう。',
      classmate: 'シオリ', classmateSprite: 'hs-student-girl', classmateLine: '昼休みに図書室を見に行かない？ おすすめの棚があるんだ。',
      clubLine: '放課後は文芸部が文化祭の短編集を作っています。一人一ページから参加できますよ。',
    },
  },
  {
    id: 'technical', name: '情報技術科',
    summary: '試作品を作り、使う人の意見で作り直す授業。作品の見せ方や仕組みを考えたい人へ。',
    lessons: 'プログラミングとデザインを学び、班で町の案内図や小さなアプリを作ります。',
    clubs: 'ものづくり部は小型ロボットを制作。写真部は他のコースの生徒と合同です。',
    event: '試作品の公開日には来場者に操作してもらい、次に直すところを記録します。',
    commute: '本町駅から隣町駅へ。東の踏切を渡り、学校前の案内板を目印に約8分。',
    paths: '大学で情報やデザインを学ぶ、専門学校で映像制作を学ぶ、制作や設備の仕事に就くなど。',
    examFocus: '仕組みを順に考え、思いついた案を図や手順にして伝える力。',
    abilities: [{ ability: 'creativity', weight: 'main' }, { ability: 'study', weight: 'supporting' }, { ability: 'living', weight: 'supporting' }],
    voices: [
      { name: 'ナギ・1年', comment: '教わる前はコードを書いたことがありませんでした。案内図の字が小さいと指摘されて、班で地図から直しました。' },
      { name: '郁・2年', comment: '公開日の前は試作品の修正で少し残ることも。部活の日とは分けて予定を立てています。' },
    ],
    firstDay: {
      meeting: { ...NEIGHBOR_PLAN.commuteMeetings.technical, label: '東の踏切' },
      teacher: '佐伯先生', teacherLine: '情報技術科の佐伯です。最初は、駅からここまでの道を初めて来る人にどう案内するか考えてみましょう。',
      classmate: 'ナギ', classmateSprite: 'hs-student', classmateLine: '明日もこの踏切で待ち合わせて、一緒に学校へ行かない？ 同じ班になったらよろしく。',
      clubLine: 'ものづくり部では段ボールのコースを走る車を作っています。気になった人は放課後に見に行ってみましょう。',
    },
  },
  {
    id: 'applied', name: '総合実務科',
    summary: '地域の行事を、役割分担から当日の運営まで体験する授業。人や町と関わりたい人へ。',
    lessons: '地域の施設を見学し、スポーツ体験会や商店街の催しの準備を班で進めます。',
    clubs: '地域活動部は駅前の催しを手伝い、陸上部は種目ごとに練習します。',
    event: '駅前の交流会では、受付、道案内、用具の貸し出しを交代で担当します。',
    commute: '本町駅から隣町駅へ。駅前広場を通り、西の踏切から学校まで約9分。',
    paths: '大学で地域政策や健康を学ぶ、専門学校で福祉を学ぶ、サービスや運営の仕事に就くなど。',
    examFocus: '相手の話を聞いて役割を決め、段取りを組んで動く力。',
    abilities: [{ ability: 'fitness', weight: 'main' }, { ability: 'communication', weight: 'main' }, { ability: 'living', weight: 'supporting' }],
    voices: [
      { name: 'ミオ・1年', comment: '体験会で受付をしたとき、小さい子が迷わないよう机の向きを変えました。外で動く日も、記録をまとめる日もあります。' },
      { name: '陸・2年', comment: '催しのある日は早めの電車です。朝が苦手なので、駅前広場で班の人と待ち合わせています。' },
    ],
    firstDay: {
      meeting: { ...NEIGHBOR_PLAN.commuteMeetings.applied, label: '駅前広場' },
      teacher: '高瀬先生', teacherLine: '総合実務科の高瀬です。駅前の交流会では係を交代します。今日は班で最初に担当したい仕事を話しましょう。',
      classmate: 'ミオ', classmateSprite: 'hs-student-girl', classmateLine: '駅前の交流会では、受付や道案内をするんだって。どんな係がいいかな。',
      clubLine: '地域活動部は駅前の催しで地図を配ります。放課後、一緒に準備する人を募集していますよ。',
    },
  },
];

/** Both friends can cross paths at the shared campus, whatever course the player enters. */
export const JH_FIRST_DAY_FRIENDS = [
  {
    personId: 'school.junior-high.classmate', name: 'アオイ', eventKey: 'school.high.friend',
    lines: ['おはよう。高校でも同じ校舎だね。図書室をのぞくときは声をかけて。'],
    sharedMemory: { id: 'jh.exam.study-together', lines: ['試験の前に描いた速さの図、今もノートに残してあるよ。また分からないところを教え合おう。'] },
  },
  {
    personId: 'town.park.friend', name: 'ハル', eventKey: 'school.high.club',
    lines: ['来たね！ 帰りの電車が同じだったら、部活の見学どうだったか話そうよ。'],
    sharedMemory: { id: 'jh.exam.friend', lines: ['公園で話した部活、今日見学に行ってくる。帰りの電車で、どんなところだったか教えるね。'] },
  },
] as const;

export function jhCourseAddress(id: JhCourseId): string {
  return `${JH_COURSE_GUIDE_ADDRESS}/${id}`;
}

export function jhAlternativeEnrollmentId(rejected: JhCourseId, attempt: 1 | 2 = 1): string {
  return `${JH_ADMISSIONS.schoolChoice}.alternate.${attempt}.${rejected}`;
}

export function jhEnrollmentFlag(courseId: JhCourseId): string {
  return `jh.admissions.enrolled.${courseId}`;
}

/** An application commits the result, but it is read only after its exam is complete. */
export function jhRevealedAdmission(state: Pick<LifeState, 'experienced' | 'checkResult'>): LifeCheckResult | undefined {
  if (state.experienced(JH_ADMISSIONS.retryExam)) return state.checkResult(JH_CHECK_ID, 2);
  if (state.experienced(JH_ADMISSIONS.exam)) return state.checkResult(JH_CHECK_ID, 1);
}

export function jhEnrolledCourse(state: Pick<LifeState, 'experienced' | 'checkResult'>,
  choices: Readonly<Record<string, string>>): JhCourse | undefined {
  const result = jhRevealedAdmission(state);
  const alternate = JH_COURSES.map(course => choices[jhAlternativeEnrollmentId(course.id, result?.attempt === 2 ? 2 : 1)]).find(Boolean);
  return JH_COURSES.find(course => course.id === (alternate ?? (result?.succeeded ? result.routeId : undefined)));
}

export function jhAdmissionResultNotice({ attempt, succeeded, choiceId }: Pick<LifeCheckResult, 'attempt' | 'succeeded' | 'choiceId'>) {
  const course = succeeded ? JH_COURSES.find(candidate => candidate.id === choiceId) : undefined;
  const round = attempt === 1 ? '高校入試' : '二次募集';
  const body = course
    ? `${course.name}に合格しました。受付で入学の手続きを案内します。`
    : attempt === 1
      ? '今回の出願は不合格でした。受付で、別のコースへ進む手続きか、準備をして二次募集に出願する手続きを選べます。'
      : '今回の出願は不合格でした。受付で、入学を受け付けている別のコースを選べます。';
  return {
    id: `${JH_CHECK_ID}.result.${attempt}.${course?.id ?? 'second-round'}`,
    from: '隣町高校 入試係', fromAddress: 'admissions@tonarimachi-hs.example',
    subject: `${round}の結果`, body,
  };
}
