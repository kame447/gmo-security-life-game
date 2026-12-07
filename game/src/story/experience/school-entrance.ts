export const SCHOOL_ENTRANCES = {
  'story.jh.entrance': {
    facilityId: 'school',
    classroom: 'school-classroom-interior',
    gym: 'school-gym-interior',
    seat: 'school.gym.seat',
    classList: 'school.class-list',
    classroomSeat: 'school.classroom.seat',
    classmate: 'school.classmate',
    afterCeremony: ['同じクラスだね。明日の持ち物、もう確認した？', '初日はちょっと緊張したな。今日はこれで解散だって。また明日ね！'],
    homeroom: ['1年1組のみなさん、入学おめでとう。今日からこのクラスの担任です。', '分からないことや困ったことがあれば、いつでも声をかけてください。これから一年、よろしくお願いします。', 'それでは入学式へ向かいます。廊下に二列で並んで、先生についてきてください。'],
    address: [
      '新入生のみなさん、ご入学おめでとうございます。今日から、みなさんはこの中学校の一員です。',
      '新しい教科や部活動、初めて会う友達。楽しみなこともあれば、不安なこともあるでしょう。',
      '大切にしてほしいのは、分からないことをそのままにせず、自分から一歩踏み出すことです。',
      'うまくいかない日もあります。そんなときは一人で抱え込まず、先生や友達に相談してください。',
      '周りの人の考えを尊重し、互いに助け合いながら、自分の好きなことや得意なことを見つけてください。',
      'みなさんのこれからの三年間が、実りあるものになることを願っています。改めて、ご入学おめでとうございます。',
    ],
    dismissal: 'これで入学式はおしまいです。明日から、教室で会いましょう。',
  },
  'story.hs.entrance': {
    facilityId: 'high-school',
    classroom: 'high-school-interior',
    gym: 'high-school-gym-interior',
    seat: 'school.high.gym.seat',
    classList: 'high-school.class-list',
    classroomSeat: 'school.high.classroom.seat',
    classmate: 'school.high.friend',
    afterCeremony: ['同じクラスだね。明日は何を持ってくるんだっけ？ 一緒にプリントを確認しよう。', '今日はこれで解散だって。明日、教室でまた話そう。'],
    homeroom: ['1年1組のみなさん、入学おめでとう。このクラスの担任です。', '授業や学校生活で困ったことがあったら、遠慮せず相談してください。これから一年、よろしくお願いします。', '入学式は体育館で行います。廊下に二列で並んで、先生と一緒に向かいましょう。'],
    address: [
      '新入生のみなさん、ご入学おめでとうございます。新しい門出を心から歓迎します。',
      '高校生活では、学ぶ内容も、人との関わり方も、少しずつ広がっていきます。',
      'これからは、自分で考え、選び、行動する機会が増えます。目標は今すぐ決まっていなくても構いません。',
      '授業や部活動、学校行事に積極的に取り組み、さまざまな経験を通して自分の可能性を広げてください。',
      '意見の違う人とも学び合い、困ったときは周りに助けを求めることを忘れないでください。',
      '三年後、今日よりも自分に自信を持って次の道へ進めるよう、教職員一同、みなさんを支えていきます。ご入学おめでとうございます。',
    ],
    dismissal: 'これで入学式を終わります。明日からの学校生活を楽しみにしています。',
  },
} as const;

export type SchoolEntranceId = keyof typeof SCHOOL_ENTRANCES;
export type SchoolEntrancePhase = 'teacher-entry' | 'homeroom' | 'to-gym' | 'ceremony' | 'high-school-movie' | 'high-school-welcome';
export interface SchoolEntranceSequence { school: SchoolEntranceId; phase: SchoolEntrancePhase }

export function isSchoolEntrancePhase(value: unknown): value is SchoolEntrancePhase {
  return value === 'teacher-entry' || value === 'homeroom' || value === 'to-gym' || value === 'ceremony' ||
    value === 'high-school-movie' || value === 'high-school-welcome';
}

export function isSchoolEntrance(id: unknown): id is SchoolEntranceId {
  return typeof id === 'string' && Object.hasOwn(SCHOOL_ENTRANCES, id);
}
