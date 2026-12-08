import { JH_ADMISSIONS_GUIDE_ADDRESS, JH_COURSE_COMPARISON, JH_SCHOOL_ACCESS, VOICES_ADDRESS } from '../data/jh-admissions-web';
import type { WebPage } from '../phone/web/types';
import { HS_CAREER_GUIDE_ADDRESS } from '../story/experience/hs-career-flow';
import {
  JH_APPLICATION_ADDRESS, JH_COURSE_GUIDE_ADDRESS, JH_COURSES, jhCourseAddress, type JhCourse,
} from '../story/experience/jh-admissions';
import { webElement as el, webLink as link } from './phone-web-elements';
import { schoolCourseArt, SCHOOL_COURSE_ART_LABELS } from './phone-web-school-art';

function campusArt(): HTMLCanvasElement {
  const canvas = el('canvas', 'school-campus-art');
  canvas.width = 96;
  canvas.height = 64;
  canvas.setAttribute('aria-hidden', 'true');
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  const rect = (color: string, x: number, y: number, width: number, height: number) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, width, height);
  };
  rect('#d5e8ee', 0, 0, 96, 64);
  rect('#fff9eb', 12, 8, 20, 4);
  rect('#fff9eb', 17, 5, 9, 7);
  rect('#fff9eb', 67, 12, 17, 3);
  rect('#92b481', 0, 48, 96, 16);
  rect('#5b7472', 17, 22, 62, 30);
  rect('#c2cbcb', 19, 24, 58, 26);
  rect('#718b84', 15, 20, 66, 5);
  rect('#e5e8db', 34, 16, 28, 5);
  for (const x of [23, 34, 54, 65]) {
    for (const y of [29, 38]) {
      rect('#45657a', x, y, 8, 6);
      rect('#abcdd6', x + 1, y + 1, 6, 2);
    }
  }
  rect('#45657a', 44, 38, 8, 12);
  rect('#e2dfcd', 42, 50, 12, 14);
  for (const x of [6, 82]) {
    rect('#78694e', x + 3, 45, 3, 9);
    rect('#527b57', x, 38, 9, 11);
    rect('#71975f', x + 2, 35, 6, 7);
  }
  return canvas;
}

function schoolNav(address: string, open: (href: string) => void): HTMLElement {
  const nav = el('nav', 'school-nav');
  nav.setAttribute('aria-label', 'みなと高校のサイト内ナビゲーション');
  for (const [label, href] of [['コース一覧', JH_COURSE_GUIDE_ADDRESS], ['入試案内', JH_ADMISSIONS_GUIDE_ADDRESS]]) {
    if (address === href) {
      const current = el('span', 'school-nav-current', label);
      current.setAttribute('aria-current', 'page');
      nav.append(current);
    } else {
      nav.append(link(label, href, open));
    }
  }
  return nav;
}

function comparison(caption: string, columns: readonly { name: string; id: string }[],
  rows: readonly (readonly string[])[]): HTMLTableElement {
  const table = el('table', 'school-comparison');
  table.createCaption().textContent = caption;
  const headings = table.createTHead().insertRow();
  headings.append(el('td', '', '比較項目'));
  for (const course of columns) {
    const cell = el('th', `school-course-${course.id}`);
    cell.scope = 'col';
    cell.textContent = course.name;
    headings.append(cell);
  }
  const body = table.createTBody();
  for (const [label, ...values] of rows) {
    const row = body.insertRow();
    const heading = el('th', '', label);
    heading.scope = 'row';
    row.append(heading, ...values.map(value => el('td', '', value)));
  }
  return table;
}

const HS_CAREER_COLUMNS = [
  { id: 'academic', name: '大学' },
  { id: 'technical', name: '専門学校' },
  { id: 'applied', name: '就職' },
] as const;

function renderCareerGuide(page: WebPage): HTMLElement {
  const root = el('article', 'phone-web-page school-site');
  const header = el('header', 'school-site-header');
  header.append(el('p', 'school-name', page.site));

  const hero = el('div', 'school-hero school-hero-guide');
  const intro = el('div', '');
  intro.append(el('h1', 'phone-web-title', '卒業後の進路案内'),
    el('p', '', page.summary));
  hero.append(intro, campusArt());

  const body = el('div', 'school-site-body');
  const highlights = el('div', 'school-course-highlights');
  for (const route of HS_CAREER_COLUMNS) {
    const card = el('div', 'school-course-highlight');
    card.append(schoolCourseArt(route.id, true, 'university'), el('strong', '', route.name));
    highlights.append(card);
  }
  body.append(
    highlights,
    comparison('進路比較表', HS_CAREER_COLUMNS, [
      ['一日の例', '講義を受け、資料を読んで課題を進める', '実習で作品を作り、工夫を説明する', '先輩と接客や売り場づくりを練習する'],
      ['候補の例', '情報・経済・教育', '制作を学ぶコース', '地域の店の新人研修'],
      ['確認すること', '学費・通学時間', '学費・材料費・通学時間', '勤務時間・休日・通勤時間'],
    ]),
    schoolSection('希望調査と面談', '希望調査の回答は応募ではありません。未定のまま相談でき、面談で別の候補を選べます。'),
    schoolSection('高校でできる準備', '2階特別教室棟の図書室でアオイと無料で練習できます。参考書は隣町の本屋で購入できます。担任に相談するなら、1階特別教室棟の進路相談室へ。'),
  );
  root.append(header, hero, body);
  return root;
}

function courseHighlights(open: (href: string) => void): HTMLElement {
  const list = el('div', 'school-course-highlights');
  for (const course of JH_COURSES) {
    const button = link(course.name, jhCourseAddress(course.id), open, 'school-course-highlight');
    button.prepend(schoolCourseArt(course.id, true));
    button.setAttribute('aria-label', course.name + 'の詳しい案内');
    list.append(button);
  }
  return list;
}

function courseSections(course: JhCourse): HTMLElement[] {
  return [
    ['授業', course.lessons], ['部活動', course.clubs], ['学校行事', course.event],
    ['卒業後の進路例', course.paths], ['入試で見る点', course.examFocus],
  ].map(([title, description]) => schoolSection(title, description));
}

function schoolSection(title: string, description: string): HTMLElement {
  const section = el('section', 'school-course-section');
  section.append(el('h2', '', title), el('p', '', description));
  return section;
}

function admissions(page: WebPage, open: (href: string) => void): HTMLElement[] {
  const steps = el('ol', 'school-admissions-steps');
  for (const [index, title] of ['志望先の相談と出願', '受験票の受け取り', '当日の受付'].entries()) {
    const step = el('li', '');
    step.append(el('h3', '', title), el('p', '', page.paragraphs[index]));
    steps.append(step);
  }
  const courses = el('ul', 'school-course-admissions');
  for (const course of JH_COURSES) {
    const item = el('li', '');
    item.append(link(course.name, jhCourseAddress(course.id), open), el('p', '', course.examFocus));
    courses.append(item);
  }
  return [el('h2', '', '出願から試験当日まで'), steps, el('h2', '', 'コース別の入試で見る点'), courses];
}

/** 在校生の吹き出し。名前の頭文字を丸いアイコンにし、コースの色で縁取る。 */
function voiceBubble(voice: { name: string; comment: string }, courseId: string): HTMLElement {
  const item = el('li', `voices-item voices-course-${courseId}`);
  const icon = el('span', 'voices-icon', voice.name.slice(0, 1));
  icon.setAttribute('aria-hidden', 'true');
  const bubble = el('div', 'voices-bubble');
  bubble.append(el('p', 'voices-name', voice.name), el('p', 'voices-comment', `「${voice.comment}」`));
  item.append(icon, bubble);
  return item;
}

function voicesCard(course: JhCourse, open: (href: string) => void, full: boolean): HTMLElement {
  const card = el('section', `voices-card voices-course-${course.id}`);
  const head = el('div', 'voices-card-head');
  const art = schoolCourseArt(course.id, true);
  art.classList.add('voices-card-art');
  head.append(art, el('h2', '', course.name));
  const list = el('ul', 'voices-list');
  for (const voice of full ? course.voices : course.voices.slice(0, 1)) list.append(voiceBubble(voice, course.id));
  card.append(head, list);
  if (!full) card.append(link(`${course.name}の在校生の声をもっと読む`, `${VOICES_ADDRESS}/${course.id}`, open, 'voices-more'));
  return card;
}

/**
 * 「まちの学校だより」の在校生の声。3コースの比較のページと同じく、見出し・イラスト・カードで見せる
 * （2026-12-08 のテストプレイで「簡素すぎる」と指摘があったため）。
 */
function renderSchoolVoices(page: WebPage, open: (href: string) => void): HTMLElement | null {
  const course = JH_COURSES.find(course => page.address === `${VOICES_ADDRESS}/${course.id}`);
  if (page.address !== VOICES_ADDRESS && !course) return null;
  const root = el('article', 'phone-web-page school-site voices-site');
  const header = el('header', 'school-site-header');
  const nav = el('nav', 'school-nav');
  nav.setAttribute('aria-label', '学校だよりのナビゲーション');
  if (course) nav.append(link('在校生の声', VOICES_ADDRESS, open));
  else { const current = el('span', 'school-nav-current', '在校生の声'); current.setAttribute('aria-current', 'page'); nav.append(current); }
  nav.append(link('3コース', JH_COURSE_GUIDE_ADDRESS, open));
  header.append(el('p', 'school-name', page.site), nav);
  const hero = el('div', 'school-hero school-hero-guide voices-hero');
  const intro = el('div', '');
  intro.append(el('p', 'voices-kicker', 'みなと高校'), el('h1', 'phone-web-title', course ? `${course.name}の在校生に聞きました` : '在校生の声'),
    el('p', '', course ? page.summary : page.paragraphs[0]));
  hero.append(intro, course ? schoolCourseArt(course.id) : campusArt());
  const body = el('div', 'school-site-body');
  if (course) {
    body.append(voicesCard(course, open, true));
    const more = el('div', 'voices-links');
    more.append(link(`${course.name}の学校案内`, jhCourseAddress(course.id), open),
      ...JH_COURSES.filter(other => other.id !== course.id).map(other => link(`${other.name}の在校生の声`, `${VOICES_ADDRESS}/${other.id}`, open)));
    body.append(more);
  } else {
    body.append(el('p', 'voices-lead', page.summary), ...JH_COURSES.map(item => voicesCard(item, open, false)));
    const more = el('div', 'voices-links');
    more.append(link('3コースを比べる（みなと高校のサイト）', JH_COURSE_GUIDE_ADDRESS, open));
    body.append(more);
  }
  root.append(header, hero, body);
  return root;
}

export function renderSchoolWebsite(page: WebPage, open: (href: string) => void): HTMLElement | null {
  if (page.address === HS_CAREER_GUIDE_ADDRESS) return renderCareerGuide(page);
  const voices = renderSchoolVoices(page, open);
  if (voices) return voices;
  const isGuide = page.address === JH_COURSE_GUIDE_ADDRESS;
  const isAdmissions = page.address === JH_ADMISSIONS_GUIDE_ADDRESS || page.address === JH_APPLICATION_ADDRESS;
  const course = JH_COURSES.find(course => jhCourseAddress(course.id) === page.address);
  if (!isGuide && !isAdmissions && !course) return null;

  const root = el('article', 'phone-web-page school-site');
  const header = el('header', 'school-site-header');
  header.append(el('p', 'school-name', page.site), schoolNav(isAdmissions ? JH_ADMISSIONS_GUIDE_ADDRESS : page.address, open));
  const hero = el('div', `school-hero${isGuide ? ' school-hero-guide' : ''}`);
  const intro = el('div', '');
  intro.append(el('h1', 'phone-web-title', course?.name ?? (isGuide ? '3コースの比較' : '入試案内')),
    el('p', '', isGuide ? page.paragraphs[0] : page.summary));
  hero.append(intro);
  if (isGuide || isAdmissions) hero.append(campusArt());
  if (isAdmissions) hero.classList.add('school-hero-guide');
  if (course) {
    const photo = el('figure', 'school-course-photo');
    photo.append(schoolCourseArt(course.id), el('figcaption', '', SCHOOL_COURSE_ART_LABELS[course.id]));
    hero.append(photo);
  }

  const body = el('div', 'school-site-body');
  if (course) body.append(...courseSections(course));
  else if (isGuide) body.append(courseHighlights(open), comparison('コース比較表', JH_COURSES, JH_COURSE_COMPARISON));
  else body.append(...admissions(page, open));
  body.append(schoolSection('通学・アクセス', JH_SCHOOL_ACCESS));

  const independent = page.links.find(item => new URL(item.href).origin !== new URL(page.address).origin);
  if (independent) {
    const aside = el('aside', 'school-independent');
    aside.append(el('h2', '', 'まちの学校だより'), link(independent.label, independent.href, open));
    body.append(aside);
  }
  root.append(header, hero, body);
  return root;
}
