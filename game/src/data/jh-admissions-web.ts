import type { WebPage } from '../phone/web/types';
import { JH_APPLICATION_ADDRESS, JH_COURSES, JH_COURSE_GUIDE_ADDRESS, jhCourseAddress, type JhCourse } from '../story/experience/jh-admissions';

const SCHOOL = '隣町高校';
const GUIDE_LINK = { label: '3コースを比べる', href: JH_COURSE_GUIDE_ADDRESS };
const SCHOOL_SEARCH_ALIASES = ['となりまち高校', 'となり町高校', 'となりまちこうこう', '隣町高等学校'];
const VOICES_ADDRESS = 'https://school-voices.example/tonarimachi';
const VOICES_LINK = { label: '在校生の声を読む', href: VOICES_ADDRESS };

function coursePage(course: JhCourse): WebPage {
  return {
    address: jhCourseAddress(course.id), title: `${SCHOOL} ${course.name}の案内`, site: SCHOOL,
    summary: course.summary,
    keywords: [...SCHOOL_SEARCH_ALIASES, '隣町', '高校', course.name, '授業', '部活', '行事', '通学', '進路', '入試'],
    paragraphs: [
      `授業　${course.lessons}`,
      `部活　${course.clubs}`,
      `行事　${course.event}`,
      `通学　${course.commute}`,
      `卒業後の進路例　${course.paths}`,
      `入試で見るところ　${course.examFocus}`,
    ],
    links: [{ label: `${course.name}の在校生に聞く`, href: `${VOICES_ADDRESS}/${course.id}` }, GUIDE_LINK],
  };
}

function voicesPage(course: JhCourse): WebPage {
  return {
    address: `${VOICES_ADDRESS}/${course.id}`, title: `${course.name}の在校生に聞きました`, site: 'まちの学校だより',
    summary: '入ってから知った授業のことと、帰り道の過ごし方。',
    keywords: [...SCHOOL_SEARCH_ALIASES, '隣町', '高校', course.name, '在校生', '放課後', '感想'],
    paragraphs: course.voices.map(voice => `${voice.name}　「${voice.comment}」`),
    links: [{ label: `${course.name}の学校案内`, href: jhCourseAddress(course.id) }, VOICES_LINK, GUIDE_LINK],
  };
}

export const JH_ADMISSIONS_WEB_PAGES: WebPage[] = [
  {
    address: JH_COURSE_GUIDE_ADDRESS, title: `${SCHOOL} 3コースの比較`, site: SCHOOL,
    summary: '普通科・情報技術科・総合実務科。授業、放課後、通学を比べてみよう。',
    keywords: [...SCHOOL_SEARCH_ALIASES, '隣町', '高校', '比較', '学校案内', '受験', '入試'],
    paragraphs: [
      '同じ校舎に3つのコースがあります。どのコースからも、大学・専門学校への進学や就職を目指せます。',
      ...JH_COURSES.map(course => `${course.name}　${course.summary} ${course.commute}`),
    ],
    links: [...JH_COURSES.map(course => ({ label: `${course.name}の授業・部活・通学`, href: jhCourseAddress(course.id) })), VOICES_LINK],
  },
  ...JH_COURSES.map(coursePage),
  {
    address: JH_APPLICATION_ADDRESS, title: `${SCHOOL} 出願手続き`, site: SCHOOL,
    summary: '出願については中学校の担任に相談してください。',
    keywords: [], exactQueries: [],
    paragraphs: ['このページから出願はできません。学校案内を参考に、中学校で担任の先生と相談して志望先を決めてください。'],
    links: [GUIDE_LINK],
  },
  {
    address: VOICES_ADDRESS, title: `${SCHOOL} 在校生の声`, site: 'まちの学校だより',
    summary: '3つのコースの在校生に、授業、部活と帰り道のことを聞きました。',
    keywords: ['隣町', '高校', '在校生', '放課後', '感想'],
    paragraphs: ['地域の図書館が発行する学校だよりです。在校生に、自分のコースで覚えている一日について教えてもらいました。'],
    links: [...JH_COURSES.map(course => ({ label: `${course.name}の在校生の声`, href: `${VOICES_ADDRESS}/${course.id}` })), GUIDE_LINK],
  },
  ...JH_COURSES.map(voicesPage),
];
