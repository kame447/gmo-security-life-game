import type { ObjectDef } from '../core/types';
import { TILE } from '../core/coords';
import { officeLabelText } from '../world/office-tower';
import { makeCanvas, R, type C2D } from './draw';
import type { Sprite } from './sprites';

const cache = new Map<string, Sprite>();
const ink = '#394b54';
function frame(c: C2D, x: number, y: number, w: number, h: number, fill: string, edge = ink) {
  R(c, edge, x, y, w, h);
  R(c, fill, x + 1, y + 1, w - 2, h - 2);
}

/** Keep Japanese glyphs at their native size, with antialiasing; never threshold or stretch them. */
export function drawOfficeText(c: C2D, text: string, x: number, y: number, width: number, height: number, color: string, size = 15) {
  c.save();
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  const family = '"Hiragino Sans", "Hiragino Kaku Gothic ProN", "Noto Sans CJK JP", sans-serif';
  let fontSize = Math.min(size, height - 2);
  c.font = `500 ${fontSize}px ${family}`;
  while (fontSize > 10 && c.measureText(text).width > width - 6) {
    c.font = `500 ${--fontSize}px ${family}`;
  }
  c.fillStyle = color;
  c.fillText(text, Math.round(x + width / 2), Math.round(y + height / 2));
  c.restore();
}

function screen(c: C2D, x: number, y: number, w: number, back = false) {
  frame(c, x, y, w, 10, back ? '#697d89' : '#8eb8cc', '#2e414e');
  R(c, back ? '#8799a4' : '#c2dfeb', x + 2, y + 2, w - 4, 1);
  if (!back) {
    R(c, '#547e9a', x + 2, y + 4, w - 4, 1);
    R(c, '#d4e6ed', x + 2, y + 6, Math.floor(w / 2), 1);
  }
  R(c, ink, x + Math.floor(w / 2) - 1, y + 10, 3, 3);
  R(c, '#657883', x + Math.floor(w / 2) - 4, y + 12, 8, 1);
}

function workstation(c: C2D, w: number, h: number, back: boolean) {
  // 2x1 tile footprint, with a modest 8-pixel overhang for the monitor and front apron.
  R(c, '#82949d', 3, h - 4, 3, 4); R(c, '#82949d', w - 6, h - 4, 3, 4);
  frame(c, 1, 7, w - 2, h - 11, '#e5e4d9', '#6f858a');
  R(c, '#faf9ef', 3, 8, w - 6, 3);
  R(c, '#b2bdbb', 2, h - 8, w - 4, 4);
  if (back) {
    screen(c, Math.floor(w / 2) - 8, 6, 16, true);
    R(c, '#f8f7ee', 5, 9, 6, 3);
  } else {
    screen(c, Math.floor(w / 2) - 8, 0, 16);
    frame(c, Math.floor(w / 2) - 7, 15, 14, 4, '#f9f7ef', '#a4ada9');
    R(c, '#6e8b92', w - 6, 15, 3, 4);
    R(c, '#b5a783', 4, 12, 5, 5);
    R(c, '#f2f0df', 4, 11, 5, 4);
  }
}

function table(c: C2D, w: number, h: number, kind: string) {
  const executive = kind === 'office-executive-desk';
  const cafeteria = kind === 'office-cafeteria-table';
  const training = kind === 'office-training-table';
  const top = executive ? '#b68b60' : cafeteria ? '#d2ddd6' : training ? '#d7d1bb' : '#bfcbd0';
  const rim = executive ? '#6a4e36' : '#65787b';
  R(c, rim, 3, h - 6, 4, 6); R(c, rim, w - 7, h - 6, 4, 6);
  frame(c, 1, 2, w - 2, h - 6, top, rim);
  R(c, '#ffffff50', 3, 4, w - 6, 2);
  R(c, executive ? '#956c44' : '#9daaa7', 2, h - 8, w - 4, 3);
  if (executive) {
    screen(c, Math.floor(w / 2) - 8, 6, 16, true);
    frame(c, 9, 12, 13, 8, '#f5edd9', '#806c58');
    R(c, '#b1a18e', 11, 14, 9, 1);
    frame(c, w - 17, 12, 9, 6, '#526575');
    R(c, '#e4c6a0', 4, h - 13, w - 8, 2);
  } else if (cafeteria) {
    for (let x = 7; x + 13 < w; x += 20) {
      const y = Math.min(7, h - 14);
      frame(c, x, y, 13, 9, '#ddc2a0', '#9b8b72');
      frame(c, x + 2, y + 1, 7, 7, '#f5f2df', '#9dada7');
      R(c, '#c58b5c', x + 3, y + 3, 4, 3); R(c, '#7b9e6c', x + 6, y + 2, 2, 2);
      R(c, '#a1c0c4', x + 10, y + 2, 2, 4);
    }
  } else {
    for (let x = 7; x + 10 < w; x += 19) {
      const y = 6 + (x % 2 === 0 && !training ? 3 : 0);
      frame(c, x, y, 9, 6, '#faf9ef', '#b3b5a8');
      R(c, '#7d98a0', x + 2, y + 2, 5, 1);
      R(c, '#9ca8a2', x + 2, y + 4, 4, 1);
      if (!training && x + 13 < w) R(c, '#658595', x + 11, y, 2, 4);
    }
    if (!training && h >= 28) frame(c, Math.floor(w / 2) - 5, Math.floor(h / 2) - 3, 10, 6, '#6c858c');
  }
}

function chair(c: C2D, w: number, h: number) {
  const x = Math.floor(w / 2);
  R(c, '#445a66', x - 1, h - 6, 3, 5);
  R(c, '#445a66', x - 5, h - 2, 11, 1);
  R(c, '#2f414b', x - 6, h - 1, 2, 1); R(c, '#2f414b', x + 5, h - 1, 2, 1);
  frame(c, 2, 2, w - 4, 7, '#5e7b89');
  frame(c, 3, 8, w - 6, 5, '#829aa3');
  R(c, '#adc1c6', 4, 3, w - 8, 1);
  R(c, ink, 1, 7, 2, 5); R(c, ink, w - 3, 7, 2, 5);
}

function counter(c: C2D, w: number, h: number, dining: boolean) {
  frame(c, 1, 3, w - 2, h - 4, dining ? '#a8b6ac' : '#d8e1dd', '#607a7d');
  R(c, '#f7f7ec', 3, 4, w - 6, 5);
  R(c, '#9caea9', 2, 9, w - 4, 2);
  frame(c, 3, 11, w - 6, h - 14, dining ? '#d8e6dc' : '#eef3ef', '#8fa4a5');
  if (dining) {
    for (const x of [9, 27, 45]) {
      frame(c, x, 2, 13, 7, '#c9d9d5', '#74898c');
      R(c, '#dca66d', x + 3, 4, 7, 3);
    }
  } else {
    screen(c, w - 22, 0, 17);
    frame(c, 7, 1, 13, 7, '#f7f1d9', '#9ca79e');
    R(c, '#9daca9', 10, 3, 7, 1);
  }
  drawOfficeText(c, officeLabelText(dining ? 'dining' : 'reception'), 4, 11, w - 8, h - 13, '#314c54', 15);
}

function liftDoor(c: C2D, w: number, h: number) {
  frame(c, 0, 0, w, h, '#bdcbd0', '#536c77');
  R(c, '#e5eded', 2, 2, w - 4, 3);
  frame(c, 4, 9, w - 8, h - 10, '#273c47', '#607b86');
  R(c, '#657d8a', 8, 12, w - 16, h - 17);
  R(c, '#a6b9bd', 9, 15, 4, h - 20);
  R(c, '#a6b9bd', w - 13, 15, 4, h - 20);
  R(c, '#354c56', 14, 12, w - 28, h - 17);
  R(c, '#839da5', 15, h - 10, w - 30, 6);
  R(c, '#dfe9e8', 4, h - 3, w - 8, 2);
  R(c, '#4f6975', 0, 7, w, 2);
  drawOfficeText(c, 'EV', 2, 0, w - 4, 10, '#304955', 10);
}

function liftExit(c: C2D, w: number, h: number) {
  // Viewed from inside the car: open passage, side jambs and sill, not a flat picture of a door.
  R(c, '#657b83', 0, 1, 5, h - 1); R(c, '#657b83', w - 5, 1, 5, h - 1);
  R(c, '#dbe4e6', 1, 2, 2, h - 5); R(c, '#dbe4e6', w - 3, 2, 2, h - 5);
  R(c, '#6c8189', 5, h - 8, w - 10, 8);
  R(c, '#c8d5d8', 5, h - 7, w - 10, 2);
  R(c, '#a7b7bd', 5, h - 3, w - 10, 2);
}

const OFFICE_ART = new Set([
  'office-workstation', 'office-chair', 'office-meeting-table', 'office-training-table', 'office-executive-desk', 'office-cafeteria-table',
  'office-reception-counter', 'office-dining-counter', 'office-label', 'office-lift-door', 'office-lift-exit',
  'office-lift-display', 'office-lift-panel', 'office-lift-mirror', 'office-lift-rail',
]);

export function officeObjectSprite(o: ObjectDef): Sprite | undefined {
  if (!OFFICE_ART.has(o.kind)) return;
  const key = JSON.stringify([o.kind, o.w, o.h, o.style, o.facing]);
  const existing = cache.get(key);
  if (existing) return existing;
  const overhang = o.kind.endsWith('-counter') ? 16 : o.kind === 'office-workstation' ? 8 : 0;
  const w = o.w * TILE, h = o.h * TILE + overhang;
  const [canvas, c] = makeCanvas(w, h);
  switch (o.kind) {
    case 'office-workstation': workstation(c, w, h, o.facing === 'up'); break;
    case 'office-chair': chair(c, w, h); break;
    case 'office-meeting-table': case 'office-training-table': case 'office-executive-desk': case 'office-cafeteria-table':
      table(c, w, h, o.kind); break;
    case 'office-reception-counter': case 'office-dining-counter': counter(c, w, h, o.kind === 'office-dining-counter'); break;
    case 'office-label': {
      const directory = o.style === 'directory';
      const y = directory ? 2 : h > TILE ? 13 : 1;
      const boardH = directory ? h - 7 : h - y - 1;
      frame(c, 1, y, w - 2, boardH, '#eef4f0', '#69858b');
      drawOfficeText(c, officeLabelText(o.style), 2, y + 1, w - 4, boardH - 2, '#29454f', h > TILE ? 15 : 12);
      if (directory) {
        R(c, '#6d8586', 7, h - 5, 4, 5); R(c, '#6d8586', w - 11, h - 5, 4, 5);
      }
      break;
    }
    case 'office-lift-door': liftDoor(c, w, h); break;
    case 'office-lift-exit': liftExit(c, w, h); break;
    case 'office-lift-display': {
      const y = 12;
      frame(c, 2, y, w - 4, h - y - 2, '#263a43', '#8a9ba2');
      drawOfficeText(c, officeLabelText(o.style), 3, y + 1, w - 6, h - y - 4, '#e0f7c8', 16);
      break;
    }
    case 'office-lift-panel':
      frame(c, 2, 3, w - 4, h - 5, '#afc1c7', '#5a727c');
      frame(c, 6, 6, w - 12, 5, '#3e5d68');
      for (let row = 0; row < 4; row++) for (let col = 0; col < 3; col++) {
        const x = 6 + col * 7, y = 13 + row * 4;
        frame(c, x, y, 6, 4, '#f3f6ef', '#6c868d');
      }
      R(c, '#9fd2aa', 7, h - 3, w - 14, 1);
      break;
    case 'office-lift-mirror':
      frame(c, 1, 3, w - 2, h - 5, '#a4c4d0', '#728d96');
      R(c, '#dcebed', 4, 6, w - 8, 2);
      R(c, '#c9dfe4', 6, 13, w - 12, 1);
      R(c, '#dcebed', 6, 19, w - 15, 1);
      break;
    case 'office-lift-rail':
      R(c, '#536e79', 5, 1, 6, h - 2);
      R(c, '#dae5e6', 6, 2, 2, h - 4);
      break;
  }
  const result = { canvas, ox: 0, oy: -overhang };
  cache.set(key, result);
  return result;
}
