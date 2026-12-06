import type { ObjectDef } from '../core/types';
import { TILE } from '../core/coords';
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

function workstation(c: C2D, w: number, h: number, back: boolean, phase = 0) {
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
    R(c, '#f3e8a2', Math.floor(w / 2) - 5 + phase % 5, 5, 2, 1);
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

/** Rear-facing seats have a separate foreground backrest. */
function chair(c: C2D, w: number, h: number, up: boolean) {
  const x = Math.floor(w / 2), base = h - 16;
  R(c, '#445a66', x - 1, h - 5, 3, 4);
  R(c, '#445a66', x - 5, h - 2, 11, 1);
  R(c, '#2f414b', x - 6, h - 1, 2, 1); R(c, '#2f414b', x + 5, h - 1, 2, 1);
  if (!up) {
    frame(c, 1, 0, w - 2, base + 9, '#5e7b89');
    R(c, '#adc1c6', 3, 2, w - 6, 1);
  }
  frame(c, 2, base + 6, w - 4, 7, '#829aa3');
  R(c, ink, 0, base + 6, 2, 6); R(c, ink, w - 2, base + 6, 2, 6);
}
function sofa(c: C2D, w: number, h: number, up: boolean) {
  const base = h - 16;
  if (!up) {
    frame(c, 1, 0, w - 2, base + 9, '#527267', '#344f46');
    R(c, '#789688', 3, 2, w - 6, 2);
  }
  frame(c, 0, base + 5, w, 10, '#6b8b7e', '#344f46');
  for (let x = 5; x + 8 < w; x += 16) frame(c, x, base + 5, Math.min(15, w - x - 4), 8, '#93aa94', '#4e7062');
  frame(c, 0, base + 3, 5, 12, '#58796d', '#344f46');
  frame(c, w - 5, base + 3, 5, 12, '#58796d', '#344f46');
}
const backs = new Map<string, Sprite>();
export function officeSeatBackSprite(o: ObjectDef): Sprite | undefined {
  if (o.facing !== 'up' || !['office-chair','office-sofa'].includes(o.kind)) return;
  const key = `${o.kind}:${o.w}`;
  const cached = backs.get(key);
  if (cached) return cached;
  const w = o.w * TILE;
  const [canvas, c] = makeCanvas(w, 14);
  if (o.kind === 'office-chair') {
    frame(c, 1, 0, w - 2, 12, '#607d8b', '#344954');
    R(c, '#a3b6bd', 3, 2, w - 6, 1);
    R(c, '#4e6876', 3, 9, w - 6, 2);
    R(c, '#445a66', Math.floor(w / 2) - 1, 12, 3, 2);
  } else {
    frame(c, 0, 0, w, 13, '#527267', '#344f46');
    R(c, '#85a08b', 2, 2, w - 4, 2);
    for (let x = 16; x < w - 2; x += 16) R(c, '#416258', x, 4, 1, 6);
  }
  const sprite = { canvas, ox: 0, oy: -1 };
  backs.set(key, sprite);
  return sprite;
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
  const center = Math.floor(w / 2), y = 14;
  if (dining) {
    // Plate, fork and spoon.
    R(c, '#76918a', center - 5, y + 2, 10, 9);
    R(c, '#f2f4e9', center - 3, y + 3, 6, 7);
    R(c, '#819594', center - 10, y, 2, 12);
    for (const dx of [-12, -10, -8]) R(c, '#819594', center + dx, y, 1, 4);
    R(c, '#819594', center + 8, y + 3, 2, 9);
    R(c, '#819594', center + 7, y, 4, 5);
  } else {
    // Small two-tone corporate mark, with staff and counter conveying reception.
    R(c, '#77979b', center - 7, y + 1, 7, 10);
    R(c, '#9fb9b3', center + 1, y - 1, 6, 12);
    R(c, '#c1ceca', center - 7, y + 12, 14, 1);
  }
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
  const center = Math.floor(w / 2);
  R(c, '#506c75', center - 6, 4, 5, 2);
  R(c, '#506c75', center - 5, 2, 3, 2);
  R(c, '#506c75', center + 2, 2, 5, 2);
  R(c, '#506c75', center + 3, 4, 3, 2);
}

function liftExit(c: C2D, w: number, h: number) {
  // Viewed from inside the car: open passage, side jambs and sill, not a flat picture of a door.
  R(c, '#657b83', 0, 1, 5, h - 1); R(c, '#657b83', w - 5, 1, 5, h - 1);
  R(c, '#dbe4e6', 1, 2, 2, h - 5); R(c, '#dbe4e6', w - 3, 2, 2, h - 5);
  R(c, '#6c8189', 5, h - 8, w - 10, 8);
  R(c, '#c8d5d8', 5, h - 7, w - 10, 2);
  R(c, '#a7b7bd', 5, h - 3, w - 10, 2);
}

/** A lobby digital-signage loop: illustrated building, office and floor directory. */
function directoryFrame(c: C2D, w: number, h: number, index: number) {
  frame(c, 1, 0, w - 2, h - 5, '#243a43', '#344e56');
  R(c, '#142a34', 3, 2, w - 6, h - 9);
  R(c, '#83a7b0', 5, 2, w - 10, 1);
  const scene = Math.floor(index / 8), phase = index % 8;
  if (scene === 0) {
    // Blue skyline and a tower, with lit windows and moving clouds.
    R(c, '#608ca3', 4, 4, w - 8, h - 13);
    R(c, '#93b6c6', 8 + phase * 2, 7, 9, 2);
    R(c, '#bcd6dd', 10 + phase * 2, 5, 5, 2);
    for (const [x, top, width] of [[6,15,12],[44,12,12]] as const) {
      R(c, '#496c7f', x, top, width, 23 - top);
      R(c, '#a3bcc6', x + 2, top + 2, 2, 3);
    }
    frame(c, 24, 5, 15, 19, '#c3d2d0', '#4a6575');
    for (let y = 7; y < 21; y += 3) for (let x = 26; x < 37; x += 4)
      R(c, (x + y + phase) % 5 === 0 ? '#f4db99' : '#577f91', x, y, 2, 2);
    R(c, '#35515e', 4, 23, w - 8, 2);
  } else if (scene === 1) {
    // A workplace introduction: employees, desks, and display activity.
    R(c, '#d0ded9', 4, 4, w - 8, h - 13);
    for (let n = 0; n < 3; n++) {
      const x = 8 + n * 17;
      frame(c, x, 11, 13, 8, '#e8e7d9', '#738b91');
      frame(c, x + 2, 7, 9, 6, '#638fa4', '#3d5968');
      R(c, '#bfe1df', x + 4, 9, (phase + n) % 5 + 1, 1);
      R(c, '#936f58', x + 5, 18, 4, 3);
      R(c, ['#557985','#7c8880','#6b718e'][n], x + 4, 21, 6, 3);
    }
    R(c, '#98b0a5', 4, 24, w - 8, 1);
  } else {
    // Floor directory graphic: twelve stories, moving lift car and direction icon.
    R(c, '#223c48', 4, 4, w - 8, h - 13);
    for (let i = 0; i < 12; i++) {
      const x = 8 + (i % 6) * 5, y = 7 + Math.floor(i / 6) * 8;
      frame(c, x, y, 4, 6, (i === phase || i === phase + 4) ? '#f0d78d' : '#639da7', '#3d5f6b');
    }
    frame(c, 43, 6, 10, 17, '#385d6c', '#8bb3ba');
    const liftY = 7 + (7 - phase);
    R(c, '#c2e0d5', 45, liftY, 6, 6);
    R(c, '#7ca5a2', 47, liftY + 1, 1, 4);
  }
  // Discrete slide markers and a stand. No oversized or illegible lettering.
  for (let n = 0; n < 3; n++) R(c, n === scene ? '#e8e0b0' : '#607a81', w / 2 - 7 + n * 6, h - 8, 4, 1);
  R(c, '#566c74', w / 2 - 2, h - 5, 4, 4);
  R(c, '#6e8489', w / 2 - 11, h - 1, 22, 1);
}

function menuFrame(c: C2D, w: number, h: number, index: number) {
  frame(c, 1, 1, w - 2, h - 2, '#263e46', '#526b73');
  R(c, '#4c6971', 3, 3, w - 6, 1);
  const scene = Math.floor(index / 8), phase = index % 8;
  R(c, '#d9e1ce', 4, 5, w - 8, h - 10);
  frame(c, 8, 9, 29, 17, '#ac8a64', '#7e644e');
  frame(c, 10, 11, 25, 12, '#f3eee0', '#d2d7c9');
  if (scene === 0) {
    R(c, '#f7f2dd', 13, 13, 9, 8);
    R(c, '#a96f45', 24, 13, 8, 6);
    R(c, '#6f986b', 23, 19, 10, 2);
    frame(c, 42, 12, 11, 10, '#aa7654', '#8c6249');
  } else if (scene === 1) {
    R(c, '#f8f2dd', 12, 13, 10, 8);
    R(c, '#bc894c', 22, 13, 11, 8);
    R(c, '#e4b471', 24, 15, 3, 3);
    R(c, '#75975b', 29, 17, 2, 2);
    frame(c, 43, 14, 10, 8, '#91ac75', '#627e5e');
  } else {
    R(c, '#b98d50', 12, 13, 21, 8);
    for (let y = 14; y < 20; y += 2) R(c, '#eee0b7', 14 + y % 3, y, 16, 1);
    R(c, '#78975d', 21, 17, 5, 2);
    R(c, '#d9a16b', 30, 15, 3, 3);
  }
  for (let i = 0; i < 2; i++) R(c, '#faf3df', 19 + i * 5 + (phase % 2), 7 - (phase % 3), 1, 3);
  for (let i=0; i<3; i++) R(c, i===scene ? '#547c82' : '#a0b5b2', w/2-8+i*6, h-4, 4, 1);
}
function serverFrame(c: C2D, w: number, h: number, phase: number) {
  frame(c, 1, 0, w - 2, h, '#384d59', '#23333a');
  for (let y = 3, row = 0; y < h - 3; y += 5, row++) {
    frame(c, 3, y, w - 6, 4, '#657884', '#2c414b');
    R(c, row % 3 === phase % 3 ? '#a3edb3' : '#539773', w - 6, y + 1, 1, 1);
  }
}

const OFFICE_ART = new Set([
  'office-workstation', 'office-chair', 'office-sofa', 'office-server', 'office-menu-screen', 'office-meeting-table', 'office-training-table', 'office-executive-desk', 'office-cafeteria-table',
  'office-reception-counter', 'office-dining-counter', 'office-digital-directory', 'office-lift-door', 'office-lift-exit',
  'office-lift-panel', 'office-lift-mirror', 'office-lift-rail',
]);

export function officeObjectSprite(o: ObjectDef): Sprite | undefined {
  if (!OFFICE_ART.has(o.kind)) return;
  const key = JSON.stringify([o.kind, o.w, o.h, o.style, o.facing]);
  const existing = cache.get(key);
  if (existing) return existing;
  const overhang = o.kind.endsWith('-counter') ? 16 : o.kind === 'office-workstation' ? 8 : ['office-chair','office-sofa'].includes(o.kind) ? 6 : 0;
  const w = o.w * TILE, h = o.h * TILE + overhang;
  const [canvas, c] = makeCanvas(w, h);
  if (['office-digital-directory','office-menu-screen','office-server','office-workstation'].includes(o.kind)) {
    const count = o.kind === 'office-digital-directory' || o.kind === 'office-menu-screen' ? 24 : 6;
    const frames = Array.from({length: count}, (_, index) => {
      const [frameCanvas, ctx] = makeCanvas(w, h);
      if (o.kind === 'office-digital-directory') directoryFrame(ctx, w, h, index);
      else if (o.kind === 'office-menu-screen') menuFrame(ctx, w, h, index);
      else if (o.kind === 'office-server') serverFrame(ctx, w, h, index);
      else workstation(ctx, w, h, o.facing === 'up', index);
      return frameCanvas;
    });
    const sprite = {canvas:frames[0], ox:0, oy:-overhang, animation:{frames,frameSeconds:0.5}};
    cache.set(key, sprite);
    return sprite;
  }
  switch (o.kind) {
    case 'office-chair': chair(c, w, h, o.facing === 'up'); break;
    case 'office-sofa': sofa(c, w, h, o.facing === 'up'); break;
    case 'office-meeting-table': case 'office-training-table': case 'office-executive-desk': case 'office-cafeteria-table':
      table(c, w, h, o.kind); break;
    case 'office-reception-counter': case 'office-dining-counter': counter(c, w, h, o.kind === 'office-dining-counter'); break;
    case 'office-lift-door': liftDoor(c, w, h); break;
    case 'office-lift-exit': liftExit(c, w, h); break;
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
