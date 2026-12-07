import { TILE } from '../../core/coords';
import type { ObjectDef } from '../../core/types';
import { book, furniturePart, monitor, orientedFootprint, table, type FurnitureArtPart, type FurniturePainter } from './isometric-common';

const INK = '#344b59', STEEL = '#718999', PALE = '#d7e0df', NAVY = '#35576c', WOOD = '#c4b28a';
const KINDS = new Set(['high-school-teaching-board', 'high-school-teacher-console', 'high-school-lockers',
  'high-school-print-station', 'high-school-supply-cabinet', 'high-school-study-counter', 'high-school-course-rack',
  'high-school-project-display', 'high-school-shoe-lockers', 'high-school-directory', 'high-school-achievement-case']);

function panel(p: FurniturePainter, x: number, z: number, w: number, h: number, color: string, edge?: string): void {
  p.front(x, p.d, z, w, h, color, edge);
  p.back(x, 0, z, w, h, color, edge);
}

function lockers(p: FurniturePainter, shoes: boolean): void {
  const { w, d } = p, height = shoes ? 25 : 34, cols = Math.max(2, Math.floor(w / (shoes ? 11 : 10)));
  p.box(1, 1, w - 2, d - 2, 1, height, STEEL);
  const doorW = (w - 6) / cols;
  for (let row = 0; row < 2; row++) for (let col = 0; col < cols; col++) {
    const x = 3 + col * doorW, z = 3 + row * (height - 4) / 2, h = (height - 7) / 2;
    panel(p, x, z, doorW - 1, h, PALE, '#708691');
    panel(p, x + 2, z + h - 4, Math.max(2, doorW - 5), 1, '#91a7ac');
    if (shoes) panel(p, x + 2, z + 2, Math.max(2, doorW - 4), 3, col % 2 ? '#53657a' : '#efeee6');
    else {
      panel(p, x + doorW - 4, z + 4, 1, 3, NAVY);
      panel(p, x + 2, z + h - 2, 3, 1, col % 2 ? '#d3b56b' : '#8daea4');
    }
  }
  p.box(0, 0, w, d, height + 1, 2, '#aebdc2');
}

function papers(p: FurniturePainter, z: number, count: number): void {
  for (let i = 0; i < count; i++) {
    const x = 4 + i * Math.max(8, (p.w - 13) / count), color = ['#e9e8df', '#d9e5dc', '#e5d5b1'][i % 3];
    p.top(x, 5, 7, Math.max(3, Math.min(7, p.d - 7)), z + .1, color);
    p.line([x + 1, 7, z + .2], [x + 5, 7, z + .2], '#91a4a7');
  }
}

function paint(p: FurniturePainter, object: ObjectDef): void {
  const { w, d } = p, kind = object.kind;
  if (kind === 'sdesk') {
    for (const x of [3, w - 5]) for (const y of [3, d - 4]) p.box(x, y, 2, 2, 0, 10, STEEL);
    p.box(3, 3, w - 6, d - 6, 5, 2, '#a5b2b4');
    p.roundedBox(1, 1, w - 2, d - 2, 10, 2, '#d5c69f');
    book(p, 4, 4, 12, '#638a95', 6, 7);
    p.top(w - 5, 4, 2, 8, 12.2, '#b6bdaf');
  } else if (kind === 'bench') {
    for (const x of [3, w - 5]) p.box(x, 3, 2, d - 5, 0, 8, STEEL);
    p.box(1, 1, w - 2, d - 2, 7, 3, '#748e94');
    p.box(1, 1, w - 2, 2, 10, 9, '#9aadb0');
    for (let x = 5; x < w - 4; x += 12) p.line([x, 3, 10], [x, d - 2, 10], '#4e6b78');
  } else if (kind === 'high-school-teacher-console') {
    table(p, 13, WOOD);
    p.box(2, 3, 7, d - 6, 1, 9, '#b7c6c7');
    monitor(p, w - 17, 3, 13, 12);
    book(p, 4, 5, 13, '#537e91', 9, 7);
    p.box(w - 8, d - 5, 4, 2, 13, 2, '#425b6c');
  } else if (kind === 'high-school-teaching-board') {
    const wallY = d - 1;
    p.box(0, wallY - 2, w, 2, 10, 29, '#869b9f');
    p.front(3, wallY, 13, w - 6, 23, '#315c58', INK);
    for (let row = 0; row < 3; row++) {
      p.front(7, wallY + .1, 30 - row * 5, Math.max(9, w * .2 - row * 3), 1, '#c8dbce');
      p.front(w * .73, wallY + .1, 30 - row * 5, w * .18, 1, '#c8dbce');
    }
    const screenX = w * .34, screenW = w * .34;
    p.box(screenX - 1, wallY - 2, screenW + 2, 4, 37, 3, '#d2dbd7');
    p.front(screenX, wallY + 1, 16, screenW, 21, '#f0eee1', '#b6c2bd');
    p.front(screenX + 4, wallY + 1.1, 29, screenW - 8, 3, '#7ea2ad');
    p.front(screenX + 4, wallY + 1.1, 20, screenW * .3, 6, '#b2c4b6');
    p.front(screenX + screenW * .52, wallY + 1.1, 20, screenW * .3, 6, '#d8c98f');
    p.box(2, wallY - 1, w - 4, 5, 10, 2, '#a6b7b7');
    p.box(w - 14, wallY - 2, 9, 2, 40, 9, '#e1e4d8');
    p.front(w - 13, wallY, 41, 7, 7, '#f2f1e6', INK);
    p.line([w - 10, wallY + .1, 45], [w - 10, wallY + .1, 47], INK);
    p.line([w - 10, wallY + .1, 45], [w - 7, wallY + .1, 45], INK);
  } else if (kind === 'high-school-lockers' || kind === 'high-school-shoe-lockers') {
    lockers(p, kind === 'high-school-shoe-lockers');
  } else if (kind === 'high-school-print-station') {
    p.box(1, 2, w - 2, d - 3, 0, 13, '#b5c4c4');
    panel(p, 4, 3, w - 8, 7, '#d8e1dd', STEEL);
    p.box(2, 1, w - 4, d - 2, 13, 2, '#607c89');
    p.box(4, 3, Math.min(19, w - 8), 9, 15, 8, '#d7dddd');
    p.top(6, 4, Math.min(15, w - 12), 6, 23.1, '#a0b6bb');
    p.box(6, 8, Math.min(14, w - 12), 5, 18, 1, '#edece3');
    if (w > 30) book(p, w - 14, 5, 15, '#7d9682', 9, 7);
  } else if (kind === 'high-school-supply-cabinet') {
    p.box(1, 1, w - 2, d - 2, 0, 27, '#8b9da6');
    for (const z of [3, 11, 19]) {
      panel(p, 3, z, w - 6, 6, '#c0cfcc', '#728995');
      panel(p, w / 2 - 2, z + 2, 4, 1, '#4f6f7e');
    }
    book(p, 3, 4, 27, '#d4bf8a', 8, 6);
  } else if (kind === 'high-school-study-counter') {
    table(p, 12, WOOD); papers(p, 12, 5);
    for (const x of [4, w / 2, w - 12]) book(p, x, 4, 12.5, x === 4 ? '#628793' : '#839b87', 9, 6);
  } else if (kind === 'high-school-course-rack') {
    p.box(2, 2, w - 4, d - 3, 0, 24, '#758d9a');
    for (let row = 0; row < 3; row++) {
      const z = 3 + row * 7;
      panel(p, 4, z + 1, w - 8, 6, ['#d4bd7c', '#8fb1ac', '#d4dbe2'][row], INK);
      panel(p, 5, z + 4, Math.max(3, w - 10), 1, '#f4f1df');
      p.box(1, d - 4, w - 2, 3, z, 2, '#a0b2b7');
    }
  } else if (kind === 'high-school-project-display') {
    p.box(0, d - 4, w, 4, 9, 38, '#607c8d');
    p.front(2, d, 11, w - 4, 34, '#e9e6d9');
    p.front(2, d + .1, 26, w - 4, 21, NAVY);
    for (let col = 0; col < 3; col++) {
      const x = 5 + col * (w - 8) / 3;
      p.front(x, d + .1, 14, 10, 12, ['#a4beb1', '#d0b781', '#90b1c3'][col], '#a1aca3');
      if (object.style === 'clubs') {
        p.front(x + 3, d + .2, 17, 4, 5, '#e7e5d6');
        p.front(x + 1, d + .2, 16, 8, 1, '#506f73');
      } else {
        for (let bar = 0; bar < 3; bar++) p.front(x + 2 + bar * 2, d + .2, 16, 1, 3 + bar * 2, '#4a6d7b');
      }
    }
    p.sign(object.style === 'clubs' ? '部活' : '探究', 5, d + .2, 45, w - 10, '#f1eee2');
  } else if (kind === 'high-school-directory') {
    p.box(1, d - 3, w - 2, 3, 8, 40, '#587c90');
    p.front(3, d, 10, w - 6, 37, '#e9ede4');
    p.front(3, d + .1, 27, w - 6, 21, NAVY);
    p.sign('校内案内', 4, d + .2, 46, w - 8, '#f6f1db');
    for (let row = 0; row < 3; row++) {
      p.front(6, d + .1, 11 + row * 5, 8, 3, ['#c8b16e', '#79a29a', '#849fb4'][row]);
      p.front(18, d + .1, 12 + row * 5, w - 25, 1, '#879b9b');
    }
  } else if (kind === 'high-school-achievement-case') {
    p.box(1, 1, w - 2, d - 2, 0, 5, '#5d7a8a');
    p.box(2, 2, w - 4, d - 4, 5, 26, '#b4d0cf');
    for (const x of [4, w - 10]) {
      p.box(x, 4, 6, 5, 7, 3, '#6f776b');
      p.box(x + 2, 5, 2, 3, 10, 9, '#ccb577');
      p.box(x, 4, 6, 5, 17, 4, '#e4cb87');
      p.box(x + 1, 5, 4, 3, 21, 2, '#eee1b5');
    }
    for (const x of [1, w - 3]) for (const y of [1, d - 3]) p.box(x, y, 2, 2, 5, 28, '#668c9a');
    p.box(0, 0, w, d, 32, 2, '#8eaaae');
    p.line([3, d - 1, 9], [w - 5, d - 1, 29], '#e5eeea');
  }
}

export function highSchoolFurniture(object: ObjectDef): FurnitureArtPart[] | undefined {
  const styled = object.kind === 'sdesk' && object.style === 'high-school-desk'
    || object.kind === 'bench' && object.style === 'high-school-bench';
  if (!KINDS.has(object.kind) && !styled) return;
  if (['high-school-teaching-board', 'high-school-project-display', 'high-school-directory'].includes(object.kind)) {
    const side = object.facing === 'left' || object.facing === 'right';
    const w = (side ? object.h : object.w) * TILE, d = (side ? object.w : object.h) * TILE;
    return [furniturePart(object, p => paint(p, object), { height: 52,
      footprint: orientedFootprint(object, { x: 0, y: d, w, h: 1 }) })];
  }
  return [furniturePart(object, p => paint(p, object), { height: 40 })];
}
