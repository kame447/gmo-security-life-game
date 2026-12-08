import { DEFAULT_APPEARANCE } from '../core/appearance';
import type { Facing } from '../core/coords';
import { R, type C2D } from '../render/draw';
import { characterSprite, playerSprite } from '../render/sprites';
import type { JhCourseId } from '../story/experience/jh-admissions';
import { webElement as el } from './phone-web-elements';

const W = 192, H = 112;
const ink = '#45515a';
export const SCHOOL_COURSE_ART_LABELS: Record<JhCourseId, string> = {
  academic: '資料を読み、班で発表内容を考える普通科の授業',
  technical: 'PC実習室で班ごとに作品を作る情報技術科の授業',
  applied: '地域交流会で受付と案内を担当する総合実務科の活動',
};

type StudentStage = 'high-school' | 'university';

function student(c: C2D, stage: StudentStage, x: number, y: number, i: number, facing: Facing = 'down') {
  const sprite = playerSprite({ ...DEFAULT_APPEARANCE,
    silhouette: i % 2 ? 'type-b' : 'type-a',
    hairStyle: ['short', 'bob', 'tied'][i % 3],
    hairColor: ['dark-brown', 'black', 'brown'][i % 3],
    outfitColor: ['blue', 'green', 'red'][i % 3],
  }, facing, 0, false, stage);
  c.drawImage(sprite.canvas, x + sprite.ox, y + sprite.oy);
}

function room(c: C2D) {
  R(c, '#e3dcca', 0, 0, W, 36);
  R(c, '#b19b83', 0, 33, W, 3);
  R(c, '#d8c7aa', 0, 36, W, H - 36);
  for (let y = 45; y < H; y += 12) {
    R(c, '#c8b69a', 0, y, W, 1);
    for (let x = (y % 24 ? 0 : 16); x < W; x += 32) R(c, '#c8b69a', x, y - 11, 1, 11);
  }
  for (const x of [9, 151]) {
    R(c, '#a39379', x, 5, 32, 24);
    R(c, '#c9e2ec', x + 2, 7, 28, 20);
    R(c, '#f4f0db', x + 15, 7, 2, 20);
    R(c, '#f4f0db', x + 2, 16, 28, 2);
    R(c, '#9dbfd1', x + 3, 23, 11, 3);
  }
}

function table(c: C2D, x: number, y: number, w: number) {
  R(c, '#8c735e', x + 2, y + 8, 3, 10);
  R(c, '#8c735e', x + w - 5, y + 8, 3, 10);
  R(c, '#91765c', x, y, w, 11);
  R(c, '#dfb988', x + 1, y + 1, w - 2, 7);
}

function paper(c: C2D, x: number, y: number) {
  R(c, '#fcf6e3', x, y, 10, 6);
  R(c, '#8a9eaa', x + 2, y + 1, 6, 1);
  R(c, '#8a9eaa', x + 2, y + 3, 4, 1);
}

function academic(c: C2D, stage: StudentStage) {
  room(c);
  R(c, '#927c61', 55, 4, 82, 29);
  R(c, '#4c7770', 57, 6, 78, 25);
  for (const x of [64, 82, 105]) R(c, '#f4ead5', x, 13, 13, 1);
  R(c, '#f4ead5', 64, 20, 34, 1);
  R(c, '#d9c690', 105, 18, 20, 8);
  const teacher = characterSprite('teacher', 'down', 0);
  c.drawImage(teacher.canvas, 96 + teacher.ox, 48 + teacher.oy);
  for (const [x, y, i] of [[20, 67, 0], [104, 67, 2], [20, 99, 1], [104, 99, 3]]) {
    student(c, stage, x + 15, y - 3, i);
    student(c, stage, x + 43, y - 3, i + 1);
    table(c, x, y, 65);
    paper(c, x + 12, y + 2); paper(c, x + 42, y + 2);
  }
}

function technical(c: C2D, stage: StudentStage) {
  room(c);
  R(c, '#a1a5a0', 55, 5, 82, 27);
  R(c, '#f4f1e4', 57, 7, 78, 23);
  for (let y = 12; y < 27; y += 4) {
    R(c, '#76968d', 66, y, 15 + y % 5, 1);
    R(c, '#a4b7be', 87, y, 33, 1);
  }
  for (const [x, y, i] of [[13, 48, 0], [99, 48, 2], [13, 85, 1], [99, 85, 3]]) {
    table(c, x, y, 78);
    for (const dx of [7, 43]) {
      R(c, ink, x + dx, y - 10, 19, 13);
      R(c, '#739eae', x + dx + 2, y - 8, 15, 9);
      R(c, '#d7ede3', x + dx + 4, y - 6, 9, 1);
      R(c, '#d7ede3', x + dx + 6, y - 3, 6, 1);
      R(c, ink, x + dx + 7, y + 3, 5, 2);
      R(c, '#777e7e', x + dx + 1, y + 6, 17, 2);
    }
    student(c, stage, x + 17, y + 24, i, 'up');
    student(c, stage, x + 53, y + 24, i + 1, 'up');
  }
}

function applied(c: C2D, stage: StudentStage) {
  R(c, '#c7e1ea', 0, 0, W, 34);
  R(c, '#eaf2ec', 15, 8, 30, 4);
  R(c, '#eaf2ec', 22, 5, 15, 7);
  R(c, '#88a97b', 0, 34, W, H - 34);
  R(c, '#d7d0bd', 0, 65, W, 47);
  for (let y = 70; y < H; y += 12) R(c, '#c4bea9', 0, y, W, 1);
  for (const x of [4, 170]) {
    R(c, '#8c735a', x + 8, 28, 5, 23);
    R(c, '#597f5f', x, 17, 22, 19);
    R(c, '#7c9e6b', x + 3, 13, 16, 12);
  }
  for (const [x, accent] of [[24, '#bb826e'], [112, '#68948c']] as const) {
    R(c, '#9b846a', x + 2, 36, 3, 31);
    R(c, '#9b846a', x + 55, 36, 3, 31);
    R(c, accent, x, 26, 60, 13);
    for (let dx = 0; dx < 60; dx += 12) R(c, '#f7ecd2', x + dx, 26, 6, 13);
    student(c, stage, x + 19, 62, x === 24 ? 0 : 1);
    student(c, stage, x + 40, 62, x === 24 ? 2 : 3);
    table(c, x + 3, 62, 54);
    paper(c, x + 10, 64); paper(c, x + 36, 64);
  }
  student(c, stage, 49, 99, 2, 'up');
  student(c, stage, 131, 99, 4, 'up');
  student(c, stage, 92, 107, 5, 'left');
}

const painters: Record<JhCourseId, (c: C2D, stage: StudentStage) => void> = { academic, technical, applied };

export function schoolCourseArt(id: JhCourseId, decorative = false, stage: StudentStage = 'high-school'): HTMLCanvasElement {
  const canvas = el('canvas', 'school-course-art');
  canvas.width = W; canvas.height = H;
  if (decorative) canvas.setAttribute('aria-hidden', 'true');
  else { canvas.setAttribute('role', 'img'); canvas.setAttribute('aria-label', SCHOOL_COURSE_ART_LABELS[id]); }
  const context = canvas.getContext('2d');
  if (context) {
    context.imageSmoothingEnabled = false;
    painters[id](context, stage);
  }
  return canvas;
}
