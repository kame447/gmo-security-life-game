export const SCHOOL_ENTRANCES = {
  'story.jh.entrance': {
    facilityId: 'school',
    classroom: 'school-classroom-interior',
    gym: 'school-gym-interior',
    seat: 'school.gym.seat',
    classList: 'school.class-list',
    classroomSeat: 'school.classroom.seat',
    classmate: 'school.classmate',
    afterCeremony: ['同じクラスになったね。私はアオイ。明日は一緒に教室まで行かない？', '初日って緊張したけど、話せてよかった。放課後はここで解散だって。また明日ね！'],
    homeroom: ['1年1組のみなさん、はじめまして。担任です。', '式は体育館で行います。1階の廊下から体育館へ行き、1年1組の席に座ってください。'],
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
    afterCeremony: ['同じクラスだね。明日は何を持ってくるんだっけ？ 一緒にプリントを確認しよう。', 'ありがとう！ 今日はこれで解散だって。明日、教室でまた話そう。'],
    homeroom: ['ホームルームを始めます。入学式の会場は体育館です。', '1階の廊下から体育館へ向かい、1年1組の席に座ってください。'],
    address: ['入学おめでとう。高校の3年間はあっという間です。', '自分が何をしたいのか、考えながら過ごしてください。'],
    dismissal: 'これで入学式を終わります。明日からの学校生活を楽しみにしています。',
  },
} as const;

export type SchoolEntranceId = keyof typeof SCHOOL_ENTRANCES;

export function isSchoolEntrance(id: unknown): id is SchoolEntranceId {
  return typeof id === 'string' && Object.hasOwn(SCHOOL_ENTRANCES, id);
}
