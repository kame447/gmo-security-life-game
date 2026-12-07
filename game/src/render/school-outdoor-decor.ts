import { TILE } from '../core/coords';
import type { ObjectDef } from '../core/types';
import { R } from './draw';
import { makeIsoSprite, projectedItem, type IsoPainter, type ProjectedItem } from './isometric-props';
import { glyphDots } from './sign-font';
import type { Sprite } from './sprites';

const cache = new Map<string, Sprite>();
const INK = '#344d47';
const ceremonyGlyphs: Record<string, readonly string[]> = {
  '入': ['..###...', '....#...', '....#...', '...#.#..', '...#.#..', '..#...#.', '..#...#.', '.#.....#', '#......#'],
  '式': ['.....#..', '.....#.#', '########', '.....#..', '.###.#..', '..#..#..', '..#...#.', '.####.#.', '##.....#'],
};

/** Traditional tall entrance board: three upright characters retain their gaps at game scale. */
function ceremonySign(p: IsoPainter, w: number, d: number, high: boolean): void {
  p.box(3, 2, w - 6, d - 4, 0, 4, '#8b795d');
  for (const x of [5, w - 7]) p.box(x, 5, 2, 3, 3, 10, '#7e705b');
  p.box(2, 5, w - 4, 4, 12, 74, '#b89668');
  p.front(4, 9, 14, w - 8, 70, '#f4edcf', '#7f7157');
  p.front(4, 9, 80, w - 8, 4, high ? '#607f8d' : '#b4686d');
  for (const [index, ch] of [...'入学式'].entries()) {
    const rows = ceremonyGlyphs[ch];
    const body = rows ? rows.flatMap((row, y) => [...row].flatMap((dot, x) => dot === '#' ? [[x, y]] : []))
      : glyphDots(ch)?.body ?? [];
    const width = rows?.[0].length ?? 10, height = rows?.length ?? 10;
    const at = p.point([w / 2, 9, 70 - index * 21]);
    for (const [x, y] of body) R(p.c, INK, Math.round(at.x - width) + x * 2, Math.round(at.y - height) + y * 2, 2, 2);
  }
}

function flowers(p: IsoPainter, w: number, d: number): void {
  const x = w / 2, y = d / 2;
  p.box(x - 5, y - 4, 10, 8, 0, 7, '#a77b62');
  p.box(x - 6, y - 5, 12, 10, 6, 2, '#d7b693');
  for (const [dx, dy, z, color] of [[-5, -1, 19, '#f2a7b6'], [4, 1, 23, '#f5db9e'], [0, -3, 29, '#fae5dc'], [-3, 3, 14, '#e798a5'], [5, -2, 15, '#ece2b5']] as const) {
    p.line([x, y, 7], [x + dx, y + dy, z], '#5f895e', 2);
    p.dot([x + dx - 2, y + dy, z - 5], '#85a16a', 4, 2);
    const at = p.point([x + dx, y + dy, z]);
    R(p.c, color, Math.round(at.x) - 3, Math.round(at.y) - 1, 7, 3);
    R(p.c, color, Math.round(at.x) - 1, Math.round(at.y) - 3, 3, 7);
    R(p.c, '#cc9b4f', Math.round(at.x), Math.round(at.y), 2, 2);
  }
}

/** Low red-and-white cloth follows the fence plane; it never spans the walking gate. */
function bunting(p: IsoPainter, w: number, d: number): void {
  const y = d / 2;
  for (const x of [1, w - 3]) p.box(x, y - 1, 2, 2, 0, 29, '#a68e6a');
  p.line([1, y + 1, 27], [w - 2, y + 1, 27], '#a98b64', 2);
  for (let x = 2, n = 0; x < w - 3; x += 10, n++) {
    p.front(x, y + 1, 9, Math.min(10, w - 3 - x), 17, n % 2 ? '#f1e6cc' : '#b85b67');
    p.front(x + 1, y + 1, 10, 1, 14, n % 2 ? '#d9cfb6' : '#a54b5a');
  }
}

/** Dedicated outdoor dispatch avoids flattening upright celebration props onto the ground. */
export function projectedSchoolOutdoorDecor(o: ObjectDef): ProjectedItem | undefined {
  if (!['school-outdoor-sign', 'school-outdoor-flowers', 'school-outdoor-bunting'].includes(o.kind)) return;
  const key = JSON.stringify([o.kind, o.w, o.h, o.style ?? '']);
  let sprite = cache.get(key);
  if (!sprite) {
    const w = o.w * TILE, d = o.h * TILE;
    sprite = makeIsoSprite(w, d, o.kind === 'school-outdoor-sign' ? 88 : 34, p => {
      if (o.kind === 'school-outdoor-sign') ceremonySign(p, w, d, o.style === 'high-school');
      else if (o.kind === 'school-outdoor-flowers') flowers(p, w, d);
      else bunting(p, w, d);
    });
    cache.set(key, sprite);
  }
  return projectedItem(sprite, o.x * TILE, o.y * TILE, o.w * TILE, o.h * TILE);
}
