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
    address: ['新入生のみなさん、入学おめでとう。', '新しい友達と、たくさんのことを学んでください。'],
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
    address: ['入学おめでとう。高校の3年間はあっという間です。', '自分が何をしたいのか、考えながら過ごしてください。'],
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
