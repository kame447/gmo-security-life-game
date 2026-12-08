/** Procedural pixel art with optional school furniture PNGs. */
import type { ObjectDef } from '../core/types';
import { TILE, hash2, type Facing } from '../core/coords';
import { isExteriorBuilding } from '../core/object-geometry';
import { DEFAULT_APPEARANCE, normalizeAppearance, appearanceKey, type PlayerAppearance } from '../core/appearance';
import { makeCanvas, R, type C2D } from './draw';
import type { AreaRuntime } from '../world/runtime';
import { drawSignText, hasGlyphs, hasProjectedSignText } from './sign-font';
import { buildingRepresentativeColor } from './building-colors';
import { drawPlayer, drawSeatedPlayer, PLAYER_H, PLAYER_W, stageLook, type PlayerFrame } from './player-sprite';
import { drawNpc, NPC_H, NPC_W } from './npc-sprite';
import { agedNpcId } from './family-aging';
import { drawCar } from './car-sprite';
import { furnitureAsset, FURNITURE_URLS } from './furniture-images/catalog';
import { FurnitureImageLoader } from './furniture-images/loader';
import { paintFurnitureImage } from './furniture-images/paint';
import { drawRider, RIDER_H, RIDER_W } from './bicycle-sprite';
import { furnitureSprite } from './furniture/sprites';
import { legacyFurnitureSprite } from './furniture/legacy-art';
import { drawShopExterior, storeFurnishingSprite } from './stores';
import { effectiveObjectFacing } from './stores/rotation';
import { buildingDesign } from './buildings/designs';
import { drawDesignedBuilding } from './buildings/exteriors';
import { isometricBuildingSprite } from './buildings/isometric';
import { drawBikeRack, drawPlanter } from './buildings/props';

export interface Sprite { canvas: HTMLCanvasElement; ox: number; oy: number }
const objects = new Map<string, Sprite>();
const furnitureImages = new FurnitureImageLoader();
const people = new Map<string, Sprite>();
// LRU by whole appearance, each retaining at most four directions × three frames.
const avatars = new Map<string, Map<string, Sprite>>();
const ink = '#39414a', wood = '#926442', lightWood = '#c79560';

function box(c: C2D, x: number, y: number, w: number, h: number, color: string, edge = ink): void {
  R(c, edge, x, y, w, h); R(c, color, x + 1, y + 1, w - 2, h - 2);
}
function glass(c: C2D, x: number, y: number, w = 12, h = 12, lit = false): void {
  box(c, x, y, w, h, lit ? '#f6d990' : '#7ab2c8');
  R(c, lit ? '#fff0bc' : '#b8dfdf', x + 2, y + 2, w - 4, 2);
  R(c, '#dce6df', x + Math.floor(w / 2), y + 1, 1, h - 2);
  R(c, '#f4edcf', x - 1, y + h, w + 2, 2);
}
function door(c: C2D, center: number, bottom: number, w = TILE): void {
  const x = center - w / 2;
  box(c, x, bottom - 23, w, 23, '#e9d7b6');
  box(c, x + 2, bottom - 21, w - 4, 20, '#557f91');
  R(c, '#a6ced3', x + 4, bottom - 19, w - 8, 10);
  R(c, '#dce6df', center, bottom - 20, 1, 18);
  R(c, '#e3ca79', x + w - 5, bottom - 9, 1, 3);
  R(c, '#d2c5a8', x, bottom - 1, w, 1);
}
/**
 * Sign text. Known words use the hand-drawn sign font; anything else falls back to rasterising a local font once,
 * then thresholding alpha for a hard pixel edge.
 */
function label(c: C2D, text: string, center: number, y: number, color = ink): void {
  if (hasGlyphs(text) || hasProjectedSignText(c)) { drawSignText(c, text, center, y + 3, color); return; }
  const [tmp, t] = makeCanvas(text.length * 11 + 4, 13);
  t.font = 'bold 10px sans-serif'; t.textBaseline = 'top'; t.fillStyle = '#fff'; t.fillText(text, 2, 1);
  const pixels = t.getImageData(0, 0, tmp.width, tmp.height).data;
  for (let yy = 0; yy < tmp.height; yy++) for (let xx = 0; xx < tmp.width; xx++) {
    if (pixels[(yy * tmp.width + xx) * 4 + 3] >= 100) R(c, color, Math.round(center - tmp.width / 2) + xx, y + yy, 1, 1);
  }
}
function roof(c: C2D, w: number, y: number, h: number, color: string): void {
  R(c, ink, 1, y + 4, w - 2, h);
  for (let row = 0; row < h - 2; row++) {
    const inset = Math.max(0, 5 - Math.floor(row / 2));
    R(c, color, 2 + inset, y + row, w - 4 - inset * 2, 1);
    if (row % 5 === 3) R(c, '#ffffff26', 3 + inset, y + row, w - 6 - inset * 2, 1);
    if (row % 5 === 4) for (let x = 6 + (Math.floor(row / 5) % 2) * 3; x < w - 4; x += 7) R(c, '#26384844', x, y + row - 3, 1, 4);
  }
  R(c, '#d0d7cd', 7, y, w - 14, 2); R(c, ink, 1, y + h - 1, w - 2, 3);
}

interface FacadeDoor { x: number; width: number }

export function facadeDoor(area: AreaRuntime, building: ObjectDef): FacadeDoor | undefined {
  if (area.def.kind !== 'outdoor' || !building.facilityId || !buildingRepresentativeColor(building)) return;
  const y = building.y + building.h - 1;
  for (let x = building.x; x < building.x + building.w; x++) {
    const portal = area.portalAt.get(y * area.width + x);
    if (portal?.facilityId === building.facilityId) {
      return { x: (portal.from.x - building.x) * TILE, width: (portal.from.w ?? 1) * TILE };
    }
  }
}

function building(c: C2D, o: ObjectDef, w: number, h: number, entry?: FacadeDoor): void {
  const center = (Math.floor(o.w / 2) + 0.5) * TILE;
  const drawDoor = (ctx: C2D, defaultCenter: number, bottom: number, defaultWidth = TILE) => {
    door(ctx, entry ? entry.x + entry.width / 2 : defaultCenter, bottom, entry?.width ?? defaultWidth);
  };
  const style = o.style ?? '0', index = Number(style) || 0;
  const topColor = buildingRepresentativeColor(o)!;
  if (drawDesignedBuilding(c, o, w, h, { topColor, label, glass, door: drawDoor }, entry)) return;
  const wall = ['#ead9b8', '#e5d6c6', '#dadbc6', '#e3c8ac', '#dad9d4'][index % 5];
  box(c, 3, 5, w - 6, h - 5, wall);
  R(c, '#b5aa95', 4, h - 5, w - 8, 4); R(c, '#bcb19c', w - 8, 9, 4, h - 14);
  if (o.kind === 'house') {
    roof(c, w, 0, Math.floor(h * 0.43), topColor);
    const top = Math.floor(h * 0.43) + 6;
    for (let x = 12; x < w - 15; x += 24) glass(c, x, top, 16, 12);
    R(c, '#b6a58c', 5, h - 29, w - 10, 2);
    glass(c, 11, h - 22, 14, 12); glass(c, w - 25, h - 22, 14, 12);
    drawDoor(c, center, h); R(c, ink, center - 12, h - 26, 24, 3);
    R(c, '#a9b3ad', 7, h - 12, 8, 6); R(c, '#7e8c87', 8, h - 10, 6, 1);
    return;
  }
  if (o.kind === 'apartment') {
    box(c, 2, 0, w - 4, 16, topColor); box(c, 6, 3, w - 12, 9, '#dfe1d6');
    box(c, w - 26, 4, 14, 7, '#acb6b8');
    for (let y = 20; y < h - 22; y += 20) {
      for (let x = 10; x < w - 18; x += 20) glass(c, x, y, 14, 10);
      R(c, '#73818b', 6, y + 13, w - 12, 5); R(c, '#e5e5d8', 6, y + 12, w - 12, 1);
      for (let x = 8; x < w - 6; x += 4) R(c, '#c8d0c9', x, y + 13, 1, 4);
    }
    drawDoor(c, center, h); R(c, '#666e78', center - 17, h - 26, 34, 4);
    glass(c, 10, h - 20, 15, 12); return;
  }
  if (o.kind === 'shop') {
    drawShopExterior(c, o, w, h, { topColor, wall, label, glass, door: drawDoor, roof });
    return;
  }
  if (o.kind === 'university') {
    // れんがの棟に柱と三角の屋根のある正面玄関。
    const cx = w / 2;
    box(c, 3, 12, w - 6, h - 12, '#b4664f');
    for (let y = 16; y < h - 4; y += 4) {
      R(c, '#9b5543', 4, y, w - 8, 1);
      for (let x = 4 + (y / 4 % 2) * 4; x < w - 4; x += 8) R(c, '#9b5543', x, y + 1, 1, 3);
    }
    box(c, 1, 4, w - 2, 10, topColor); R(c, '#e9e2d0', 2, 11, w - 4, 2);
    for (const y of [22, 50]) for (let x = 10; x < w - 18; x += 18) {
      if (Math.abs(x + 6 - cx) < 44) continue;
      glass(c, x, y, 12, 18);
    }
    box(c, cx - 38, 18, 76, h - 18, '#efe8d6');
    for (let row = 0; row < 14; row++) {
      const half = 4 + Math.round(row * 2.9);
      R(c, row === 13 ? ink : '#e3dac4', cx - half, 6 + row, half * 2, 1);
      R(c, ink, cx - half - 1, 6 + row, 1, 1); R(c, ink, cx + half, 6 + row, 1, 1);
    }
    R(c, ink, cx - 41, 20, 82, 2); R(c, '#f7f1e2', cx - 40, 22, 80, 9); R(c, '#d6ccb4', cx - 40, 30, 80, 1);
    for (let x = cx - 36; x < cx + 36; x += 8) R(c, '#ddd3bd', x, 25, 4, 3);
    for (const x of [cx - 33, cx - 24, cx + 19, cx + 28]) {
      R(c, ink, x - 1, 31, 7, h - 37); R(c, '#fbf6e8', x, 31, 5, h - 38); R(c, '#d9cfb8', x + 3, 31, 2, h - 38);
    }
    drawDoor(c, cx, h - 4, 2 * TILE);
    R(c, '#d8d0bd', cx - 40, h - 5, 80, 2); R(c, '#c6bda8', cx - 44, h - 3, 88, 3); R(c, ink, cx - 44, h - 1, 88, 1);
    const plaque = cx + 4 * TILE;
    box(c, plaque - 14, h - 32, 28, 15, '#f2e0ba');
    drawSignText(c, '大学', plaque, h - 29, '#8a6042');
    return;
  }
  if (o.kind === 'office') {
    box(c, 2, 0, w - 4, h, topColor);
    box(c, 6, 9, w - 12, 10, '#a4c9d1', '#334d5b');
    const windowWidth = Math.floor((w - 24) / 3);
    for (let y = 23; y < h - 38; y += 20) {
      for (let col = 0; col < 3; col++) {
        const x = 8 + col * (windowWidth + 4);
        box(c, x, y, windowWidth, 15, '#91bfcd', '#334d5b');
        R(c, '#c7dce0', x + 2, y + 2, windowWidth - 4, 2);
      }
    }
    box(c, 6, h - 20, 37, 18, '#85b7c8', '#334d5b');
    door(c, center, h);
    const plaque = center + 24;
    box(c, plaque - 14, h - 32, 28, 15, '#edf1dc');
    drawSignText(c, '会社', plaque, h - 29, '#417284');
    return;
  }
  if (o.kind === 'school') {
    const cx = w / 2, plaqueCenter = cx + 2 * TILE;
    const showPlaque = o.style === 'high-school';
    box(c, 1, 13, w - 2, 15, topColor);
    for (let y = 36; y < h - 23; y += 25) {
      R(c, '#bba98b', 5, y - 4, w - 10, 3);
      for (let x = 10; x < w - 19; x += 20) {
        if (showPlaque && y + 15 > h - 31 && x < plaqueCenter + 14 && x + 15 > plaqueCenter - 14) continue;
        glass(c, x, y, 15, 15);
      }
    }
    // Central two portal columns straddle w/2; their combined centre is w/2.
    box(c, w / 2 - 20, 3, 40, h - 4, '#ebdfbf'); box(c, w / 2 - 23, 0, 46, 7, '#b6c3c6');
    const cy = 24;
    for (let yy = -10; yy <= 10; yy++) for (let xx = -10; xx <= 10; xx++) {
      const d = xx * xx + yy * yy; if (d <= 100) R(c, d > 77 ? ink : '#fff3d6', cx + xx, cy + yy, 1, 1);
    }
    R(c, ink, cx, cy - 6, 1, 7); R(c, ink, cx, cy, 6, 1);
    glass(c, cx - 10, 45, 20, 16); drawDoor(c, cx, h, 2 * TILE);
    R(c, '#8c9b9d', cx - 25, h - 28, 50, 4); R(c, '#f4e7c6', cx - 24, h - 30, 48, 2);
    if (showPlaque) {
      // 白い銘板に黒の文字。太さは中学校の「中学」と同じ太字。
      box(c, plaqueCenter - 14, h - 31, 28, 15, '#f4ecd6');
      drawSignText(c, '高校', plaqueCenter, h - 28, '#f4ecd6', { ink: '#2b2118' });
    }
    return;
  }
  if (o.kind === 'gym') {
    for (let x = 0; x < w; x++) {
      const curve = Math.round(18 * Math.sqrt(Math.max(0, 1 - ((x - w / 2) / (w / 2)) ** 2)));
      R(c, ink, x, 22 - curve, 1, 39 + curve);
      R(c, x % 9 === 0 ? '#a3beca' : topColor, x, 24 - curve, 1, 35 + curve);
    }
    R(c, '#e8daba', 4, 62, w - 8, h - 64);
    for (let x = 12; x < w - 15; x += 22) glass(c, x, 69, 16, 12);
    drawDoor(c, center, h, 2 * TILE); return;
  }
  if (o.kind === 'station') {
    roof(c, w, 0, 32, topColor);
    for (let x = 12; x < w - 18; x += 23) glass(c, x, 39, 17, 16, true);
    R(c, '#536678', 6, 59, w - 12, 4);
    for (let x = 13; x < w - 9; x += 39) R(c, '#c4bba1', x, 61, 4, h - 62);
    box(c, center - 25, 30, 50, 17, '#fbefcf'); label(c, 'えき', center, 32);
    drawDoor(c, center, h, 2 * TILE); return;
  }
  // Open wooden gazebo, with no opaque wall behind its posts.
  c.clearRect(0, 0, w, h);
  R(c, '#baa17c', 3, h - 6, w - 6, 5);
  for (const x of [9, w - 12]) { R(c, ink, x, 15, 4, h - 18); R(c, lightWood, x + 1, 15, 2, h - 19); }
  R(c, wood, 12, h - 13, w - 24, 4); roof(c, w, 1, 20, topColor);
}

function furnishing(c: C2D, kind: string, w: number, h: number): boolean {
  switch (kind) {
    case 'shopshelf':
      box(c, 0, 0, w, h, '#d8d6be');
      for (const y of [2, 8]) {
        R(c, '#776b57', 2, y + 4, w - 4, 2);
        for (let x = 3; x < w - 3; x += 4) { R(c, ['#c77d5a', '#d5b764', '#7b9b77', '#819ba7'][Math.floor(x / 4) % 4], x, y, 3, 4); R(c, '#f1dfaf', x + 1, y + 1, 1, 1); }
      }
      return true;
    case 'cooler':
      box(c, 0, 0, w, h, '#d6e2df');
      for (const x of [2, w / 2 + 1]) {
        box(c, x, 1, w / 2 - 3, h - 3, '#9ebfc2');
        for (let bx = x + 2; bx < x + w / 2 - 5; bx += 4) for (const y of [3, 8]) { R(c, '#668f86', bx, y, 2, 4); R(c, '#eddfaf', bx, y + 1, 2, 1); }
        R(c, '#f3ebc9', x + w / 2 - 6, 5, 1, 5);
      }
      R(c, '#6d888c', 1, h - 2, w - 2, 1); return true;
    case 'magazine':
      box(c, 0, 2, w, h - 2, wood);
      for (let x = 2; x < w - 3; x += 7) {
        box(c, x, 0, 6, 10, ['#d2b28c', '#8aadb0', '#c78c82', '#c2c38d'][Math.floor(x / 7) % 4]);
        R(c, '#f7e9c9', x + 1, 2, 4, 1); R(c, '#f7e9c9', x + 1, 5, 3, 3);
      }
      R(c, '#c49d6b', 0, 10, w, 2); return true;
    case 'counter':
      box(c, 0, 5, w, h - 5, '#b7baaa'); R(c, '#e1dfc6', 1, 5, w - 2, 3);
      R(c, '#74928d', 1, h - 4, w - 2, 3);
      box(c, w - 18, 0, 13, 7, '#667d82'); R(c, '#98bbbd', w - 16, 1, 8, 3);
      R(c, '#e7e4cd', w - 17, 7, 13, 3); R(c, '#4b6064', w - 14, 8, 6, 1);
      box(c, 5, 1, 7, 5, '#f0d7a2'); return true;
    case 'bed':
      box(c, 2, 1, w - 4, h - 2, wood); box(c, 4, 4, w - 8, h - 8, '#efe5ca');
      box(c, 7, 6, w - 14, 9, '#fff5dc', '#c7bba1'); R(c, '#698cab', 4, 18, w - 8, h - 23);
      for (let y = 21; y < h - 6; y += 7) R(c, '#92b2c4', 5, y, w - 10, 2); return true;
    case 'desk': case 'tdesk': case 'sdesk': case 'lowtable': case 'table': {
      const top = kind === 'sdesk' ? 2 : 1;
      R(c, ink, 3, h - 5, 3, 5); R(c, ink, w - 6, h - 5, 3, 5);
      box(c, 1, top, w - 2, h - 5, lightWood); R(c, '#e3ba7d', 3, top + 2, w - 6, 2);
      if (kind === 'lowtable') { box(c, w / 2 - 5, 3, 10, 7, '#30434f'); R(c, '#8dbfc7', w / 2 - 3, 4, 6, 4); }
      else if (kind === 'table') { box(c, w / 2 - 4, h / 2 - 4, 8, 8, '#f4e4bc'); R(c, '#5b8956', w / 2 - 2, h / 2 - 3, 4, 4); }
      else { R(c, '#f9edcc', 4, 3, kind === 'sdesk' ? 5 : 9, 5); R(c, '#5c7e88', 5, 5, 3, 1); }
      return true;
    }
    case 'bookshelf': case 'shelf':
      box(c, 0, 0, w, h - 1, wood);
      for (let y = 2; y < h - 3; y += 6) { for (let x = 2; x < w - 2; x += 3) R(c, ['#a85c54', '#d9b76e', '#769787', '#738ca2'][Math.floor(x / 3) % 4], x, y, 2, 4); R(c, '#dbb57c', 1, y + 4, w - 2, 1); } return true;
    case 'sofa':
      box(c, 1, 0, w - 2, h - 1, '#6e8972'); R(c, '#a4b39a', 4, 2, w - 8, 4);
      for (let x = 6; x < w - 6; x += 12) box(c, x, 7, 11, 7, '#8ca486', '#60786b');
      R(c, '#42574e', 1, 4, 4, 10); R(c, '#42574e', w - 5, 4, 4, 10); return true;
    case 'tv':
      box(c, 1, 10, w - 2, 6, wood); box(c, 4, 0, w - 8, 12, '#304754'); R(c, '#7a9fa6', 6, 2, w - 12, 6); R(c, '#aeccce', 7, 2, 6, 2); return true;
    case 'kitchen':
      box(c, 0, 0, w, h, '#d9d9c9'); R(c, '#aab9b7', 1, 1, w - 2, 6);
      box(c, 9, 1, 18, 5, '#657e88'); R(c, '#e2e4d6', 16, 0, 2, 4);
      for (const x of [42, 52]) box(c, x, 1, 7, 5, '#4c5558');
      for (let x = 4; x < w - 2; x += 15) { R(c, '#a6ac9e', x, 8, 1, 6); R(c, '#606f71', x + 4, 9, 5, 1); } return true;
    case 'fridge':
      box(c, 1, 0, w - 2, h, '#e5e7dd'); R(c, '#9dada8', 2, 6, w - 4, 1); R(c, '#5e7077', 11, 3, 1, 2); R(c, '#5e7077', 11, 9, 1, 4); return true;
    case 'toybox':
      box(c, 1, 4, w - 2, 11, '#bd7b58'); R(c, '#e2b875', 0, 3, w, 3); R(c, '#748da4', 3, 0, 4, 4); R(c, '#dcad5d', 9, 1, 4, 3); return true;
    case 'plant':
      box(c, 5, 9, 7, 7, '#b78058'); R(c, '#3f7653', 7, 3, 2, 8); R(c, '#639858', 2, 3, 6, 4); R(c, '#8fae64', 8, 0, 5, 4); R(c, '#487e51', 9, 5, 6, 4); return true;
    case 'rug':
      box(c, 0, 0, w, h, '#b88876', '#c5ac88'); box(c, 3, 3, w - 6, h - 6, '#cda28a', '#e1c39b');
      for (let x = 6; x < w - 4; x += 6) { R(c, '#ead2ad', x, 6, 2, 2); R(c, '#ead2ad', x, h - 8, 2, 2); } return true;
    case 'blackboard':
      box(c, 0, 0, w, h, '#355f50', wood); R(c, '#c6cbb1', 10, 4, 24, 1); R(c, '#c6cbb1', 12, 7, 16, 1);
      for (let x = 44; x < 76; x += 8) { R(c, '#aebfa6', x, 4, 5, 1); R(c, '#aebfa6', x + 2, 3, 1, 7); }
      R(c, '#d7b983', 0, h - 3, w, 3); R(c, '#f3edce', w - 19, h - 4, 5, 2); R(c, '#9f7162', w - 10, h - 5, 6, 3); return true;
    case 'stairs':
      if (h > TILE) {
        // 縦長の階段：上の壁へ向かって上る。手前ほど明るい踏み面と、影になる蹴込み、両側の側板と手すり。
        const steps = Math.floor(h / 5);
        for (let i = 0; i < steps; i++) {
          const y = i * 5, light = ['#8a6446', '#9a7050', '#aa7d59', '#b98a62', '#c79a6e', '#d4a97a'][Math.min(5, Math.floor(i * 6 / steps))];
          R(c, light, 2, y, w - 4, 3); R(c, '#e6c296', 2, y, w - 4, 1); R(c, '#5c4130', 2, y + 3, w - 4, 2);
        }
        R(c, '#4a3426', 0, 0, 2, h); R(c, '#4a3426', w - 2, 0, 2, h);
        R(c, '#6e4d36', w - 3, 0, 1, h); R(c, '#e6c296', 1, 0, 1, h);
        for (let y = 4; y < h - 2; y += 10) R(c, '#3a2a20', w - 2, y, 2, 3);
        return true;
      }
      // Steps rising toward the top wall: darker treads further up.
      for (let i = 0; i < 4; i++) { R(c, ['#7d5a3f', '#946c4b', '#ab815b', '#c0976c'][i], 0, i * 4, w, 4); R(c, '#5c4130', 0, i * 4 + 3, w, 1); }
      R(c, '#5c4130', 0, 0, 1, h); R(c, '#5c4130', w - 1, 0, 1, h); return true;
    case 'office-desk':
      // 会社の机：白い天板、奥にモニター、手前にキーボード。
      R(c, ink, 3, h - 5, 2, 5); R(c, ink, w - 5, h - 5, 2, 5);
      box(c, 1, 4, w - 2, h - 8, '#e4e2da'); R(c, '#c9c6bc', 2, h - 5, w - 4, 1);
      box(c, w / 2 - 7, 0, 14, 9, '#2f3a44'); R(c, '#7fb3c9', w / 2 - 5, 1, 10, 6); R(c, '#b9dbe6', w / 2 - 5, 1, 10, 1);
      R(c, ink, w / 2 - 1, 9, 2, 1); R(c, '#f6f5f0', w / 2 - 6, 10, 12, 2); R(c, '#9aa3a6', w / 2 - 5, 10, 10, 1);
      R(c, '#f9edcc', 3, 6, 5, 4); return true;
    case 'lecture-desk':
      // 講義室の長机：奥に天板、手前に1マスごとの座席。
      box(c, 0, 1, w, 8, lightWood); R(c, '#e3ba7d', 2, 2, w - 4, 1); R(c, wood, 1, 8, w - 2, 1);
      for (let x = 0; x < w; x += 16) {
        R(c, ink, x + 3, 10, 10, 5); R(c, '#5f7f9a', x + 4, 10, 8, 4); R(c, '#86a3b8', x + 4, 10, 8, 1);
        R(c, '#f9edcc', x + 5, 3, 6, 4); R(c, '#5c7e88', x + 6, 4, 4, 1);
      }
      return true;
    case 'copier':
      // コピー機：灰色の本体と、手前の操作盤・用紙。
      box(c, 1, 2, w - 2, h - 2, '#cfd3d1'); R(c, '#9da4a6', 2, 2, w - 4, 3); R(c, '#e9ecea', 2, 5, w - 4, 1);
      R(c, '#fbfbf7', 4, 7, w - 8, 3); R(c, '#5d6670', w - 6, 11, 3, 2); R(c, '#76c06b', w - 5, 11, 1, 1);
      R(c, '#8b9294', 2, h - 3, w - 4, 1); return true;
    case 'whiteboard':
      box(c, 0, 1, w, h - 3, '#f7f8f4', '#8d969a');
      R(c, '#3d6fb0', 4, 4, Math.min(14, w - 8), 1); R(c, '#c04b4b', 4, 7, Math.min(20, w - 8), 1);
      if (w > 40) { R(c, '#3d6fb0', w / 2 + 2, 4, 1, 6); R(c, '#3d6fb0', w / 2 + 2, 9, 12, 1); }
      R(c, '#8d969a', 2, h - 2, w - 4, 2); R(c, '#c04b4b', 6, h - 3, 4, 1); R(c, '#3d6fb0', 12, h - 3, 4, 1); return true;
    case 'screen':
      // プロジェクターのスクリーン：上の巻き取り部と、映っている資料。
      R(c, '#5d6670', 0, 0, w, 2); box(c, 1, 2, w - 2, h - 3, '#fbfbf7', '#c9ccc6');
      R(c, '#9cc3d9', 4, 4, w - 8, 2); for (let x = 5; x < w - 8; x += 9) R(c, '#c7cbc4', x, 8, 6, 1);
      R(c, '#e3a85b', w - 12, 8, 5, 3); return true;
    case 'noticeboard':
      // 掲示板：コルクに色とりどりのチラシ。
      box(c, 0, 1, w, h - 2, '#c49a6c', wood);
      for (let x = 3, i = 0; x < w - 8; x += 11, i++) {
        R(c, ['#f3e7a8', '#a9d3e6', '#f2b8b0', '#c7e2b1'][i % 4], x, 3 + (i % 2) * 2, 8, 7);
        R(c, '#c04b4b', x + 3, 3 + (i % 2) * 2, 2, 1);
      }
      return true;
    case 'window': glass(c, 1, 0, w - 2, h - 2); R(c, '#e9d4ab', 1, 0, 4, h - 1); R(c, '#e9d4ab', w - 5, 0, 4, h - 1); return true;
    default: return false;
  }
}

function prop(c: C2D, o: ObjectDef, w: number, h: number): void {
  if (o.kind === 'bike-rack') { drawBikeRack(c, w, h); return; }
  if (o.kind === 'planter') { drawPlanter(c, w, h); return; }
  if (furnishing(c, o.kind, w, h)) return;
  switch (o.kind) {
    case 'school-toilet':
      box(c, 3, 1, 10, 6, '#e9f2ef', '#7e9693');
      box(c, 4, 6, 8, 9, '#e9f2ef', '#7e9693');
      box(c, 6, 8, 4, 5, '#a6c5cb', '#d1e1db');
      R(c, '#718481', 5, 3, 2, 1);
      return;
    case 'school-court-line':
      if (w > h) R(c, '#f5eccd', 0, h / 2, w, 1);
      else R(c, '#f5eccd', w / 2, 0, 1, h);
      return;
    case 'counter-side-panel':
      box(c, 1, 2, w - 2, h - 2, '#a18d71', '#605744');
      R(c, '#d8c5a7', 2, 3, w - 4, 3);
      return;
    case 'ticket-window-side':
      box(c, 0, 0, w, h, '#d2e2dc', '#4c696b');
      R(c, '#93b6ad', 2, 2, w - 4, h - 7);
      R(c, '#f0f5df', 2, 2, w - 4, 2);
      return;
    case 'ticket-window-counter':
      box(c, 0, 2, w, h - 2, '#d4e5dd', '#4c696b');
      R(c, '#f6f2d9', 1, 3, w - 2, 3);
      R(c, '#548784', 1, 7, w - 2, 2);
      box(c, w / 2 - 9, 7, 18, 9, '#f9ecc1', '#4c696b');
      R(c, '#548784', w / 2 - 5, 9, 10, 1);
      R(c, '#548784', w / 2 - 5, 12, 6, 1);
      return;
    case 'school-label': {
      if (o.style === 'toilet-all') {
        // 駅のトイレ：男女の人型を並べた札（2026-12-08 のテストプレイの指摘）。
        box(c, 0, 1, w, h - 2, '#f0f1e6', '#4c5a5a');
        for (const [x, color, female] of [[w / 2 - 9, '#315c7a', false], [w / 2 + 2, '#814852', true]] as const) {
          R(c, color, x + 2, 3, 3, 3); R(c, color, x, 7, 7, 2);
          if (female) { R(c, color, x + 1, 9, 5, 2); R(c, color, x, 11, 7, 1); } else R(c, color, x + 2, 8, 3, 4);
          R(c, color, x + 1, 12, 2, 1); R(c, color, x + 4, 12, 2, 1);
        }
        return;
      }
      const style = o.style?.replace(/-ja$/, '');
      if (style === 'toilet-boys' || style === 'toilet-girls') {
        const female = style === 'toilet-girls';
        const color = female ? '#814852' : '#315c7a';
        box(c, 0, 1, w, h - 2, '#f0f1e6', color);
        R(c, color, 5, 3, 3, 3);
        R(c, color, 3, 7, 7, 2);
        if (female) { R(c, color, 4, 9, 5, 2); R(c, color, 3, 11, 7, 1); }
        else R(c, color, 5, 8, 3, 4);
        R(c, color, 4, 12, 2, 1); R(c, color, 7, 12, 2, 1);
        const glyph = female
          ? ['...#....', '...#....', '..#.....', '########', '.#...#..', '#...#...', '.###....', '...##...', '..#..#..', '##....#.']
          : ['#######.', '#..#..#.', '#######.', '#..#..#.', '#######.', '...#....', '########', '...#...#', '..#....#', '##...##.'];
        for (let y = 0; y < glyph.length; y++) for (let x = 0; x < glyph[y].length; x++) {
          if (glyph[y][x] === '#') R(c, color, 13 + x, 3 + y, 1, 1);
        }
        if (w >= 32 && style === o.style) {
          const wc = ['#.#.###', '#.#.#..', '#.#.#..', '###.#..', '.#..###'];
          for (let y = 0; y < wc.length; y++) for (let x = 0; x < wc[y].length; x++) {
            if (wc[y][x] === '#') R(c, color, w - 9 + x, 6 + y, 1, 1);
          }
        }
        return;
      }
      const [type, grade, section] = (o.style ?? '').split('-');
      const text = type === 'entrance' ? '玄関' : type === 'class' ? `${grade}-${section}`
        : o.style === 'staff-room' ? '職員室' : type === 'gym' ? '体育館'
        : `${type === 'up' ? '↑' : type === 'down' ? '↓' : ''}${grade}F`;
      box(c, 0, 1, w, h - 2, '#e7eee0', '#62786b');
      // ドット文字（玄関）は 10 ドットの高さがあるので、枠の内側に収まるよう上に寄せる。
      label(c, text, w / 2, hasGlyphs(text) ? 0 : 2, '#293f39');
      return;
    }
    case 'school-door':
      box(c, 0, 0, w, h, '#ae8661', '#624936');
      R(c, '#343d3a', 4, 3, w - 8, h - 6);
      R(c, '#b7c2ad', 4, h - 4, w - 8, 3);
      box(c, 4, 3, Math.floor(w / 3), h - 7, '#cfae81', '#85623e');
      R(c, '#615543', Math.floor(w / 3), 8, 2, 2);
      return;
    case 'school-bulletin':
      box(c, 0, 0, w, h, '#b68355', '#6c583f');
      for (let x = 4; x + 8 < w; x += 12) {
        const y = x % 8 === 4 ? 2 : 4;
        R(c, x % 8 === 4 ? '#fff0c2' : '#d7ebdd', x, y, 8, 10);
        R(c, '#805952', x + 3, y, 2, 1);
        R(c, '#8c8b73', x + 1, y + 4, 6, 1);
        R(c, '#8c8b73', x + 1, y + 6, 4, 1);
      }
      return;
    case 'tree': {
      const cherry = o.style === 'cherry', dark = o.style === 'dark';
      // 秋の紅葉（render/season.ts）。赤い木と黄色い木を、場所で決めて混ぜる。
      const autumnRed = o.style === 'autumn-red', autumnYellow = o.style === 'autumn-yellow';
      R(c, '#344b3e55', 8, 34, 20, 5); R(c, '#5b4937', 15, 17, 5, 21); R(c, '#a18150', 16, 19, 2, 17);
      const colors = autumnRed ? ['#8e3b2a', '#c4552f', '#e0803c', '#f2b35a']
        : autumnYellow ? ['#9a6a1f', '#c9922b', '#e3b844', '#f6dc7a']
        : cherry ? ['#a76883', '#d88fa8', '#efb4c5', '#ffe0d9'] : dark ? ['#294c42', '#36654d', '#47795a', '#679466'] : ['#355f43', '#55854b', '#7d9d52', '#a5b869'];
      const leaf = (cx: number, cy: number, rx: number, ry: number, color: string) => {
        for (let dy = -ry; dy <= ry; dy++) {
          const dx = Math.floor(rx * Math.sqrt(Math.max(0, 1 - (dy / ry) ** 2)));
          R(c, color, cx - dx, cy + dy, dx * 2 + 1, 1);
        }
      };
      leaf(17, 17, 15, 14, colors[0]);
      leaf(10, 13, 9, 9, colors[0]); leaf(23, 12, 9, 10, colors[0]); leaf(15, 8, 10, 8, colors[0]);
      leaf(17, 15, 13, 12, colors[1]); leaf(10, 12, 7, 7, colors[2]);
      leaf(16, 8, 8, 6, colors[2]); leaf(23, 12, 7, 7, colors[1]);
      leaf(11, 9, 5, 4, colors[3]); leaf(8, 16, 4, 4, colors[2]); leaf(19, 21, 6, 5, colors[1]);
      for (let n = 0; n < 40; n++) {
        const x = 4 + Math.floor(hash2(n, 3) * 26), y = 3 + Math.floor(hash2(n, 7) * 24);
        if (((x - 16) / 13) ** 2 + ((y - 14) / 12) ** 2 < 0.85) {
          R(c, colors[x + y < 29 ? 3 : 2], x, y, n % 3 === 0 ? 2 : 1, 1);
        }
      }
      return;
    }
    case 'bench':
      for (const x of [5, w - 8]) R(c, ink, x, 6, 3, 10);
      for (const y of [0, 4, 9]) { box(c, 1, y, w - 2, 4, lightWood, wood); } return;
    case 'lamp':
      R(c, ink, 7, 7, 3, h - 8); R(c, '#879998', 8, 8, 1, h - 10); R(c, ink, 4, h - 2, 9, 2);
      box(c, 3, 1, 11, 10, '#f8e4a1'); R(c, '#6b7a76', 2, 0, 13, 3); return;
    case 'vending':
      box(c, 1, 0, 14, 16, '#b5534c'); box(c, 3, 2, 10, 8, '#d9ded2');
      for (let x = 4; x <= 10; x += 3) for (const y of [3, 6]) R(c, x % 2 ? '#6b9a9c' : '#d6a85d', x, y, 2, 2);
      R(c, '#283d45', 4, 12, 7, 2); R(c, '#e7d698', 12, 10, 1, 2); return;
    case 'postbox':
      R(c, ink, 7, 8, 3, 8); box(c, 2, 0, 12, 11, '#b94e45'); R(c, '#f5dbbd', 5, 2, 6, 1); R(c, '#f5dbbd', 7, 3, 2, 3); R(c, '#402f32', 4, 7, 8, 1); return;
    case 'board':
      R(c, wood, 3, 7, 3, 9); R(c, wood, w - 6, 7, 3, 9); box(c, 1, 0, w - 2, 13, '#697f69', wood);
      for (const x of [5, 14, 22]) { R(c, '#f4e4bb', x, 3, 5, 7); R(c, '#aa8a73', x + 1, 5, 3, 1); } return;
    case 'school-gatepost':
      box(c, 1, 2, w - 2, h - 2, '#aeb6b2', '#5b6969');
      R(c, '#cbd1c8', 0, 0, w, 3); R(c, '#858e8b', 2, h - 3, w - 4, 2);
      if (o.style === 'nameplate' || o.style === 'nameplate-high') {
        box(c, 3, 4, w - 6, 14, '#ded1ac');
        drawSignText(c, o.style === 'nameplate-high' ? '高校' : '中学', w / 2, 6, '#75613a');
      }
      return;
    case 'sign':
      R(c, wood, 7, 8, 3, 8); box(c, 1, 0, 14, 10, '#f0e6bf', '#527d8b');
      R(c, '#526a73', 4, 3, 8, 1); R(c, '#526a73', 4, 6, 6, 1); return;
    case 'busstop':
      R(c, '#657a7b', 7, 8, 2, 8); box(c, 2, 0, 12, 9, '#f0e6bf', '#527d8b'); R(c, '#b66752', 4, 2, 8, 2); R(c, '#6b8a92', 5, 6, 6, 1); R(c, ink, 4, 15, 8, 1); return;
    case 'car': drawCar(c, Number(o.style) || 0); return;
    case 'slide':
      R(c, ink, 3, 8, 3, h - 8); R(c, ink, 12, 8, 3, h - 8);
      R(c, '#d6b768', 4, 9, 1, h - 9); R(c, '#d6b768', 13, 9, 1, h - 9);
      for (let y = 15; y < h; y += 5) R(c, '#d5cda3', 6, y, 6, 2);
      box(c, 3, 7, 19, 5, '#dbb96b');
      R(c, '#b66b50', 4, 0, 2, 8); R(c, '#b66b50', 18, 0, 2, 8); R(c, '#b66b50', 4, 0, 16, 2);
      for (let y = 11; y < h - 1; y++) {
        const x = 15 + Math.floor((y - 11) / 2);
        R(c, ink, x, y, 8, 1); R(c, '#438cac', x + 1, y, 6, 1); R(c, '#a9d5d6', x + 2, y, 3, 1);
      }
      R(c, '#7db3bd', 23, h - 2, 8, 2); return;
    case 'swing':
      R(c, '#926b4d', 2, 0, w - 4, 3);
      for (const x of [3, w - 6]) R(c, '#5e7e78', x, 3, 3, h - 3);
      for (const x of [12, 29]) { R(c, '#b4bcb0', x, 3, 1, 8); R(c, '#b4bcb0', x + 6, 3, 1, 8); box(c, x - 2, 11, 11, 4, lightWood); } return;
    case 'goal':
      R(c, '#eff0d3', 1, 0, 3, h); R(c, '#eff0d3', 3, 0, w - 4, 2); R(c, '#eff0d3', w - 3, 1, 2, h - 2);
      for (let y = 4; y < h; y += 4) R(c, '#e8e6cb', 4, y, w - 7, 1);
      for (let x = 5; x < w - 3; x += 4) R(c, '#e8e6cb', x, 2, 1, h - 3); return;
    case 'train':
      for (let x = 0; x < w; x += 64) {
        const cw = Math.min(62, w - x); box(c, x, 1, cw, h - 2, '#e2e0cd'); R(c, '#70939c', x + 3, 2, cw - 6, 4);
        R(c, '#587c9e', x + 1, h - 11, cw - 2, 5);
        for (let wx = x + 5; wx < x + cw - 8; wx += 12) glass(c, wx, 9, 9, 9, true);
        R(c, ink, x + 8, h - 3, 9, 3); R(c, ink, x + cw - 18, h - 3, 9, 3);
      } return;
    case 'track': {
      // Pixel-rounded concentric lanes; unpainted middle reveals the school dirt.
      const radius = Math.floor(h / 2) - 5;
      for (let lane = 0; lane < 3; lane++) {
        const r = radius - lane * 7;
        for (let i = 0; i <= r * 4; i++) {
          const angle = -Math.PI / 2 + Math.PI * i / (r * 4);
          const dx = Math.round(r * Math.cos(angle)), dy = Math.round(r * Math.sin(angle));
          R(c, '#f7e9c3', radius + 5 - dx, h / 2 + dy, 1, 1); R(c, '#f7e9c3', w - radius - 6 + dx, h / 2 + dy, 1, 1);
        }
        R(c, '#f7e9c3', radius + 5, h / 2 - r, w - radius * 2 - 10, 1); R(c, '#f7e9c3', radius + 5, h / 2 + r, w - radius * 2 - 10, 1);
      }
      R(c, '#f7e9c3', w / 2 + 28, 5, 1, 15); return;
    }
    case 'flowerbed':
      box(c, 0, 0, w, h, '#736e48', '#ad8966');
      for (let x = 3; x < w - 2; x += 5) for (const y of [3, 9]) { R(c, '#6c9352', x, y + 2, 3, 3); R(c, (x + y) % 2 ? '#e6b17e' : '#f0d7b4', x, y, 3, 2); } return;
    default: box(c, 3, 4, Math.max(3, w - 6), Math.max(3, h - 8), '#939b8a', '#747d72');
  }
}

export function objectSprite(o: ObjectDef, entry?: FacadeDoor): Sprite {
  const furniture = furnitureSprite(o) ?? legacyFurnitureSprite(o);
  if (furniture) return furniture;
  const candidate = furnitureAsset(o);
  const asset = candidate?.file.startsWith('school/') ? candidate : undefined;
  const key = JSON.stringify([o.kind, o.w, o.h, o.style ?? '', effectiveObjectFacing(o), asset?.id ?? '', buildingDesign(o)?.id ?? '', entry?.x, entry?.width]);
  const cached = objects.get(key); if (cached) return cached;
  const store = storeFurnishingSprite(o);
  if (store) { objects.set(key, store); return store; }
  const tree = o.kind === 'tree';
  const oy = tree ? -24 : o.kind === 'lamp' ? -20 : o.kind === 'bike-rack' ? -14 : o.kind === 'planter' ? -8 : o.kind === 'school-gatepost' ? -10 : 0;
  const w = o.w * TILE, h = o.h * TILE;
  const [canvas, c] = makeCanvas(tree ? 34 : w, tree ? 40 : h - oy);
  if (buildingRepresentativeColor(o)) building(c, o, w, h, entry);
  else prop(c, o, w, tree ? h : h - oy);
  const sprite = { canvas, ox: tree ? -9 : 0, oy };
  objects.set(key, sprite);
  if (asset) {
    void furnitureImages.load(asset, FURNITURE_URLS).then(result => {
      paintFurnitureImage(canvas, result);
    }).catch(() => { /* Keep procedural artwork on unexpected load/paint failures. */ });
  }
  return sprite;
}

/** Exterior geometry shares the ground projection; ordinary objectSprite remains the editor's plan view. */
export function projectedObjectBuilding(o: ObjectDef, entry?: FacadeDoor): Sprite | undefined {
  if (!isExteriorBuilding(o)) return;
  const key = `isometric:${JSON.stringify([o.kind, o.w, o.h, o.style ?? '', o.facilityId ?? '', entry?.x, entry?.width])}`;
  const cached = objects.get(key); if (cached) return cached;
  const sprite = isometricBuildingSprite(o, { topColor: buildingRepresentativeColor(o)!, label, glass, door }, entry,
    (context, width, height) => building(context, o, width, height, entry));
  if (sprite) objects.set(key, sprite);
  return sprite;
}

function drawCharacter(name: string, facing: Facing, frame: 0 | 1 | 2): Sprite {
  const [canvas, c] = makeCanvas(NPC_W, NPC_H);
  drawNpc(c, name, facing, frame);
  return { canvas, ox: -NPC_W / 2, oy: -NPC_H };
}

/** stage は人生の段階 id。段階ごとの背・頬の赤み・白髪としわ（player-sprite.ts の stageLook）を反映する。 */
export function playerSprite(a: PlayerAppearance, facing: Facing, frame: PlayerFrame, riding = false, stage?: string, seated = false): Sprite {
  const normalized = normalizeAppearance(a), look = stageLook(stage);
  const key = `${appearanceKey(normalized)}|${look.tall}:${look.face}:${look.blush}:${look.longPants}:${look.outfit ?? ''}:${look.aged}`;
  let frames = avatars.get(key);
  if (frames) avatars.delete(key);
  else frames = new Map<string, Sprite>();
  avatars.set(key, frames);
  if (avatars.size > 8) avatars.delete(avatars.keys().next().value!);
  const frameKey = `${facing}:${seated ? 0 : frame}:${riding ? 'bike' : seated ? 'seat' : 'walk'}`;
  let sprite = frames.get(frameKey);
  if (!sprite) {
    const [w, h] = riding ? [RIDER_W, RIDER_H] : [PLAYER_W, PLAYER_H + look.tall];
    const [canvas, c] = makeCanvas(w, h);
    if (riding) drawRider(c, normalized, facing, frame > 2 ? 0 : frame as 0 | 1 | 2, look);
    else if (seated) drawSeatedPlayer(c, normalized, facing, look);
    else drawPlayer(c, normalized, facing, frame, look);
    sprite = { canvas, ox: -w / 2, oy: -h };
    frames.set(frameKey, sprite);
  }
  return sprite;
}

export function characterSprite(npcName: string, facing: Facing, frame: 0 | 1 | 2, stage?: string): Sprite {
  if (npcName === 'player') return playerSprite(DEFAULT_APPEARANCE, facing, frame, false, stage);
  const name = agedNpcId(npcName, stage);
  const key = JSON.stringify([name, facing, frame]);
  let sprite = people.get(key);
  if (!sprite) { sprite = drawCharacter(name, facing, frame); people.set(key, sprite); }
  return sprite;
}
