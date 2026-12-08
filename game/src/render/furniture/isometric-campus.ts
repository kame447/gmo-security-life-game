import type { ObjectDef } from '../../core/types';
import { TILE } from '../../core/coords';
import { drawProjectedSignText } from '../projected-sign-text';
import { INK, book, cup, furniturePart, monitor, orientedFootprint, shelf, table,
  type FurnitureArtPart, type FurniturePainter } from './isometric-common';

const kinds = new Set(['campus-room-sign', 'campus-directory', 'campus-lectern', 'campus-library-desk',
  'campus-study-desk', 'campus-computer-desk', 'campus-student-counter', 'campus-advice-table',
  'campus-application-desk', 'campus-leaflet-rack', 'campus-seminar-table', 'campus-pinboard',
  'campus-refreshment-counter', 'campus-club-lockers', 'campus-tool-cabinet', 'campus-project-bench',
  'campus-science-bench', 'campus-art-table', 'campus-easel', 'campus-piano', 'campus-instrument-rack',
  'campus-medical-bed', 'campus-privacy-screen', 'campus-ball-cart', 'campus-mat-stack', 'campus-music-stand']);
const font: Record<string, string[]> = {
  '↑':['.#.','###','.#.','.#.','.#.'],
  '↓':['.#.','.#.','.#.','###','.#.'],
  '0':['###','#.#','#.#','#.#','###'], '1':['.#.','##.','.#.','.#.','###'], '2':['###','..#','###','#..','###'],
  '3':['###','..#','###','..#','###'], '4':['#.#','#.#','###','..#','..#'], '5':['###','#..','###','..#','###'],
  '6':['###','#..','###','#.#','###'], '7':['###','..#','..#','..#','..#'], '8':['###','#.#','###','#.#','###'],
  '9':['###','#.#','###','..#','###'], A:['.#.','#.#','###','#.#','#.#'], B:['##.','#.#','##.','#.#','##.'],
  C:['.##','#..','#..','#..','.##'], D:['##.','#.#','#.#','#.#','##.'], E:['###','#..','##.','#..','###'],
  F:['###','#..','##.','#..','#..'], G:['.##','#..','#.#','#.#','.##'], H:['#.#','#.#','###','#.#','#.#'],
  I:['###','.#.','.#.','.#.','###'], L:['#..','#..','#..','#..','###'], M:['#.#','###','###','#.#','#.#'],
  N:['#.#','###','###','###','#.#'], O:['.#.','#.#','#.#','#.#','.#.'], P:['##.','#.#','##.','#..','#..'],
  R:['##.','#.#','##.','#.#','#.#'], S:['.##','#..','.#.','..#','##.'], T:['###','.#.','.#.','.#.','.#.'],
  U:['#.#','#.#','#.#','#.#','###'], W:['#.#','#.#','###','###','#.#'], Y:['#.#','#.#','.#.','.#.','.#.'],
  '-':['...','...','###','...','...'], ' ':['...','...','...','...','...'],
};

const HIGH_SCHOOL_SIGN_LABELS: Readonly<Record<string, string>> = {
  'hs-special-wing': '別棟',
  'hs-career': '進路相談室', 'hs-health': '保健室', 'hs-library': '図書室',
  'hs-science': '理科室', 'hs-computer': '情報教室', 'hs-art': '美術室',
  'hs-music': '音楽室', 'hs-activities': '文化部室',
};

function lettering(p: FurniturePainter, value: string, y: number, z: number): void {
  if(p.facing!=='down'&&p.facing!=='right')return;
  const japanese=HIGH_SCHOOL_SIGN_LABELS[value];
  const text=japanese??value.toUpperCase(),fontSize=japanese?14:text.length<=4?10:8;
  drawProjectedSignText(p.raw.c,text,p.w/2,0,(x,yy)=>p.raw.point(p.transform([x,y,z-yy])),
    {ink:japanese?'#20383b':'#294448',fontSize,maxWidth:p.w-(japanese?12:8),gap:japanese?3:undefined,
      glyphs:font,bold:japanese!==undefined});
}

function papers(p: FurniturePainter, z: number, count = 2): void {
  for (let n = 0; n < count; n++) {
    const x = 5 + n * Math.max(10, (p.w - 14) / count);
    p.top(x, 4, 8, Math.min(8, p.d - 7), z + .1, n % 2 ? '#d6e1d6' : '#eee4cb');
    p.line([x + 1, 6, z + .2], [x + 6, 6, z + .2], '#91a6a1');
  }
}

function paint(p: FurniturePainter, o: ObjectDef): void {
  const { w, d } = p, kind = o.kind;
  const signText = o.style?.replace(/^campus-sign-/, '').replace(/^stair-up-/, '↑').replace(/^stair-down-/, '↓');
  if (kind === 'campus-room-sign') {
    const wallY = d + .25;
    const japanese = signText !== undefined && HIGH_SCHOOL_SIGN_LABELS[signText] !== undefined;
    const bottom = japanese ? 11 : 13, height = japanese ? 25 : 19;
    p.box(1, wallY - 2, w - 2, 2, bottom, height, '#a7b5a3');
    p.front(3, wallY, bottom + 1, w - 6, height - 2, japanese ? '#f5f2df' : '#eef0da', INK);
    lettering(p, signText ?? '', wallY, japanese ? 31 : 27);
  } else if (kind === 'campus-directory' || kind === 'campus-pinboard') {
    for (const x of [3, w - 6]) p.box(x, d - 5, 3, 3, 0, 25, '#747d6d');
    p.box(1, d - 6, w - 2, 3, 10, 22, '#b2956b'); p.front(3, d - 3, 12, w - 6, 18, kind.endsWith('directory') ? '#e4e7d6' : '#bdac82');
    if (kind.endsWith('directory')) {
      lettering(p, signText ?? 'MAP', d - 2, 27);
      p.front(6, d - 2, 15, w - 12, 8, '#91afa4'); p.front(9, d - 1, 18, w - 18, 2, '#e9e5cf');
      for (const x of [8, w / 2, w - 12]) p.front(x, d - 1, 14, 4, 4, '#ece2ba');
    } else for (let x = 5; x < w - 10; x += 10) {
      p.front(x, d - 2, 14, 8, 12, '#eee3c8'); p.front(x + 1, d - 1, 23, 6, 2, '#82a09d');
      p.front(x + 1, d - 1, 18, 5, 1, '#a99c7c');
    }
  } else if (kind === 'campus-lectern') {
    p.box(4, 3, w - 8, d - 6, 0, 16, '#ae8359'); p.box(1, 0, w - 2, d - 1, 16, 2, '#d2b17b');
    book(p, 4, 3, 18, '#d6e0d3', 10, 8); p.line([w - 7, 5, 18], [w - 7, 5, 28], '#697d79');
    p.line([w - 7, 5, 28], [w - 11, 7, 28], '#394f59', 2);
  } else if (kind === 'campus-student-counter' || kind === 'campus-library-desk' || kind === 'campus-refreshment-counter') {
    p.box(1, 2, w - 2, d - 3, 0, 15, '#ab9f80'); p.box(0, 0, w, d, 15, 2, '#e1d5b7');
    p.front(3, d - 1, 3, w - 6, 9, '#a4b8a0');
    if (kind === 'campus-refreshment-counter') {
      p.box(4, 3, 10, 8, 17, 12, '#788e82'); p.front(6, 11, 21, 6, 5, '#d2dbbb');
      for (let x = 22; x < w - 8; x += 9) cup(p, x, 6, 17, '#dfdcc9');
    } else {
      monitor(p, w - 22, 2, 17, 15); papers(p, 17, 3);
      if (kind === 'campus-library-desk') book(p, 7, 4, 18, '#75958d', 12, 8);
      else p.box(w / 2 - 5, d - 6, 10, 3, 17, 4, '#8caa9a');
    }
  } else if (kind === 'campus-computer-desk' || kind === 'campus-application-desk') {
    table(p, 12, '#c7cebc'); monitor(p, w / 2 - 8, 3, 12, 16);
    p.top(w / 2 - 7, d - 6, 13, 3, 12.1, '#7d928e'); p.box(w - 7, d - 6, 3, 3, 12, 1, '#6f8481');
    if (kind === 'campus-application-desk') book(p, 3, 4, 12, '#d9dbc8', 8, 7);
  } else if (['campus-study-desk', 'campus-advice-table', 'campus-seminar-table', 'campus-project-bench', 'campus-art-table'].includes(kind)) {
    table(p, 12, kind === 'campus-project-bench' ? '#b49b70' : kind === 'campus-art-table' ? '#c4a57a' : '#c9b28a');
    papers(p, 12, kind === 'campus-advice-table' ? 2 : 3);
    if (kind === 'campus-study-desk') {
      p.box(1, 1, w - 2, 2, 12, 9, '#b0b99d'); p.box(1, 3, 2, d - 4, 12, 9, '#bbc4ae');
      book(p, 7, 5, 12, '#7d9793', 11, 7);
    } else if (kind === 'campus-project-bench') {
      p.box(w - 22, 5, 12, 9, 12, 3, '#d7b875'); p.box(w - 19, 7, 5, 5, 15, 6, '#7d9a94');
      p.line([8, d - 5, 13], [w / 2, d - 5, 13], '#7d98a0', 2);
    } else if (kind === 'campus-art-table') {
      p.top(w / 2, 5, 14, 13, 12.1, '#e7d8b4'); p.top(w / 2 + 3, 8, 5, 5, 12.2, '#b68478');
      cup(p, w - 9, 4, 12, '#8ba699'); p.line([w - 7, 5, 14], [w - 6, 5, 21], '#695c46');
    } else if (kind === 'campus-advice-table') { cup(p, w - 10, d - 8, 12, '#9fb1a4'); }
  } else if (kind === 'campus-leaflet-rack') {
    p.box(3, 3, w - 6, d - 5, 0, 5, '#7d8b77');
    for (let z = 6; z < 23; z += 7) {
      p.box(2, 3, w - 4, d - 4, z, 2, '#b1bea8');
      for (let x = 5; x < w - 7; x += 9) p.box(x, d - 6, 7, 3, z + 2, 6, x % 2 ? '#d5d7bb' : '#7c9c95');
    }
  } else if (kind === 'campus-club-lockers' || kind === 'campus-tool-cabinet') {
    p.box(1, 1, w - 2, d - 2, 0, 29, kind.endsWith('lockers') ? '#b8bea4' : '#9aab9a');
    for (let x = 3; x < w - 5; x += 12) {
      p.front(x, d - 1, 3, Math.min(10, w - x - 3), 23, '#ced2b9', INK);
      p.front(x + 2, d, 22, 6, 1, '#879a8a'); p.front(x + 6, d, 13, 1, 4, '#667e75');
    }
    if (kind === 'campus-tool-cabinet') p.box(4, 3, 8, 6, 29, 5, '#b9915b');
  } else if (kind === 'campus-science-bench') {
    p.box(2, 2, w - 4, d - 4, 0, 11, '#b3bca6'); p.box(0, 0, w, d, 11, 2, '#626e6c');
    p.top(w - 17, 5, 12, d - 10, 13.1, '#a9bfba'); p.top(w - 14, 7, 6, d - 14, 13.2, '#536c71');
    p.line([w - 7, 4, 13], [w - 7, 4, 20], '#a9c9c6', 2); p.line([w - 7, 4, 20], [w - 11, 6, 20], '#b5d5d1', 2);
    for (const x of [7, 17]) { p.box(x, 6, 4, 4, 13, 6, '#9fc7c6'); p.top(x + 1, 7, 2, 2, 19.1, '#d6dfcf'); }
    p.box(w / 2, d - 9, 6, 5, 13, 2, '#b6885f');
  } else if (kind === 'campus-easel') {
    for (const x of [4, w - 7]) p.line([x, d - 4, 0], [w / 2, 4, 31], '#9d8053', 3);
    p.line([w / 2, 2, 1], [w / 2, 5, 29], '#9d8053', 2);
    p.box(3, 5, w - 6, 2, 12, 20, '#dbc9a2'); p.front(5, 7, 14, w - 10, 16, '#e8e1c9');
    p.front(7, 8, 16, Math.max(2, w - 14), 6, '#91ad9c'); p.front(8, 8, 22, 6, 4, '#b8c9bf');
    p.box(1, 4, w - 2, 6, 11, 2, '#ae8c5e');
  } else if (kind === 'campus-music-stand') {
    p.line([w / 2, d / 2, 0], [w / 2, d / 2, 19], '#647a77', 2);
    for (const [x, y] of [[2, 3], [w - 3, 3], [w / 2, d - 2]]) p.line([w / 2, d / 2, 5], [x, y, 0], '#647a77', 2);
    p.box(1, 3, w - 2, 2, 16, 10, '#5e7673'); p.front(3, 5, 18, w - 6, 6, '#e4dfc4');
    for (const z of [19, 21, 23]) p.front(4, 6, z, w - 8, 1, '#9da88e');
  } else if (kind === 'campus-piano') {
    p.box(2, 2, w - 4, d - 4, 0, 23, '#485854'); p.box(1, 1, w - 2, d / 2, 23, 3, '#61726a');
    p.box(1, d / 2, w - 2, d / 2 - 1, 12, 3, '#e5e2cc');
    for (let x = 4; x < w - 4; x += 3) p.line([x, d / 2, 15.1], [x, d - 2, 15.1], '#8d9b8d');
    for (let x = 5; x < w - 5; x += 5) p.box(x, d / 2, 2, d / 4, 15, 1, '#3a4c4b');
    p.front(w / 2 - 6, d - 2, 5, 12, 2, '#b59a58');
  } else if (kind === 'campus-instrument-rack') {
    shelf(p, 28, 'goods', '#9e8662');
    for (let x = 5; x < w - 7; x += 13) { p.box(x, d - 7, 9, 5, 3, 6, '#57685e'); p.box(x + 2, d - 4, 3, 2, 9, 2, '#c5b174'); }
  } else if (kind === 'campus-medical-bed') {
    for (const x of [3, w - 5]) for (const y of [3, d - 5]) p.box(x, y, 2, 2, 0, 7, '#9caeaa');
    for (const x of [2, w - 4]) p.box(x, 2, 2, 2, 0, 18, '#9caeaa');
    p.box(2, 2, w - 4, 2, 16, 2, '#bed0c4');
    p.box(1, 1, w - 2, d - 2, 6, 3, '#a9bdb4'); p.roundedBox(2, 2, w - 4, d - 4, 9, 3, '#e5e9d9', 2);
    p.roundedBox(5, 4, w - 10, 8, 12, 2, '#f2efdd', 2); p.top(3, 15, w - 6, d - 19, 12.1, '#b5cfc4');
    p.top(3, 15, w - 6, 3, 12.2, '#cedfd1');
    for (const x of [2, w - 4]) p.box(x, d - 4, 2, 2, 0, 14, '#9caeaa');
    p.box(2, d - 4, w - 4, 2, 12, 2, '#bed0c4');
  } else if (kind === 'campus-privacy-screen') {
    for (const x of [3, w - 5]) { p.box(x, 2, 2, 3, 0, 27, '#8ca6a0'); p.box(x - 2, 0, 6, d, 0, 2, '#8ca6a0'); }
    p.box(3, d / 2, w - 6, 1, 6, 21, '#c9dcd0');
    for (let x = 5; x < w - 4; x += 4) p.front(x, d / 2 + 1, 7, 1, 19, '#b0c8bc');
  } else if (kind === 'campus-ball-cart') {
    for (const x of [3, w - 5]) for (const y of [3, d - 5]) p.box(x, y, 2, 2, 0, 3, '#52635e');
    p.box(2, 2, w - 4, d - 4, 3, 2, '#9caf9f');
    for (let x = 4; x < w - 4; x += 6) for (let y = 4; y < d - 4; y += 6) p.roundedBox(x, y, 6, 6, 5, 6, (x + y) % 3 ? '#c29462' : '#e5dfbf', 2);
    for (const x of [2, w - 4]) p.box(x, 2, 2, d - 4, 4, 11, '#9cad99');
    for (let x = 3; x < w - 4; x += 5) p.box(x, d - 4, 1, 2, 5, 10, '#8ca694');
  } else if (kind === 'campus-mat-stack') {
    for (let z = 0; z < 12; z += 4) p.roundedBox(1, 1, w - 2, d - 2, z, 3, z % 8 ? '#99b2a0' : '#7f9f94', 2);
  }
}

/** New academic equipment uses its real footprint and upright pixel planes. */
export function campusFurniture(o: ObjectDef): FurnitureArtPart[] | undefined {
  if (!kinds.has(o.kind)) return undefined;
  if (o.kind === 'campus-room-sign') {
    const side = o.facing === 'left' || o.facing === 'right', w = (side ? o.h : o.w) * TILE, d = (side ? o.w : o.h) * TILE;
    return [furniturePart(o, p => paint(p, o), { height: 40, footprint: orientedFootprint(o, { x: 0, y: d, w, h: 1 }) })];
  }
  return [furniturePart(o, p => paint(p, o), { height: 40 })];
}
