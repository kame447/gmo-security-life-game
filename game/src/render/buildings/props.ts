import { R, type C2D } from '../draw';

/** Parked city bicycles, drawn above their one-tile collision footprint. */
export function drawBikeRack(c: C2D, w: number, h: number): void {
  const ink = '#435258', base = h - 5;
  R(c, '#7e8a81', 2, base + 1, w - 4, 2);
  for (let x = 5, index = 0; x < w - 14; x += 13, index++) {
    const frame = ['#8c6460', '#6a8c90', '#a28b5e'][index % 3];
    for (const wheelX of [x, x + 10]) {
      for (let y = -4; y <= 4; y++) for (let dx = -4; dx <= 4; dx++) {
        const d = dx * dx + y * y;
        if (d >= 9 && d <= 18) R(c, ink, wheelX + dx, base - 3 + y, 1, 1);
      }
      R(c, '#bfcac2', wheelX - 2, base - 3, 5, 1); R(c, '#bfcac2', wheelX, base - 5, 1, 5);
    }
    R(c, frame, x + 1, base - 6, 9, 2); R(c, frame, x + 5, base - 9, 2, 7);
    R(c, frame, x + 8, base - 8, 2, 6); R(c, ink, x + 3, base - 11, 6, 2);
    R(c, ink, x + 10, base - 14, 1, 10); R(c, ink, x + 8, base - 15, 4, 2);
    R(c, '#b8b5a0', x + 8, base - 12, 6, 5); R(c, '#e2dcc3', x + 9, base - 11, 4, 1);
  }
}

function foliage(c: C2D, x: number, y: number, w: number, flowers: boolean): void {
  R(c, '#50764f', x + 1, y + 4, w - 2, 8);
  R(c, '#6b915c', x, y + 2, w, 7); R(c, '#8aaa66', x + 2, y, w - 4, 5);
  R(c, '#9ab573', x + 3, y + 2, 3, 2);
  if (flowers) { R(c, '#e0b2a0', x + 2, y + 5, 2, 2); R(c, '#ecd2a2', x + w - 4, y + 2, 2, 2); }
}

/** Low planted boxes share a footprint, but vertical tubs follow the path's direction. */
export function drawPlanter(c: C2D, w: number, h: number): void {
  const footprintH = h - 8;
  if (w >= footprintH) {
    R(c, '#795e48', 1, h - 9, w - 2, 8); R(c, '#b38d66', 2, h - 8, w - 4, 6);
    R(c, '#d4b28a', 1, h - 10, w - 2, 2); R(c, '#534e37', 3, h - 12, w - 6, 3);
    for (let x = 3, index = 0; x + 9 <= w - 2; x += 9, index++) foliage(c, x, h - 22, 9, index % 2 === 0);
    for (let x = 7; x < w - 3; x += 8) R(c, '#96704e', x, h - 7, 1, 5);
  } else {
    const count = Math.max(2, Math.floor(footprintH / 14));
    for (let index = 0; index < count; index++) {
      const base = Math.round(17 + index * (h - 19) / (count - 1));
      R(c, '#7c624b', 3, base - 5, w - 6, 5); R(c, '#b8906c', 4, base - 4, w - 8, 3);
      R(c, '#d3ad7b', 2, base - 6, w - 4, 2);
      foliage(c, 2, base - 17, w - 4, index === 0);
    }
  }
}
