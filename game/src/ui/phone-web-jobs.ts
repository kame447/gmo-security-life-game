import { UNIV_JOBS, UNIV_RECRUITMENT_ADDRESS } from '../data/univ-career-web';
import { ABILITY_LABELS, type AbilityId } from '../life/types';
import type { WebPage } from '../phone/web/types';
import { webElement as el, webFacts, webLink as link } from './phone-web-elements';

/**
 * 「隣町 就職」で出てくる求人のページ（2026-12-08 のテストプレイの指摘：作りが簡素すぎた）。
 * 学校のページと同じく、見出しの帯・大きな見出しと絵・会社ごとのカード・比較表・先輩の声で見せる。
 * 文章はゲームのデータ（UNIV_JOBS、UNIV_CAREER_WEB_PAGES）のまま使う。
 */
type Job = (typeof UNIV_JOBS)[number];

const ABILITY_NAMES: Readonly<Record<AbilityId, string>> = ABILITY_LABELS;

/** 会社ごとの色と、カードに描く小さな絵。 */
const JOB_LOOK: Record<string, { color: string; paper: string; icon: (c: CanvasRenderingContext2D) => void }> = {
  it: { color: '#2f5f8f', paper: '#e8f0f8', icon: c => {
    R(c, '#3d4b5c', 4, 5, 24, 16); R(c, '#9fd0f0', 6, 7, 20, 12); R(c, '#ffffff', 8, 9, 9, 2); R(c, '#ffffff', 8, 13, 14, 2);
    R(c, '#3d4b5c', 14, 21, 4, 3); R(c, '#3d4b5c', 9, 24, 14, 2);
  } },
  local: { color: '#3f7a4c', paper: '#e9f3ea', icon: c => {
    R(c, '#c9b48a', 5, 10, 16, 16); R(c, '#8a6a44', 3, 7, 20, 4); R(c, '#7fa9c9', 8, 14, 4, 4); R(c, '#7fa9c9', 14, 14, 4, 4);
    R(c, '#6b4a2e', 11, 20, 4, 6); R(c, '#e0a33a', 22, 12, 3, 12); R(c, '#9a9b98', 20, 10, 7, 3);
  } },
  service: { color: '#a3592f', paper: '#f8eee6', icon: c => {
    R(c, '#e8d9c0', 4, 9, 24, 16); R(c, '#a3592f', 2, 6, 28, 4); R(c, '#f2c94c', 7, 13, 6, 6); R(c, '#6fbf73', 19, 13, 6, 6);
    R(c, '#5a3b2e', 13, 19, 6, 6); R(c, '#ffffff', 10, 3, 12, 3);
  } },
};

function R(c: CanvasRenderingContext2D, color: string, x: number, y: number, w: number, h: number): void {
  c.fillStyle = color; c.fillRect(x, y, w, h);
}

function jobIcon(job: Job, size = 32): HTMLCanvasElement {
  const canvas = el('canvas', 'jobs-icon');
  canvas.width = 32; canvas.height = 32;
  canvas.style.width = canvas.style.height = `${size}px`;
  canvas.setAttribute('aria-hidden', 'true');
  const c = canvas.getContext('2d');
  if (c) JOB_LOOK[job.id]?.icon(c);
  return canvas;
}

/** 案内ページの見出しの絵：駅前の通りに3つの会社が並ぶ。 */
function streetArt(): HTMLCanvasElement {
  const canvas = el('canvas', 'jobs-hero-art');
  canvas.width = 96; canvas.height = 64;
  canvas.setAttribute('aria-hidden', 'true');
  const c = canvas.getContext('2d');
  if (!c) return canvas;
  R(c, '#cfe8f5', 0, 0, 96, 40); R(c, '#ffffff', 10, 8, 14, 3); R(c, '#ffffff', 60, 12, 18, 3);
  R(c, '#b8b2a2', 0, 48, 96, 16); R(c, '#9e9888', 0, 48, 96, 2);
  const building = (x: number, w: number, h: number, wall: string, roof: string, glass: string) => {
    R(c, wall, x, 48 - h, w, h); R(c, roof, x - 1, 48 - h - 3, w + 2, 3);
    for (let yy = 48 - h + 4; yy < 42; yy += 7) for (let xx = x + 3; xx < x + w - 3; xx += 6) R(c, glass, xx, yy, 3, 4);
  };
  building(4, 26, 30, '#e8f0f8', '#2f5f8f', '#7fa9c9');
  building(36, 24, 22, '#e9f3ea', '#3f7a4c', '#7fa9c9');
  building(66, 26, 26, '#f8eee6', '#a3592f', '#f2c94c');
  R(c, '#5a5d60', 0, 56, 96, 1);
  return canvas;
}

function section(title: string, ...content: (string | HTMLElement)[]): HTMLElement {
  const box = el('section', 'school-course-section');
  box.append(el('h2', '', title), ...content.map(item => typeof item === 'string' ? el('p', '', item) : item));
  return box;
}

function siteHeader(name: string, open: (href: string) => void, current?: string): HTMLElement {
  const header = el('header', 'school-site-header');
  const nav = el('nav', 'school-nav');
  nav.append(current === 'portal' ? el('span', 'school-nav-current', '求人一覧') : link('求人一覧', UNIV_RECRUITMENT_ADDRESS, open));
  header.append(el('p', 'school-name', name), nav);
  return header;
}

function jobCard(job: Job, open: (href: string) => void): HTMLElement {
  const look = JOB_LOOK[job.id];
  const card = el('section', `jobs-card jobs-${job.id}`);
  card.style.setProperty('--job-color', look.color); card.style.setProperty('--job-paper', look.paper);
  const head = el('div', 'jobs-card-head');
  const title = el('div', '');
  title.append(el('span', 'jobs-badge', job.field), el('h2', '', job.employer));
  head.append(jobIcon(job), title);
  card.append(head, webFacts([['仕事内容', job.work], ['研修', job.training], ['勤務の形', job.schedule]], 'jobs-facts'),
    link(`${job.employer}の募集を詳しく見る`, job.address, open, 'jobs-more'));
  return card;
}

function comparison(): HTMLTableElement {
  const table = el('table', 'school-comparison jobs-comparison');
  table.createCaption().textContent = '3社を同じ項目で比べる';
  const head = table.createTHead().insertRow();
  head.append(el('td', '', '比較項目'));
  for (const job of UNIV_JOBS) {
    const cell = el('th', ''); cell.scope = 'col'; cell.textContent = job.employer;
    cell.style.background = JOB_LOOK[job.id].paper; head.append(cell);
  }
  const body = table.createTBody();
  const rows: [string, (job: Job) => string][] = [
    ['分野', job => job.field],
    ['よく使う力', job => job.abilities.map(a => ABILITY_NAMES[a.ability]).join('・')],
    ['働く日', job => job.schedule.split('。')[0] + '。'],
  ];
  for (const [label, value] of rows) {
    const row = body.insertRow();
    const th = el('th', '', label); th.scope = 'row';
    row.append(th, ...UNIV_JOBS.map(job => el('td', '', value(job))));
  }
  return table;
}

function portal(page: WebPage, open: (href: string) => void): HTMLElement {
  const root = el('article', 'phone-web-page school-site jobs-site');
  const hero = el('div', 'school-hero school-hero-guide');
  const intro = el('div', '');
  intro.append(el('h1', 'phone-web-title', '隣町の就職・転職'), el('p', '', page.summary));
  hero.append(intro, streetArt());
  const body = el('div', 'school-site-body');
  const cards = el('div', 'jobs-cards');
  for (const job of UNIV_JOBS) cards.append(jobCard(job, open));
  const fair = el('div', 'jobs-notice');
  fair.append(el('strong', '', '合同説明会'), el('p', '', page.paragraphs[1] ?? ''));
  body.append(
    section('求人の見方', page.paragraphs[0] ?? ''),
    el('h2', 'jobs-heading', '掲載中の求人（3件）'), cards, comparison(), fair,
    section('地域の合同募集', page.paragraphs[2] ?? ''),
  );
  root.append(siteHeader(page.site ?? '隣町しごと案内', open, 'portal'), hero, body);
  return root;
}

function jobPage(job: Job, page: WebPage, open: (href: string) => void): HTMLElement {
  const look = JOB_LOOK[job.id];
  const root = el('article', `phone-web-page school-site jobs-site jobs-company jobs-${job.id}`);
  root.style.setProperty('--school-accent', look.color); root.style.setProperty('--school-paper', look.paper);
  const hero = el('div', 'school-hero jobs-company-hero');
  const intro = el('div', '');
  intro.append(el('span', 'jobs-badge', job.field), el('h1', 'phone-web-title', `${job.employer}の募集`), el('p', '', job.work));
  hero.append(jobIcon(job, 56), intro);
  const body = el('div', 'school-site-body');
  body.append(
    webFacts([['仕事内容', job.work], ['勤務の形', job.schedule],
      ['よく使う力', job.abilities.map(a => ABILITY_NAMES[a.ability]).join('・')]], 'jobs-facts'),
    section('入社後の研修', job.training, link('研修と先輩の話を読む', `${job.address}/orientation`, open, 'jobs-more')),
    link('隣町しごと案内　ほかの求人を見る', UNIV_RECRUITMENT_ADDRESS, open, 'jobs-back'),
  );
  void page;
  root.append(siteHeader(job.employer, open), hero, body);
  return root;
}

function orientation(job: Job, page: WebPage, open: (href: string) => void): HTMLElement {
  const look = JOB_LOOK[job.id];
  const root = el('article', `phone-web-page school-site jobs-site jobs-company jobs-${job.id}`);
  root.style.setProperty('--school-accent', look.color); root.style.setProperty('--school-paper', look.paper);
  const hero = el('div', 'school-hero jobs-company-hero');
  const intro = el('div', '');
  intro.append(el('h1', 'phone-web-title', '研修と先輩の話'), el('p', '', `${job.employer}（${job.field}）`));
  hero.append(jobIcon(job, 56), intro);
  const steps = el('ol', 'school-admissions-steps');
  for (const [title, text] of [['最初の一か月', job.training], ['合同説明会で聞けること', page.paragraphs[2] ?? '']] as const) {
    const li = el('li', ''); li.append(el('h3', '', title), el('p', '', text)); steps.append(li);
  }
  const voice = el('div', 'jobs-voice');
  const story = job.story.replace(/^先輩社員の話「/, '').replace(/」$/, '');
  voice.append(el('span', 'jobs-voice-icon', '先'), Object.assign(el('div', 'jobs-voice-bubble'), {}));
  voice.lastElementChild!.append(el('p', 'jobs-voice-name', '先輩社員'), el('p', '', `「${story}」`));
  const body = el('div', 'school-site-body');
  body.append(el('h2', '', '入ってから教わること'), steps, el('h2', '', '先輩の声'), voice,
    link('募集ページに戻る', job.address, open, 'jobs-back'));
  root.append(siteHeader(job.employer, open), hero, body);
  return root;
}

/** 求人のページなら作り込んだ見た目で返す。ほかのページは null。 */
export function renderJobsWebsite(page: WebPage, open: (href: string) => void): HTMLElement | null {
  if (page.address === UNIV_RECRUITMENT_ADDRESS) return portal(page, open);
  for (const job of UNIV_JOBS) {
    if (page.address === job.address) return jobPage(job, page, open);
    if (page.address === `${job.address}/orientation`) return orientation(job, page, open);
  }
  return null;
}
