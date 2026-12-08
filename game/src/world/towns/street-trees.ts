import type { AreaDef, ObjectDef } from '../../core/types';
import { isRoad, T } from '../tiles';

/**
 * 通り沿いの街路樹。一般的な町並みのように、車道に面した歩道の外側の芝生へ等間隔に木を植える
 * （2026-12-08 のテストプレイの指摘：木の生え方がばらばら）。
 *
 * - 歩道（幅 1〜3 マス）のすぐ外側の芝生だけに植え、歩道・小道・庭・出入口はふさがない。
 * - 横の通りは x、縦の通りは y が `spacing` の倍数（+offset）のマスに植え、並びをそろえる。
 * - 建物・既存の木・ベンチなどの周り 1 マス、出入口の周り 2 マス、話しかける相手の周り 1 マスは空ける。
 */
export function plantStreetTrees(area: AreaDef, spacing = 6, offset = 3): ObjectDef[] {
  const { width, height, ground } = area;
  const at = (x: number, y: number) => x < 0 || y < 0 || x >= width || y >= height ? -1 : ground[y * width + x];
  const blocked = new Set<number>();
  const reserve = (x: number, y: number, w = 1, h = 1, pad = 1) => {
    for (let yy = y - pad; yy < y + h + pad; yy++) for (let xx = x - pad; xx < x + w + pad; xx++) blocked.add(yy * width + xx);
  };
  for (const o of area.objects) reserve(o.x, o.y, o.w, o.h, 1);
  for (const p of area.portals) reserve(p.from.x, p.from.y, p.from.w ?? 1, 1, 2);
  for (const i of area.interactions) reserve(i.x, i.y, i.w ?? 1, i.h ?? 1, 1);
  const busy: ReadonlySet<number> = new Set<number>([T.PARKPATH, T.GARDEN, T.ZEBRA_H, T.ZEBRA_V]);
  const quiet = (x: number, y: number) => [[1, 0], [-1, 0], [0, 1], [0, -1]]
    .every(([dx, dy]) => !busy.has(at(x + dx, y + dy)));
  const trees: ObjectDef[] = [];
  const plant = (x: number, y: number) => {
    if (at(x, y) !== T.GRASS || blocked.has(y * width + x) || !quiet(x, y)) return;
    trees.push({ id: `${area.id}-street-tree-${x}-${y}`, kind: 'tree', x, y, w: 1, h: 1, solid: true, layer: 'sorted', style: 'green' });
    reserve(x, y);
  };
  // 歩道の外側の芝生か（幅 1〜3 マスの歩道の向こうが車道）。
  const verge = (x: number, y: number, dx: number, dy: number) => {
    let k = 1;
    while (k <= 3 && at(x + k * dx, y + k * dy) === T.SIDEWALK) k++;
    return k > 1 && isRoad(at(x + k * dx, y + k * dy));
  };
  for (let y = 0; y < height; y++) for (let x = offset; x < width; x += spacing) {
    if (verge(x, y, 0, 1) || verge(x, y, 0, -1)) plant(x, y);
  }
  for (let x = 0; x < width; x++) for (let y = offset; y < height; y += spacing) {
    if (verge(x, y, 1, 0) || verge(x, y, -1, 0)) plant(x, y);
  }
  return trees;
}
