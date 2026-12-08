import type { ObjectDef } from '../../core/types';
import { TILE } from '../../core/coords';
import { R, type C2D } from '../draw';
import { drawSignText } from '../sign-font';
import { drawBaguette, drawCabbage, drawCoffeeCup, drawCroissant, drawMikan, drawOnigiri, drawShortcake } from '../stores/goods-food';
import { drawCandyJar, drawCoverBook, drawCross, drawMedBox, drawRamuneBottle, drawSpineRow } from '../stores/goods-retail';
import { buildingDesign, isResidentialDesign, type BuildingDesign, type ResidentialDesign, type RoofForm, type WallMaterial } from './designs';
import { buildingPerspective, drawObliqueShell, raisedFacadeContext, type ObliqueShell } from './oblique';

const INK = '#39464a', CREAM = '#eee7d2', SHADOW = '#33434740';

export interface DesignedFacadeHelpers {
  readonly topColor: string;
  /** A 3D roof painter places equipment on its actual upper surfaces. */
  readonly projectedRoof?: boolean;
  door(c: C2D, center: number, bottom: number, width?: number): void;
  glass(c: C2D, x: number, y: number, w: number, h: number, warm?: boolean): void;
  label(c: C2D, text: string, center: number, y: number, color?: string): void;
}
interface Entrance { x: number; width: number }

function box(c: C2D, x: number, y: number, w: number, h: number, color: string, edge = INK): void {
  if (w < 2 || h < 2) return;
  R(c, edge, x, y, w, h); R(c, color, x + 1, y + 1, w - 2, h - 2);
}

function material(c: C2D, x: number, y: number, w: number, h: number, kind: WallMaterial): void {
  if (kind === 'plaster') return;
  const step = kind === 'timber' ? 5 : kind === 'tile' ? 9 : 6;
  for (let yy = y + step; yy < y + h - 1; yy += step) {
    R(c, kind === 'brick' ? '#f6d8ad50' : '#4f514026', x + 1, yy, w - 2, 1);
    if (kind === 'timber') continue;
    const gap = kind === 'stone' ? 15 : kind === 'tile' ? 9 : 12;
    for (let xx = x + 3 + (Math.floor((yy - y) / step) % 2) * Math.floor(gap / 2); xx < x + w - 2; xx += gap) {
      R(c, kind === 'brick' ? '#f6d8ad50' : '#4f514026', xx, yy - step + 1, 1, step - 1);
    }
  }
}

// Native-pixel top plane, parapet and eave. Keep every row inside the existing footprint.
function flatRoof(c: C2D, x: number, y: number, w: number, h: number, color: string): void {
  if (w < 8 || h < 6) return;
  const lip = Math.min(5, Math.max(2, Math.floor(h / 4)));
  const plane = h - lip;
  for (let row = 0; row < plane; row++) {
    const inset = Math.max(0, Math.round((1 - row / Math.max(1, plane - 1)) * Math.min(7, Math.floor(w / 12))));
    const ww = w - inset * 2;
    R(c, INK, x + inset, y + row, ww, 1);
    R(c, color, x + inset + 1, y + row, ww - 2, 1);
    if (row < 2) R(c, '#dce0d580', x + inset + 2, y + row, ww - 4, 1);
    if (row >= 3 && row < plane - 2) {
      R(c, '#d8e1d080', x + inset + 2, y + row, 1, 1);
      R(c, '#263b4655', x + w - inset - 3, y + row, 2, 1);
      for (let xx = x + inset + 7; xx < x + w - inset - 5; xx += 9) {
        R(c, '#23374035', xx, y + row, 1, 1);
      }
    }
  }
  R(c, '#d9e0d2', x + 1, y + plane - 2, w - 2, 2);
  R(c, INK, x, y + plane, w, lip);
  R(c, color, x + 1, y + plane, w - 2, Math.max(1, lip - 2));
  R(c, '#26383e55', x + 1, y + plane + 1, w - 2, lip - 1);
}

// Side return, corner light and foundation are rendered before windows and doors.
function wallDepth(c: C2D, x: number, y: number, w: number, h: number): void {
  if (w < 16 || h < 12) return;
  const side = Math.max(4, Math.min(9, Math.floor(w / 14)));
  R(c, '#f8efcf55', x + 1, y + 1, 2, h - 3);
  R(c, '#26394150', x + w - side - 1, y + 1, side, h - 2);
  R(c, '#26394170', x + w - 2, y + 1, 1, h - 2);
  R(c, '#fff0cf45', x + w - side - 2, y + 1, 1, h - 2);
  R(c, '#2a363c42', x + 1, y + h - 5, w - 2, 4);
}

/** Pixel rows keep the silhouettes crisp at the game's native tile scale. */
function roof(c: C2D, x: number, y: number, w: number, h: number, form: RoofForm, color: string): void {
  if (form === 'flat') {
    flatRoof(c, x, y, w, h, color);
  } else if (form === 'stepped') {
    const split = Math.floor(w * 0.58);
    flatRoof(c, x, y + 8, w, h - 8, color);
    flatRoof(c, x + 2, y, split, h, color);
    R(c, '#27383e65', x + split, y + 3, 3, h - 4);
  } else if (form === 'shed') {
    for (let xx = 0; xx < w; xx++) {
      const slope = Math.floor(xx * Math.min(12, h - 7) / w);
      R(c, INK, x + xx, y + slope, 1, h - slope);
      R(c, color, x + xx, y + slope + 2, 1, h - slope - 4);
      if (xx % 11 === 0) R(c, '#dce4dc60', x + xx, y + slope + 2, 1, h - slope - 4);
      if (xx > w * 0.78) R(c, '#26394145', x + xx, y + slope + 2, 1, h - slope - 4);
    }
    R(c, '#c7d1c7', x, y + h - 3, w, 1);
  } else {
    const hip = form === 'hip';
    for (let row = 0; row < h; row++) {
      const inset = hip ? Math.round((1 - row / h) * Math.min(15, w / 7)) : Math.round((1 - row / h) * (w / 2 - 3));
      R(c, INK, x + inset, y + row, w - inset * 2, 1);
      if (w - inset * 2 > 4) R(c, color, x + inset + 1, y + row, w - inset * 2 - 2, 1);
      // A darker roof return makes the ridge and front slope distinct without changing perspective.
      const planeW = Math.floor((w - inset * 2 - 2) * (hip ? 0.23 : 0.16));
      if (planeW > 0) R(c, '#29383f50', x + w - inset - 1 - planeW, y + row, planeW, 1);
      if (row % 6 === 4) R(c, '#ecdfc12b', x + inset + 2, y + row, Math.max(1, w - inset * 2 - 4), 1);
    }
    const ridgeInset = hip ? Math.min(15, Math.round(w / 7)) : Math.floor(w / 2) - 4;
    R(c, '#d1d4c6', x + ridgeInset, y, hip ? w - ridgeInset * 2 : 8, 2);
    if (form === 'cross-gable') {
      const wingW = Math.floor(w * 0.42), wingX = x + Math.floor(w * 0.1);
      roof(c, wingX, y + Math.floor(h / 3), wingW, Math.ceil(h * 0.7), 'gable', color);
    }
  }
  R(c, INK, x, y + h - 1, w, 3);
  R(c, '#d4dac260', x + 1, y + h - 1, w - 2, 1);
  R(c, '#27383b70', x + 2, y + h + 2, w - 4, 2);
}

function planter(c: C2D, x: number, y: number, w = 13): void {
  box(c, x + 1, y + 3, w - 2, 5, '#b6815c');
  R(c, '#477a58', x, y + 1, w, 3); R(c, '#7f9f5b', x + 2, y, w - 4, 2);
  for (let xx = x + 3; xx < x + w - 2; xx += 5) R(c, '#e2b186', xx, y, 2, 2);
}

function balcony(c: C2D, x: number, y: number, w: number, color: string, recessed = false): void {
  R(c, recessed ? '#344749' : SHADOW, x, y, w, 7);
  R(c, CREAM, x - 1, y + 7, w + 2, 2);
  R(c, '#26394160', x, y + 9, w, 2);
  R(c, color, x, y + 1, w, 2);
  for (let xx = x + 2; xx < x + w; xx += 5) R(c, color, xx, y + 2, 1, 5);
}

function window(c: C2D, x: number, y: number, w: number, h: number, design: ResidentialDesign, helpers: DesignedFacadeHelpers): void {
  if (design.windows === 'bay') {
    box(c, x - 2, y - 1, w + 4, h + 4, design.trim);
    helpers.glass(c, x, y, w, h);
    R(c, CREAM, x - 3, y + h + 3, w + 6, 2);
  } else {
    helpers.glass(c, x, y, w, h, design.material === 'timber');
    if (design.windows === 'shutters') {
      R(c, design.trim, x - 4, y, 3, h); R(c, design.trim, x + w + 1, y, 3, h);
      for (let yy = y + 2; yy < y + h; yy += 3) {
        R(c, '#e5dfbb60', x - 4, yy, 3, 1); R(c, '#e5dfbb60', x + w + 1, yy, 3, 1);
      }
    } else if (design.windows === 'tall') R(c, design.trim, x + 1, y + Math.floor(h / 2), w - 2, 1);
  }
}

function roofDetails(c: C2D, d: ResidentialDesign, x: number, y: number, w: number, h: number): void {
  if (d.detail === 'solar') {
    const width = Math.min(31, Math.floor(w * 0.37)), px = x + Math.floor(w * 0.4);
    box(c, px, y + Math.floor(h * 0.48), width, 10, '#466879');
    for (let xx = px + 6; xx < px + width; xx += 6) R(c, '#9dbec7', xx, y + Math.floor(h * 0.48) + 1, 1, 8);
    R(c, '#abc8cc', px + 1, y + Math.floor(h * 0.48) + 5, width - 2, 1);
  } else if (d.detail === 'chimney') {
    const px = x + Math.floor(w * 0.7);
    box(c, px, y + 3, 8, 15, d.material === 'brick' ? d.wall : '#b08c72');
    R(c, CREAM, px - 1, y + 3, 10, 3); R(c, INK, px + 1, y + 4, 6, 1);
  } else if (d.detail === 'attic') {
    const px = x + Math.floor(w / 2) - 9, py = y + Math.floor(h * 0.46);
    box(c, px, py, 18, 14, d.wall);
    roof(c, px - 2, py - 6, 22, 8, 'gable', d.roofColor);
    box(c, px + 5, py + 4, 8, 8, '#91b8bf'); R(c, CREAM, px + 9, py + 4, 1, 8);
  } else if (d.detail === 'pergola' && (d.roof === 'flat' || d.roof === 'stepped')) {
    const px = x + 10;
    R(c, d.trim, px, y + 6, Math.min(34, w - 20), 2);
    for (let xx = px; xx < px + Math.min(34, w - 20); xx += 6) R(c, d.trim, xx, y + 4, 2, 12);
  }
}

function residentialRoofHeight(d: ResidentialDesign, h: number): number {
  const flat = d.roof === 'flat' || d.roof === 'stepped';
  return flat
    ? Math.min(d.roof === 'stepped' ? 34 : 30, Math.max(d.roof === 'stepped' ? 23 : 19, Math.round(h * 0.25)))
    : Math.round(h * (d.floors === 1 ? 0.42 : d.kind === 'apartment' ? 0.23 : 0.32));
}

function residential(c: C2D, d: ResidentialDesign, w: number, h: number, center: number, doorWidth: number, helpers: DesignedFacadeHelpers): void {
  const roofH = residentialRoofHeight(d, h);
  const wingW = d.wing === 'none' ? 0 : Math.round(w * 0.24);
  const mainX = d.wing === 'left' ? wingW : 3;
  const mainW = w - mainX - (d.wing === 'right' ? wingW : 3);
  box(c, 5, roofH - 2, w - 10, h - roofH + 2, d.wall);
  material(c, 5, roofH, w - 10, h - roofH - 5, d.material);
  R(c, '#8b8d7f', 6, h - 5, w - 12, 4);
  wallDepth(c, 5, roofH - 2, w - 10, h - roofH + 2);
  roof(c, 1, 1, w - 2, roofH, d.roof, helpers.topColor);
  if (wingW) {
    const wingX = d.wing === 'left' ? 3 : w - wingW - 3;
    box(c, wingX, roofH + 11, wingW, h - roofH - 11, d.wall);
    material(c, wingX, roofH + 13, wingW, h - roofH - 18, d.material);
    wallDepth(c, wingX, roofH + 11, wingW, h - roofH - 11);
    roof(c, wingX - 1, roofH + 3, wingW + 2, 12, d.detail === 'sunroom' ? 'shed' : 'hip', d.roofColor);
    if (d.detail === 'sunroom') {
      helpers.glass(c, wingX + 3, roofH + 18, wingW - 6, Math.max(10, h - roofH - 28));
      for (let xx = wingX + 8; xx < wingX + wingW - 3; xx += 7) R(c, CREAM, xx, roofH + 19, 1, h - roofH - 28);
    }
  }
  if (!helpers.projectedRoof) roofDetails(c, d, mainX, 1, mainW, roofH);
  const stairsW = d.stairs === 'none' ? 0 : 15;
  const left = Math.max(12, mainX + 6) + (d.stairs === 'left' ? stairsW : 0);
  const right = Math.min(w - 12, mainX + mainW - 6) - (d.stairs === 'right' ? stairsW : 0);
  const upperRows = d.floors - 1, wallTop = roofH + 5;
  const floorHeight = (h - wallTop - 4) / d.floors;
  for (let row = 0; row < upperRows; row++) {
    const maxHeight = d.windows === 'tall' ? 26 : d.windows === 'ribbon' ? 18 : 22;
    const winH = Math.max(7, Math.min(maxHeight, Math.floor(floorHeight - 12)));
    const y = Math.round(wallTop + (row + 0.5) * floorHeight - winH / 2);
    const winW = d.windows === 'ribbon' ? 25 : d.windows === 'bay' ? 18 : 14;
    const count = Math.max(1, Math.floor((right - left + 7) / (winW + (d.windows === 'shutters' ? 13 : 10))));
    for (let i = 0; i < count; i++) {
      const x = count === 1 ? Math.round((left + right - winW) / 2) : Math.round(left + i * (right - left - winW) / (count - 1));
      window(c, x, y, winW, winH, d, helpers);
    }
    if (d.balcony !== 'none') {
      const width = d.balcony === 'full' || d.balcony === 'recessed' ? right - left + 4 : Math.max(22, Math.floor((right - left) * 0.53));
      const x = d.balcony === 'right' ? right - width + 2 : left - 2;
      balcony(c, x, y + winH - 1, width, d.trim, d.balcony === 'recessed');
      if (d.detail === 'planters') planter(c, x + 4, y + winH - 3, Math.min(13, width - 8));
    }
    const floorY = Math.round(wallTop + (row + 1) * floorHeight);
    R(c, d.trim, 7, floorY, w - 14, 2);
    R(c, '#ece6d380', 7, floorY, w - 14, 1);
  }
  if (d.stairs !== 'none') {
    const x = d.stairs === 'left' ? 7 : w - 25, y = roofH + 11, stepH = Math.max(2, Math.floor((h - y - 4) / 10));
    R(c, d.trim, x, y, 2, h - y - 3);
    for (let i = 0; i < 10; i++) {
      const yy = y + i * stepH, xx = x + Math.round(i * 1.1);
      R(c, d.trim, xx, yy, 12, 2); R(c, CREAM, xx, yy, 12, 1);
    }
    R(c, d.trim, x + 21, h - 18, 2, 14);
  }
  const gapLeft = center - doorWidth / 2 - 8, gapRight = center + doorWidth / 2 + 8;
  const groundWinH = Math.max(13, Math.min(24, Math.floor(floorHeight - 12))), groundWinY = h - 10 - groundWinH;
  if (gapLeft > 27) window(c, 12 + (d.stairs === 'left' ? 16 : 0), groundWinY, Math.min(20, gapLeft - 14 - (d.stairs === 'left' ? 16 : 0)), groundWinH, d, helpers);
  if (w - gapRight > 26) window(c, Math.max(gapRight, w - 33 - (d.stairs === 'right' ? 16 : 0)), groundWinY, 19, groundWinH, d, helpers);
  const porchW = Math.max(doorWidth + 12, d.porch === 'timber' ? 36 : 28);
  if (d.porch === 'gable') roof(c, center - porchW / 2, h - 34, porchW, 10, 'gable', d.roofColor);
  else {
    R(c, d.trim, center - porchW / 2, h - 28, porchW, 4);
    R(c, CREAM, center - porchW / 2 + 1, h - 28, porchW - 2, 1);
    if (d.porch === 'timber') for (const x of [center - porchW / 2 + 2, center + porchW / 2 - 4]) R(c, d.trim, x, h - 25, 2, 22);
  }
  helpers.door(c, center, h, doorWidth);
  if (d.detail === 'planters' || d.detail === 'pergola') {
    planter(c, 8, h - 9); if (w > 95) planter(c, w - 23, h - 9);
  }
  box(c, Math.min(w - 13, center + doorWidth / 2 + 3), h - 17, 5, 6, d.trim);
  R(c, '#d5dcd3', w - 19, h - 11, 9, 6); R(c, '#85918a', w - 18, h - 9, 7, 1);
}

function awning(c: C2D, x: number, y: number, w: number, color: string, stripe = true): void {
  R(c, INK, x - 1, y, w + 2, 12);
  for (let xx = 0; xx < w; xx += 7) {
    R(c, stripe && Math.floor(xx / 7) % 2 ? CREAM : color, x + xx, y + 1, Math.min(7, w - xx), 9);
    R(c, '#ffffff38', x + xx, y + 2, Math.min(7, w - xx), 2);
  }
  R(c, color, x + 1, y + 11, w - 2, 2);
}

function shop(c: C2D, o: ObjectDef, id: string, w: number, h: number, center: number, doorWidth: number, helpers: DesignedFacadeHelpers): void {
  const style = o.style ?? '', urban = id.startsWith('neighbor-');
  const wall = style === 'bookstore' ? '#b78269' : style === 'candy' ? '#d7be99' : style === 'cafe' ? '#c6b498' : style === 'greengrocer' ? '#d7dcb7' : style === 'bakery' ? '#ecd2aa' : '#e5ebe0';
  const signY = h - 53, shopTop = h - 33;
  const wallTop = id === 'main-bakery' ? Math.min(35, signY - 10)
    : id === 'main-candy' ? Math.min(31, signY - 9) - 1
    : id === 'main-cafe' ? 28 : id === 'main-greengrocer' ? 25 : 15;
  box(c, 4, wallTop, w - 8, h - wallTop, wall);
  material(c, 5, wallTop + 2, w - 10, h - wallTop - 5, style === 'bookstore' ? 'brick' : style === 'candy' || style === 'cafe' ? 'timber' : 'tile');
  wallDepth(c, 4, wallTop, w - 8, h - wallTop);
  if (id === 'main-bakery') {
    roof(c, 1, 2, w - 2, Math.min(35, signY - 10), 'gable', helpers.topColor);
    box(c, w - 26, 4, 10, 22, '#b7896b'); R(c, CREAM, w - 28, 4, 14, 3);
    helpers.glass(c, 18, 39, 20, Math.max(8, signY - 45), true); helpers.glass(c, w - 38, 39, 20, Math.max(8, signY - 45), true);
  } else if (id === 'main-candy') {
    roof(c, 1, 1, w - 2, Math.min(31, signY - 9), 'hip', helpers.topColor);
    for (let x = 10; x < w - 8; x += 18) R(c, '#82694c', x, 29, 3, h - 30);
    helpers.glass(c, 15, 33, 18, Math.max(7, signY - 37), true);
    helpers.glass(c, w - 33, 33, 18, Math.max(7, signY - 37), true);
  } else if (id === 'main-greengrocer') {
    roof(c, 2, 3, w - 4, 26, 'shed', helpers.topColor);
    helpers.glass(c, 13, 33, Math.floor(w * 0.28), Math.max(7, signY - 37));
    box(c, w - 39, 31, 27, Math.max(8, signY - 34), '#b5b894');
    R(c, '#727b58', w - 36, 35, 21, 2);
  } else if (id === 'main-cafe') {
    roof(c, 2, 1, w - 4, 30, 'cross-gable', helpers.topColor);
    for (const x of [17, w - 42]) {
      helpers.glass(c, x, 38, 24, Math.max(10, signY - 43), true);
      R(c, '#6d765b', x - 4, 38, 3, Math.max(10, signY - 43)); R(c, '#6d765b', x + 25, 38, 3, Math.max(10, signY - 43));
    }
    balcony(c, 13, signY - 4, w - 26, '#7b6548');
  } else if (id === 'neighbor-cafe') {
    roof(c, 1, 7, w - 2, 17, 'flat', helpers.topColor);
    R(c, '#667b71', 8, 25, w - 16, Math.max(8, signY - 27));
    for (let x = 16; x < w - 20; x += 28) {
      helpers.glass(c, x, 29, 22, Math.max(8, signY - 35), true); R(c, '#b7ad8b', x - 3, 26, 2, Math.max(11, signY - 27));
    }
    for (let x = 15; x < w - 8; x += 17) R(c, '#8d7960', x, 3, 3, 19);
    R(c, '#8d7960', 10, 5, w - 20, 3); planter(c, w - 31, 12, 20);
  } else if (id === 'neighbor-bookstore') {
    roof(c, 2, 1, w - 4, 22, 'stepped', helpers.topColor);
    helpers.glass(c, 12, 30, Math.floor(w * 0.35), Math.max(9, signY - 36), true);
    for (let x = Math.floor(w * 0.57); x < w - 23; x += 22) helpers.glass(c, x, 31, 15, Math.max(9, signY - 37), true);
    R(c, CREAM, 7, signY - 3, w - 14, 3);
    box(c, 8, signY - 24, 9, 21, '#4b6268');
    R(c, CREAM, 10, signY - 20, 5, 2); R(c, CREAM, 10, signY - 14, 5, 2);
  } else if (id === 'main-bookstore') {
    roof(c, 2, 0, w - 4, 18, 'flat', helpers.topColor);
    for (let y = 26; y < signY - 13; y += 26) for (let x = 16; x < w - 20; x += 29) helpers.glass(c, x, y, 16, 18, true);
    R(c, CREAM, 8, signY - 3, w - 16, 3); box(c, w - 17, 26, 10, Math.max(20, signY - 30), '#466777');
    for (let y = 32; y < signY - 9; y += 9) R(c, '#eedcb3', w - 15, y, 6, 3);
  } else if (id === 'main-pharmacy') {
    roof(c, 2, 3, w - 4, 16, 'flat', helpers.topColor);
    for (let y = 27; y < signY - 14; y += 25) helpers.glass(c, 12, y, w - 46, 16);
    box(c, w - 29, 12, 23, signY - 9, '#d7e3dd'); drawCross(c, w - 23, 25, '#5a937c');
    R(c, '#77a98f', 5, signY - 7, w - 10, 5);
  } else if (id === 'neighbor-konbini') {
    roof(c, 2, 0, w - 4, 18, 'stepped', helpers.topColor);
    for (let x = 12; x < w - 22; x += 25) helpers.glass(c, x, 25, 17, Math.max(10, signY - 34));
    balcony(c, 9, signY - 8, w - 18, '#788f91');
  } else {
    // The main convenience store is a broad, single-storey roadside shop.
    // The former transparent band showed the dirt foundation instead of the roof.
    roof(c, 1, 2, w - 2, Math.max(14, signY - 8), 'flat', helpers.topColor);
    if (!helpers.projectedRoof) {
      const unitY = Math.max(5, Math.floor((signY - 8) / 3));
      box(c, w - 35, unitY, 22, 11, '#b1bfbb');
      R(c, '#e2e3d5', w - 33, unitY + 1, 18, 2);
      R(c, '#71877f', w - 32, unitY + 4, 16, 4);
      for (let x = w - 31; x < w - 16; x += 3) R(c, '#b9c6bc', x, unitY + 4, 1, 4);
    }
  }
  const signColors: Record<string, string> = { greengrocer: '#527b4b', bookstore: '#3f647c', candy: '#a45e4b', konbini: '#4e9988', bakery: '#a57543', cafe: '#557e68', pharmacy: '#559b7e' };
  const signs: Record<string, string> = { greengrocer: 'やおや', bookstore: 'ほん', candy: 'だがし', konbini: 'コンビニ', bakery: 'パン', cafe: 'カフェ', pharmacy: 'くすり' };
  const accent = signColors[style] ?? '#6b8179';
  if (style === 'candy') {
    box(c, Math.round(w / 2) - 25, signY - 8, 50, 21, '#f1ddb2'); helpers.label(c, signs[style], w / 2, signY - 6, '#704033');
  } else if (style === 'bakery' || style === 'cafe') {
    box(c, Math.round(w / 2) - 27, signY - 8, 54, 21, '#eee0bb'); helpers.label(c, signs[style], w / 2, signY - 6, accent);
  } else {
    box(c, 6, signY - 8, w - 12, 21, '#f5ecd6', accent);
    R(c, accent, 7, signY - 7, 4, 19); R(c, accent, w - 11, signY - 7, 4, 19);
    helpers.label(c, signs[style] ?? '', w / 2, signY - 6, '#355a50');
    if (style === 'konbini') R(c, '#cfb86e', 7, signY + 12, w - 14, 1);
  }
  if (style !== 'konbini' && style !== 'pharmacy') awning(c, 6, signY + 13, w - 12, accent, !urban);
  else {
    R(c, '#c5d7d0', 5, signY + 15, w - 10, 4);
    R(c, '#26394160', 5, signY + 19, w - 10, 2);
    if (style === 'konbini') {
      const canopyW = doorWidth + 12, canopyX = Math.round(center - canopyW / 2);
      R(c, INK, canopyX, signY + 17, canopyW, 8);
      R(c, accent, canopyX + 1, signY + 18, canopyW - 2, 4);
      R(c, '#e4e5cf70', canopyX + 2, signY + 18, canopyW - 4, 1);
      R(c, '#26394165', canopyX + 1, signY + 25, canopyW - 2, 2);
    }
  }
  const panels = [{ x: 10, w: Math.floor(center - doorWidth / 2 - 17) }, { x: Math.ceil(center + doorWidth / 2 + 7), w: Math.floor(w - center - doorWidth / 2 - 17) }];
  panels.forEach((panel, side) => {
    if (panel.w < 12) return;
    helpers.glass(c, panel.x, shopTop + 4, panel.w, 20, style === 'cafe' || style === 'bakery');
    const x = panel.x + 4, y = shopTop + 7;
    if (style === 'bookstore') { drawSpineRow(c, x, y + 13, Math.floor((panel.w - 7) / 4), side); drawCoverBook(c, x + 3, y + 2, '#b75243', '#f0d799'); }
    else if (style === 'cafe') { if (side) drawShortcake(c, x + 3, y + 5); else drawCoffeeCup(c, x + 3, y + 3, true); }
    else if (style === 'bakery') { drawCroissant(c, x, y + 5); if (panel.w > 28) drawBaguette(c, x + 15, y + 2); }
    else if (style === 'greengrocer') { drawCabbage(c, x, y + 4); if (panel.w > 25) drawMikan(c, x + 15, y + 6); }
    else if (style === 'candy') { drawCandyJar(c, x, y + 3, '#d87965', '#ebce72', '#87b49b'); if (panel.w > 25) drawRamuneBottle(c, x + 15, y + 14, '#87c8cc'); }
    else if (style === 'pharmacy') { drawMedBox(c, x, y + 7, '#87b1a4'); if (panel.w > 25) drawMedBox(c, x + 12, y + 7, '#cc8976'); }
    else if (style === 'konbini') { drawOnigiri(c, x + 2, y + 6); if (panel.w > 25) drawCoverBook(c, x + 15, y + 3, '#a27eac', '#f0e5b6'); }
    R(c, '#a28d6b', panel.x, shopTop + 25, panel.w, 3);
  });
  helpers.door(c, center, h, doorWidth);
  R(c, '#b0bda6', center - doorWidth / 2, h - 2, doorWidth, 2);
  if (style === 'greengrocer') {
    box(c, 11, h - 9, 25, 8, '#b09364'); drawCabbage(c, 13, h - 13); drawMikan(c, 26, h - 10);
    box(c, w - 31, h - 9, 20, 8, '#b09364'); drawMikan(c, w - 27, h - 11);
  } else if (style === 'bookstore') {
    box(c, 10, h - 9, 22, 8, '#9d7a55'); drawSpineRow(c, 12, h - 2, 4, 1);
  } else if (style === 'cafe' || style === 'bakery') {
    box(c, 11, h - 13, 13, 12, '#a28057'); R(c, '#3d5248', 13, h - 11, 9, 8);
    R(c, '#e8dcb9', 15, h - 9, 5, 1); R(c, '#b5c799', 14, h - 6, 7, 1); planter(c, w - 25, h - 9, 16);
  } else if (style === 'pharmacy') planter(c, w - 25, h - 9, 16);
  else if (style === 'konbini') { box(c, w - 23, h - 12, 13, 11, '#cbd6d2'); R(c, accent, w - 21, h - 10, 9, 2); }
}

function clock(c: C2D, cx: number, cy: number, radius: number): void {
  for (let y = -radius; y <= radius; y++) for (let x = -radius; x <= radius; x++) {
    const square = x * x + y * y;
    if (square <= radius * radius) R(c, square > (radius - 2) ** 2 ? INK : '#f5ecd1', cx + x, cy + y, 1, 1);
  }
  R(c, INK, cx, cy - Math.max(3, radius - 4), 1, Math.max(4, radius - 3)); R(c, INK, cx, cy, Math.max(3, radius - 4), 1);
}

function lantern(c: C2D, center: number, top: number): void {
  R(c, '#514237', center, top - 6, 1, 6);
  for (let row = 0; row < 16; row++) {
    const inset = row < 2 || row > 13 ? 2 : row < 4 || row > 11 ? 1 : 0;
    R(c, '#684337', center - 5 + inset, top + row, 10 - inset * 2, 1);
    R(c, row % 4 === 0 ? '#a44738' : '#bd5b45', center - 4 + inset, top + row, 8 - inset * 2, 1);
    if (row > 2 && row < 13) R(c, '#e79d72', center - 3, top + row, 1, 1);
  }
  R(c, '#473e34', center - 3, top, 6, 2); R(c, '#473e34', center - 3, top + 15, 6, 2);
  R(c, '#f0d5aa', center - 1, top + 5, 2, 7); R(c, '#f0d5aa', center - 2, top + 8, 4, 1);
}

/** A timber-fronted evening venue, with its own sign, lattice, noren and paper lanterns. */
function izakaya(c: C2D, w: number, h: number, center: number, doorWidth: number, helpers: DesignedFacadeHelpers): void {
  const roofH = Math.min(34, Math.round(h * 0.31)), roofBottom = roofH + 1;
  box(c, 4, roofBottom - 2, w - 8, h - roofBottom + 2, '#ceb993');
  R(c, '#e7d8b8', 6, roofBottom, w - 12, 17);
  R(c, '#795740', 5, roofBottom + 17, w - 10, h - roofBottom - 17);
  material(c, 6, roofBottom + 18, w - 12, h - roofBottom - 22, 'timber');
  wallDepth(c, 4, roofBottom - 2, w - 8, h - roofBottom + 2);
  roof(c, 1, 1, w - 2, roofH, 'hip', helpers.topColor);
  R(c, '#70563c', 6, roofBottom + 15, w - 12, 3);
  for (const x of [8, Math.floor(w * 0.28), Math.floor(w * 0.73), w - 11]) {
    R(c, '#886445', x, roofBottom + 1, 3, h - roofBottom - 3);
    R(c, '#c0a277', x, roofBottom + 1, 1, h - roofBottom - 3);
  }
  const signW = Math.min(64, w - 24), signY = Math.max(roofBottom + 4, h - 70);
  box(c, Math.round(w / 2 - signW / 2), signY, signW, 22, '#d5af79', '#5b4330');
  R(c, '#ebc992', Math.round(w / 2 - signW / 2) + 2, signY + 2, signW - 4, 1);
  drawSignText(c, '居酒屋', Math.round(w / 2), signY + 4, '#67442d', { ink: '#493327', bold: false });

  const windowY = Math.max(h - 42, signY + 24), windowH = Math.min(29, h - windowY - 13);
  for (const panel of [{ x: 12, end: center - doorWidth / 2 - 23 }, { x: center + doorWidth / 2 + 22, end: w - 12 }]) {
    const width = Math.floor(panel.end - panel.x);
    if (width < 12) continue;
    helpers.glass(c, panel.x, windowY, width, windowH, true);
    for (let x = panel.x + 5; x < panel.end - 2; x += 7) R(c, '#684a34', x, windowY + 1, 2, windowH - 1);
    R(c, '#684a34', panel.x, windowY + 12, width, 2);
    R(c, '#b89564', panel.x - 1, windowY + windowH + 2, width + 2, 3);
    for (let x = panel.x + 5; x < panel.end - 4; x += 11) {
      R(c, '#687952', x, windowY + windowH - 8, 4, 7); R(c, '#91a070', x + 1, windowY + windowH - 11, 2, 3);
      R(c, '#e7d9ae', x, windowY + windowH - 5, 4, 3);
    }
  }
  helpers.door(c, center, h, doorWidth);
  const norenW = doorWidth + 14, norenX = Math.round(center - norenW / 2), norenY = h - 37;
  R(c, '#4c4234', norenX - 2, norenY, norenW + 4, 3);
  for (let i = 0; i < 3; i++) {
    const x = norenX + Math.floor(i * norenW / 3), next = norenX + Math.floor((i + 1) * norenW / 3);
    R(c, i === 1 ? '#ece1c5' : '#ded1b0', x, norenY + 3, next - x - 1, 11);
    R(c, '#baac8e', x, norenY + 12, next - x - 1, 2);
  }
  R(c, '#715c47', center - 2, norenY + 6, 4, 4);
  const lanternY = Math.max(h - 48, signY + 21);
  lantern(c, Math.round(center - doorWidth / 2 - 13), lanternY);
  if (center + doorWidth / 2 + 19 < w) lantern(c, Math.round(center + doorWidth / 2 + 13), lanternY);

  box(c, 11, h - 17, 13, 15, '#ab8556'); R(c, '#344a40', 13, h - 15, 9, 11);
  for (const y of [h - 13, h - 10, h - 7]) R(c, '#e4d7af', 15, y, y === h - 10 ? 4 : 6, 1);
  const barrelX = w - 24;
  box(c, barrelX, h - 15, 16, 14, '#b18b59', '#775b3f');
  for (let x = barrelX + 3; x < barrelX + 14; x += 4) R(c, '#d8b47d', x, h - 14, 1, 12);
  R(c, '#645b44', barrelX + 1, h - 12, 14, 2); R(c, '#645b44', barrelX + 1, h - 5, 14, 2);
  R(c, '#eadab7', barrelX + 5, h - 11, 6, 8); R(c, '#746347', barrelX + 7, h - 9, 2, 4);
}

function campus(c: C2D, id: string, w: number, h: number, center: number, doorWidth: number, helpers: DesignedFacadeHelpers): void {
  if (id === 'neighbor-vocational-school') {
    box(c, 4, 18, w - 8, h - 18, '#e1ddca');
    material(c, 5, 20, w - 10, h - 22, 'tile');
    roof(c, 2, 5, w - 4, 15, 'flat', helpers.topColor);
    for (const x of [14, w - 42]) {
      helpers.glass(c, x, 27, 28, 16);
      if (h > 67) helpers.glass(c, x, h - 31, 28, 16);
    }
    box(c, center - 37, 26, 74, 18, '#294c4d', '#223e3f');
    helpers.label(c, '専門学校', center, 27, '#fff3d6');
    helpers.door(c, center, h, doorWidth);
    return;
  }
  const university = id === 'neighbor-university', high = id === 'neighbor-school';
  const wall = university ? '#b77960' : high ? '#d9ddd0' : '#e6dbc0';
  const towerW = university ? 64 : high ? 42 : 38;
  box(c, 4, 20, w - 8, h - 20, wall); material(c, 5, 22, w - 10, h - 24, university ? 'brick' : 'tile');
  wallDepth(c, 4, 20, w - 8, h - 20);
  roof(c, 1, high ? 6 : 4, w - 2, university ? 25 : 24, university ? 'hip' : 'flat', helpers.topColor);
  for (let y = 39; y < h - 25; y += university ? 29 : 24) {
    R(c, university ? '#e6d6b6' : '#b4b7a4', 7, y - 5, w - 14, 3);
    for (let x = 13; x < w - 21; x += university ? 24 : 23) {
      if (x + 16 > center - towerW / 2 - 6 && x < center + towerW / 2 + 6) continue;
      helpers.glass(c, x, y, university ? 15 : 17, university ? 18 : 14);
    }
  }
  box(c, center - towerW / 2, university ? 18 : 5, towerW, h - (university ? 18 : 5), university ? '#e9e1ca' : '#ece3cd');
  wallDepth(c, center - towerW / 2, university ? 18 : 5, towerW, h - (university ? 18 : 5));
  if (university) {
    roof(c, center - towerW / 2 - 5, 2, towerW + 10, 24, 'gable', '#d8ceb5');
    R(c, CREAM, center - towerW / 2 - 3, 29, towerW + 6, 5);
    for (const x of [center - 27, center - 18, center + 14, center + 23]) {
      R(c, '#b6ac91', x, 34, 6, h - 38); R(c, '#f4eedb', x + 1, 34, 3, h - 38);
      R(c, '#f7f0db', x - 1, 34, 8, 3);
    }
    helpers.label(c, '大学', center, 36, '#8d6747');
  } else {
    roof(c, center - towerW / 2 - 3, 0, towerW + 6, high ? 14 : 10, high ? 'hip' : 'flat', helpers.topColor);
    clock(c, center, high ? 31 : 24, high ? 10 : 8);
    for (let y = high ? 49 : 43; y < h - 30; y += 22) helpers.glass(c, center - 10, y, 20, 13);
    R(c, high ? '#7f9297' : '#8c9a86', center - 27, h - 30, 54, 6);
    // 学校名は校舎に書かず、門の表札に書く（2026-12-08 のテストプレイの指摘）。
  }
  helpers.door(c, center, h, doorWidth);
  if (!university) {
    const stairX = high ? w - 23 : 7;
    box(c, stairX, 31, 16, h - 33, '#acb5aa');
    for (let y = 37; y < h - 8; y += 9) { R(c, '#f1ead3', stairX + 2, y, 12, 2); R(c, '#75867c', stairX + 2, y + 3, 1, 4); }
  }
}

function station(c: C2D, urban: boolean, w: number, h: number, center: number, doorWidth: number, helpers: DesignedFacadeHelpers): void {
  box(c, 6, urban ? 20 : 26, w - 12, h - (urban ? 20 : 26), urban ? '#dce6df' : '#e4dac1');
  wallDepth(c, 6, urban ? 20 : 26, w - 12, h - (urban ? 20 : 26));
  if (urban) {
    roof(c, 2, 2, w - 4, 24, 'stepped', helpers.topColor);
    for (let x = 13; x < w - 18; x += 24) helpers.glass(c, x, 27, 18, Math.max(12, h - 64));
    R(c, '#718c91', 7, h - 35, w - 14, 5);
    R(c, '#abc9cd', 1, h - 29, w - 2, 5); R(c, INK, 1, h - 24, w - 2, 2);
    for (let x = 8; x < w - 3; x += 32) { if (Math.abs(x - center) > doorWidth / 2 + 3) R(c, '#698389', x, h - 22, 3, 21); }
    clock(c, w - 29, 14, 8);
    box(c, center - 31, h - 54, 62, 22, '#edf0da', '#496f7a'); helpers.label(c, 'えき', center, h - 53, '#24424b');
  } else {
    roof(c, 1, 1, w - 2, 33, 'hip', helpers.topColor);
    material(c, 7, 37, w - 14, h - 39, 'timber');
    for (let x = 15; x < w - 23; x += 27) helpers.glass(c, x, 39, 19, Math.max(10, h - 72), true);
    roof(c, 2, h - 31, w - 4, 10, 'shed', '#687f70');
    for (let x = 12; x < w - 8; x += 36) { if (Math.abs(x - center) > doorWidth / 2 + 3) R(c, '#a08d69', x, h - 19, 4, 18); }
    box(c, center - 24, 24, 48, 23, '#eee3c5'); helpers.label(c, 'えき', center, 27, '#2f4038');
    box(c, w - 29, h - 20, 16, 18, '#8b9d8a'); R(c, '#475f59', w - 26, h - 17, 10, 7);
  }
  helpers.door(c, center, h, doorWidth);
  R(c, '#c6bb89', center - doorWidth / 2 - 3, h - 2, doorWidth + 6, 2);
}

function office(c: C2D, w: number, h: number, center: number, doorWidth: number, helpers: DesignedFacadeHelpers): void {
  const top = 24, storey = (h - top) / 12;
  box(c, 3, top, w - 6, h - top, '#c3d0cc'); wallDepth(c, 3, top, w - 6, h - top);
  roof(c, 2, 1, w - 4, top, 'flat', helpers.topColor);
  // Eleven upper levels plus the glazed ground-floor lobby match the lift directory.
  for (let level = 11; level >= 1; level--) {
    const y = Math.round(h - (level + 1) * storey), bottom = Math.round(h - level * storey);
    R(c, '#667f84', 5, y, w - 10, 2);
    for (let x = 10; x < w - 20; x += 24) {
      helpers.glass(c, x, y + 5, 17, Math.max(8, bottom - y - 9));
      R(c, '#d5e5dd', x + 3, y + 7, 2, Math.max(4, bottom - y - 14));
    }
    R(c, '#e0e5d8', 5, bottom - 2, w - 10, 2);
  }
  const lobbyTop = Math.round(h - storey);
  for (let x = 10; x < w - 22; x += 28) if (Math.abs(x + 10 - center) > doorWidth / 2 + 10) {
    helpers.glass(c, x, lobbyTop + 3, 21, h - lobbyTop - 5);
  }
  box(c, center - 24, lobbyTop - 20, 48, 21, '#edf0da'); helpers.label(c, '会社', center, lobbyTop - 19, '#345867');
  helpers.door(c, center, h, doorWidth); planter(c, 10, h - 8, 18); planter(c, w - 27, h - 8, 18);
}

function gym(c: C2D, high: boolean, w: number, h: number, center: number, doorWidth: number, helpers: DesignedFacadeHelpers): void {
  const roofH = Math.round(h * 0.35);
  box(c, 5, roofH - 2, w - 10, h - roofH + 2, high ? '#d2d9d2' : '#dcd1b7');
  wallDepth(c, 5, roofH - 2, w - 10, h - roofH + 2);
  if (high) roof(c, 1, 3, w - 2, roofH, 'hip', helpers.topColor);
  else for (let x = 0; x < w - 2; x++) {
    const curve = Math.round((roofH - 3) * Math.sqrt(Math.max(0, 1 - ((x - w / 2) / (w / 2)) ** 2)));
    R(c, INK, x + 1, roofH - curve, 1, curve + 1);
    R(c, x % 12 === 0 ? '#b2c7b6' : helpers.topColor, x + 1, roofH - curve + 2, 1, Math.max(1, curve - 2));
  }
  for (let x = 12; x < w - 18; x += 23) helpers.glass(c, x, roofH + 7, 16, 11);
  R(c, '#9eaa96', 5, h - 29, w - 10, 3); helpers.door(c, center, h, doorWidth);
}

export function buildingElevationProfile(design: BuildingDesign, o: ObjectDef, w: number, h: number, roofColor: string): ObliqueShell {
  let form: RoofForm | 'barrel' = 'flat', top = 1, roofH = 24;
  let wall = '#dedbd0', material: WallMaterial = 'tile', floors = 2;
  if (isResidentialDesign(design)) {
    form = design.roof; roofH = residentialRoofHeight(design, h);
    wall = design.wall; material = design.material; floors = design.floors;
  } else if (design.id === 'neighbor-izakaya') {
    form = 'hip'; roofH = Math.min(34, Math.round(h * 0.31));
    wall = '#ceb993'; material = 'timber'; floors = 1;
  } else if (design.kind === 'shop') {
    const signY = h - 53, id = design.id, style = o.style;
    wall = style === 'bookstore' ? '#b78269' : style === 'candy' ? '#d7be99' : style === 'cafe' ? '#c6b498' : style === 'greengrocer' ? '#d7dcb7' : style === 'bakery' ? '#ecd2aa' : '#e5ebe0';
    material = style === 'bookstore' ? 'brick' : style === 'candy' || style === 'cafe' ? 'timber' : 'tile';
    if (id === 'main-bakery') { form = 'gable'; top = 2; roofH = Math.min(35, signY - 10); }
    else if (id === 'main-candy') { form = 'hip'; roofH = Math.min(31, signY - 9); }
    else if (id === 'main-greengrocer') { form = 'shed'; top = 3; roofH = 26; }
    else if (id === 'main-cafe') { form = 'cross-gable'; roofH = 30; }
    else if (id === 'neighbor-cafe') { top = 7; roofH = 17; }
    else if (id === 'neighbor-bookstore') { form = 'stepped'; roofH = 22; }
    else if (id === 'main-bookstore') { top = 0; roofH = 18; floors = 3; }
    else if (id === 'main-pharmacy') { top = 3; roofH = 16; floors = 3; }
    else if (id === 'neighbor-konbini') { form = 'stepped'; top = 0; roofH = 18; }
    else { top = 2; roofH = Math.max(14, signY - 8); floors = 1; }
  } else if (design.kind === 'school' || design.kind === 'university') {
    const high = design.id === 'neighbor-school', university = design.kind === 'university';
    form = university ? 'hip' : 'flat'; top = high ? 6 : 4; roofH = university ? 25 : 24;
    wall = university ? '#b77960' : high ? '#d9ddd0' : '#e6dbc0'; material = university ? 'brick' : 'tile';
    floors = design.id === 'neighbor-vocational-school' ? 1 : 3;
  } else if (design.kind === 'station') {
    const urban = design.id === 'neighbor-station';
    form = urban ? 'stepped' : 'hip'; top = urban ? 2 : 1; roofH = urban ? 24 : 33;
    wall = urban ? '#dce6df' : '#e4dac1'; material = urban ? 'tile' : 'timber'; floors = 1;
  } else if (design.kind === 'office') {
    wall = '#c3d0cc'; top = 1; roofH = 23; floors = 12;
  } else if (design.kind === 'gym') {
    const high = design.id === 'neighbor-gym';
    form = high ? 'hip' : 'barrel'; top = high ? 3 : 0; roofH = Math.round(h * 0.35);
    wall = high ? '#d2d9d2' : '#dcd1b7'; floors = 1;
  }
  const left = 2, right = w - 3, eave = top + roofH;
  let roofline: readonly (readonly [number, number])[];
  if (form === 'gable' || form === 'cross-gable') roofline = [[left, eave], [Math.round(w / 2), top], [right, eave]];
  else if (form === 'hip') {
    const inset = Math.min(15, Math.round(w / 7));
    roofline = [[left, eave], [left + inset, top], [right - inset, top], [right, eave]];
  } else if (form === 'shed') roofline = [[left, top], [right, top + Math.min(12, roofH - 7)]];
  else if (form === 'stepped') {
    const split = Math.floor(w * 0.58);
    roofline = [[left, top], [split, top], [split, top + 8], [right, top + 8]];
  } else if (form === 'barrel') {
    roofline = Array.from({ length: 13 }, (_, i) => {
      const x = Math.round(left + (right - left) * i / 12);
      return [x, roofH - Math.round((roofH - 3) * Math.sqrt(Math.max(0, 1 - ((x - w / 2) / (w / 2)) ** 2)))] as const;
    });
  } else roofline = [[left, top], [right, top]];
  if (design.kind === 'office') {
    const tower = Math.floor(w * 0.7);
    roofline = [[left, 1], [tower + 4, 1], [tower + 4, 19], [right, 19]];
  }
  return { roofline, eave, wall, roof: roofColor, material, floors };
}

/** Paint the authored facade in elevation coordinates, before any world projection. */
export function drawBuildingElevation(c: C2D, o: ObjectDef, w: number, h: number, helpers: DesignedFacadeHelpers, entry?: Entrance): boolean {
  const design = buildingDesign(o);
  if (!design) return false;
  const center = entry ? entry.x + entry.width / 2 : (Math.floor(o.w / 2) + 0.5) * TILE;
  const width = entry?.width ?? (o.kind === 'school' || o.kind === 'station' || o.kind === 'university' || o.kind === 'gym' ? TILE * 2 : TILE);
  const plain = helpers;
  helpers = {
    ...plain,
    glass(ctx, x, y, ww, hh, warm) {
      plain.glass(ctx, x, y, ww, hh, warm);
      if (ww < 6 || hh < 6) return;
      R(ctx, '#253b4860', x + 1, y + 1, ww - 2, 2);
      R(ctx, '#253b483c', x + 1, y + 3, 1, hh - 4);
      R(ctx, '#e7e4d2', x + 1, y + hh - 1, ww - 2, 1);
    },
    door(ctx, doorCenter, bottom, doorWidth = TILE) {
      const left = Math.round(doorCenter - doorWidth / 2);
      // Shadowed jambs and lintel frame the real entrance rather than shifting it.
      if (left >= 3 && left + doorWidth + 3 <= w) {
        R(ctx, '#293b4055', left - 3, bottom - 26, doorWidth + 6, 26);
        R(ctx, '#eee5ce80', left - 2, bottom - 25, 1, 24);
        R(ctx, '#26394170', left - 2, bottom - 25, doorWidth + 4, 2);
      }
      plain.door(ctx, doorCenter, bottom, doorWidth);
    },
  };
  if (isResidentialDesign(design)) residential(c, design, w, h, center, width, helpers);
  else if (design.id === 'neighbor-izakaya') izakaya(c, w, h, center, width, helpers);
  else if (design.kind === 'shop') shop(c, o, design.id, w, h, center, width, helpers);
  else if (design.kind === 'school' || design.kind === 'university') campus(c, design.id, w, h, center, width, helpers);
  else if (design.kind === 'station') station(c, design.id === 'neighbor-station', w, h, center, width, helpers);
  else if (design.kind === 'office') office(c, w, h, center, width, helpers);
  else if (design.kind === 'gym') gym(c, design.id === 'neighbor-gym', w, h, center, width, helpers);
  return true;
}

/** Orthographic editor previews retain the earlier compact, oblique facade. */
export function drawDesignedBuilding(c: C2D, o: ObjectDef, w: number, h: number, helpers: DesignedFacadeHelpers, entry?: Entrance): boolean {
  const design = buildingDesign(o);
  if (!design) return false;
  const center = entry ? entry.x + entry.width / 2 : (Math.floor(o.w / 2) + 0.5) * TILE;
  const width = entry?.width ?? (['school', 'station', 'university', 'gym'].includes(o.kind) ? TILE * 2 : TILE);
  const perspective = buildingPerspective(w, h, center, width);
  drawObliqueShell(c, perspective, buildingElevationProfile(design, o, perspective.frontage, perspective.height, helpers.topColor));
  const groundContext = c, original = helpers;
  return drawBuildingElevation(raisedFacadeContext(c, perspective.rise), o, perspective.frontage, perspective.height, {
    ...helpers,
    door(_context, doorCenter, bottom, doorWidth) {
      original.door(groundContext, doorCenter, bottom + perspective.rise, doorWidth);
    },
  }, entry);
}
