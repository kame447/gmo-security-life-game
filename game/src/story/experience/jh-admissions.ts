export const JH_ADMISSIONS = {
  orientation: 'story.jh.admissions.orientation',
  application: 'story.jh.admissions.application',
  ticket: 'story.jh.admissions.ticket',
  reception: 'story.jh.admissions.reception',
  exam: 'story.jh.exam',
  schoolChoice: 'story.jh.admissions.enroll',
  // Keep the exam and new progress markers distinct from the old, dialogue-only career choice.
  legacyCareer: 'story.jh.career',
} as const;

export const JH_COURSE_GUIDE_ADDRESS = 'https://tonarimachi-hs.example/courses';
export const JH_COURSE_SEARCH = '隣町 高校';

export const JH_ADMISSIONS_NOTICE = {
  from: '中学校 進路指導室', fromAddress: 'career@school.example',
  subject: '進路のお知らせ　隣町高校のコース案内',
  body: '隣町高校には3つのコースがあります。授業や放課後の過ごし方を比べてから、志望先を決めましょう。出願前に相談したいことがあれば、教室で声をかけてください。',
  links: [{ label: '隣町高校のコース案内', href: JH_COURSE_GUIDE_ADDRESS }],
} as const;

export const JH_ADMISSIONS_RESULT_COPY = {
  admitted: '受験番号があった。入学の案内を開いて、最初の登校日を確かめよう。',
  secondRound: '結果の欄には番号がなかった。進路指導室から、隣町高校の二次募集で選べるコースの案内が届いた。',
} as const;

export type JhCourseId = 'academic' | 'technical' | 'applied';
// IDs match the proposed shared contract in #128.
export type JhPreparationAbility = 'study' | 'fitness' | 'creativity' | 'communication' | 'living';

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
  abilities: readonly { ability: JhPreparationAbility; weight: 'main' | 'supporting' }[];
  voices: readonly { name: string; comment: string }[];
  firstDay: {
    teacher: string;
    teacherLine: string;
    classmate: string;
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
    commute: '本町駅から隣町駅へ。改札を出たら駅前で待ち合わせ、歩道を西へ約7分。',
    paths: '大学で教育や理学を学ぶ、専門学校で編集を学ぶ、事務や販売の仕事に就くなど。',
    examFocus: '文章や資料から根拠を見つけ、自分の考えを説明する力。',
    abilities: [{ ability: 'study', weight: 'main' }, { ability: 'communication', weight: 'supporting' }],
    voices: [
      { name: '栞・1年', comment: '図書室で気になった本を借りて、翌日みんなに話す時間が好き。資料を読む宿題は思ったより多いです。' },
      { name: '奏・2年', comment: '部活が終わる時間はパートで違うので、帰りは駅で待ち合わせています。' },
    ],
    firstDay: {
      teacher: '森先生', teacherLine: '普通科の森です。最初の授業では同じ短い記事を読み、どこが気になったか聞き合いましょう。',
      classmate: '栞', classmateLine: '駅前で会ったよね。昼休みに図書室を見に行かない？ おすすめの棚があるんだ。',
      clubLine: '文芸部です。文化祭に置く短編集、一人一ページから参加できます。',
    },
  },
  {
    id: 'technical', name: '情報技術科',
    summary: '試作品を作り、使う人の意見で作り直す授業。作品の見せ方や仕組みを考えたい人へ。',
    lessons: 'プログラミングとデザインを学び、班で町の案内図や小さなアプリを作ります。',
    clubs: 'ものづくり部は小型ロボットを制作。写真部は他のコースの生徒と合同です。',
    event: '試作品の公開日には来場者に操作してもらい、次に直すところを記録します。',
    commute: '本町駅から隣町駅へ。駅前の歩道を通り、学校前の案内板を目印に約8分。',
    paths: '大学で情報やデザインを学ぶ、専門学校で映像制作を学ぶ、制作や設備の仕事に就くなど。',
    examFocus: '仕組みを順に考え、思いついた案を図や手順にして伝える力。',
    abilities: [{ ability: 'creativity', weight: 'main' }, { ability: 'study', weight: 'main' }, { ability: 'living', weight: 'supporting' }],
    voices: [
      { name: '凪・1年', comment: '教わる前はコードを書いたことがありませんでした。案内図の字が小さいと指摘されて、班で地図から直しました。' },
      { name: '郁・2年', comment: '公開日の前は試作品の修正で少し残ることも。部活の日とは分けて予定を立てています。' },
    ],
    firstDay: {
      teacher: '佐伯先生', teacherLine: '情報技術科の佐伯です。最初は、駅からここまでの道を初めて来る人にどう案内するか考えてみましょう。',
      classmate: '凪', classmateLine: '案内板の場所、地図で見たより分かりやすかったね。次の授業、同じ班になったらよろしく。',
      clubLine: 'ものづくり部です。今は段ボールのコースを走る車を作っています。放課後に見に来てね。',
    },
  },
  {
    id: 'applied', name: '総合実務科',
    summary: '地域の行事を、役割分担から当日の運営まで体験する授業。人や町と関わりたい人へ。',
    lessons: '地域の施設を見学し、スポーツ体験会や商店街の催しの準備を班で進めます。',
    clubs: '地域活動部は駅前の催しを手伝い、陸上部は種目ごとに練習します。',
    event: '駅前の交流会では、受付、道案内、用具の貸し出しを交代で担当します。',
    commute: '本町駅から隣町駅へ。駅前広場で班の仲間と合流し、学校まで約9分。',
    paths: '大学で地域政策や健康を学ぶ、専門学校で福祉を学ぶ、サービスや運営の仕事に就くなど。',
    examFocus: '相手の話を聞いて役割を決め、段取りを組んで動く力。',
    abilities: [{ ability: 'fitness', weight: 'main' }, { ability: 'communication', weight: 'main' }, { ability: 'living', weight: 'supporting' }],
    voices: [
      { name: '澪・1年', comment: '体験会で受付をしたとき、小さい子が迷わないよう机の向きを変えました。外で動く日も、記録をまとめる日もあります。' },
      { name: '陸・2年', comment: '催しのある日は早めの電車です。朝が苦手なので、駅前広場で班の人と待ち合わせています。' },
    ],
    firstDay: {
      teacher: '高瀬先生', teacherLine: '総合実務科の高瀬です。駅前の交流会では係を交代します。今日は班で最初に担当したい仕事を話しましょう。',
      classmate: '澪', classmateLine: '広場で待っててくれてありがとう。私は受付をやってみたいけど、道案内の係も気になるな。',
      clubLine: '地域活動部です。今度の駅前の催し、来場者に配る地図を一緒に折りませんか？',
    },
  },
];

export function jhCourseAddress(id: JhCourseId): string {
  return `${JH_COURSE_GUIDE_ADDRESS}/${id}`;
}
