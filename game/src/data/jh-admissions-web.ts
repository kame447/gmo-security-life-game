import type { WebPage } from '../phone/web/types';
import { JH_APPLICATION_ADDRESS, JH_COURSES, JH_COURSE_GUIDE_ADDRESS, jhCourseAddress, type JhCourse } from '../story/experience/jh-admissions';

const SCHOOL = 'みなと高校';
const GUIDE_LINK = { label: '3コースを比べる', href: JH_COURSE_GUIDE_ADDRESS };
export const JH_ADMISSIONS_GUIDE_ADDRESS = `${JH_APPLICATION_ADDRESS}/guide`;
const ADMISSIONS_LINK = { label: '入試案内', href: JH_ADMISSIONS_GUIDE_ADDRESS };
const SCHOOL_SEARCH_ALIASES = ['となりまち高校', 'となり町高校', 'となりまちこうこう', '隣町高等学校',
  'こうこう', '高校進学', '高校情報', '高校の情報', '高校受験', '高校入試', '高校案内', '高校選び', '志望校', '高校のコース',
  '隣町高校の情報', '隣町高校情報'];
export const VOICES_ADDRESS = 'https://school-voices.example/tonarimachi';
const VOICES_LINK = { label: '在校生の声を読む', href: VOICES_ADDRESS };

export const JH_SCHOOL_ACCESS = '隣町駅から徒歩約7分（踏切の待ち時間を除く）。駅前広場を西へ進み、西の踏切を渡って北へ。校舎前の歩道を西へ進むと正面入口です。';

/** Columns follow the order of JH_COURSES. The full descriptions are on the course pages. */
export const JH_COURSE_COMPARISON = [
  ['授業', '資料を読んで探究・発表', 'プログラミングとデザイン', '地域の行事を企画・運営'],
  ['部活の例', '文芸・吹奏楽', 'ものづくり・写真', '地域活動・陸上'],
  ['入試で見る点', '根拠を示して説明', '発想を図や手順で説明', '役割と段取りを考える'],
] as const;

function coursePage(course: JhCourse): WebPage {
  return {
    address: jhCourseAddress(course.id), title: `${SCHOOL} ${course.name}の案内`, site: SCHOOL,
    summary: course.summary,
    searchRepresentative: JH_COURSE_GUIDE_ADDRESS,
    keywords: [...SCHOOL_SEARCH_ALIASES, '隣町', '高校', course.name, '授業', '部活', '行事', '通学', '進路', '入試'],
    paragraphs: [
      `授業　${course.lessons}`,
      `部活　${course.clubs}`,
      `行事　${course.event}`,
      `通学　${JH_SCHOOL_ACCESS}`,
      `卒業後の進路例　${course.paths}`,
      `入試で見るところ　${course.examFocus}`,
    ],
    links: [{ label: `${course.name}の在校生に聞く`, href: `${VOICES_ADDRESS}/${course.id}` }, GUIDE_LINK, ADMISSIONS_LINK],
  };
}

function voicesPage(course: JhCourse): WebPage {
  return {
    address: `${VOICES_ADDRESS}/${course.id}`, title: `${course.name}の在校生に聞きました`, site: 'まちの学校だより',
    summary: '入ってから知った授業のことと、帰り道の過ごし方。',
    searchRepresentative: VOICES_ADDRESS,
    keywords: [...SCHOOL_SEARCH_ALIASES, '隣町', '高校', course.name, '在校生', '放課後', '感想'],
    paragraphs: course.voices.map(voice => `${voice.name}　「${voice.comment}」`),
    links: [{ label: `${course.name}の学校案内`, href: jhCourseAddress(course.id) }, VOICES_LINK, GUIDE_LINK],
  };
}

const admissionsGuide: WebPage = {
  address: JH_ADMISSIONS_GUIDE_ADDRESS, title: `${SCHOOL} 入試案内`, site: SCHOOL,
  summary: '志望先は、中学校の担任の先生と相談してから決めます。',
  searchRepresentative: JH_COURSE_GUIDE_ADDRESS,
  keywords: [...SCHOOL_SEARCH_ALIASES, '出願', '受験票', '募集'],
  paragraphs: [
    'このページから出願はできません。中学校で担任の先生に相談し、志望先を決めて出願します。',
    '出願後は、中学校の担任の先生から受験票を受け取ります。',
    '試験当日は、みなと高校の受付で受験票を提示してください。',
  ],
  links: [GUIDE_LINK, ...JH_COURSES.map(course => ({ label: course.name, href: jhCourseAddress(course.id) }))],
};

export const JH_ADMISSIONS_WEB_PAGES: WebPage[] = [
  {
    address: JH_COURSE_GUIDE_ADDRESS, title: `${SCHOOL} 3コースの比較`, site: SCHOOL,
    summary: '普通科・情報技術科・総合実務科。授業や部活の違いと、入試・通学の案内。',
    keywords: [...SCHOOL_SEARCH_ALIASES, '隣町', '高校', '比較', '学校案内', '受験', '入試'],
    paragraphs: ['同じ校舎に3つのコース。どのコースからも進学や就職を目指せます。', JH_SCHOOL_ACCESS],
    links: [...JH_COURSES.map(course => ({ label: course.name, href: jhCourseAddress(course.id) })), ADMISSIONS_LINK, VOICES_LINK],
  },
  ...JH_COURSES.map(coursePage),
  admissionsGuide,
  // Older messages or links can still open the original address without starting an application.
  { ...admissionsGuide, address: JH_APPLICATION_ADDRESS, exactQueries: [] },
  {
    address: VOICES_ADDRESS, title: `${SCHOOL} 在校生の声`, site: 'まちの学校だより',
    summary: '3つのコースの在校生に、授業、部活と帰り道のことを聞きました。',
    keywords: [...SCHOOL_SEARCH_ALIASES, '隣町', '高校', '在校生', '放課後', '感想'],
    paragraphs: ['地域の図書館が発行する学校だよりです。在校生に、自分のコースで覚えている一日について教えてもらいました。'],
    links: [...JH_COURSES.map(course => ({ label: `${course.name}の在校生の声`, href: `${VOICES_ADDRESS}/${course.id}` })), GUIDE_LINK],
  },
  ...JH_COURSES.map(voicesPage),
];
