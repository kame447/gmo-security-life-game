/**
 * C案のタイトル画面に出す町。本編の描画（render/）で実際の「いつもの町」を描き、本編と同じ見た目にする。
 * 主人公は描かず、自宅の前を見下ろした1枚を画面の論理サイズで焼き、同じサイズの間は使い回す。
 */
import { DEFAULT_APPEARANCE } from '../core/appearance';
import { feetAtTile } from '../core/coords';
import { Renderer } from '../render/renderer';
import { buildWorld, type World } from '../world';

let world: World | undefined;
let baked: { w: number; h: number; canvas: HTMLCanvasElement } | undefined;

/**
 * 横画面は中央上のタイトルと下のメニューが家に重ならないよう、自宅を右下へずらして映す（タイル単位）。
 * 縦画面は自宅がタイトルとメニューの間に収まるので、そのまま中央に置く。
 */
const LANDSCAPE_SHIFT = { x: -5, y: 0 };

export function townView(w: number, h: number, portrait = false): HTMLCanvasElement | undefined {
  if (baked && baked.w === w && baked.h === h) return baked.canvas;
  world ??= buildWorld();
  const area = world.areas.get(world.start.areaId);
  if (!area) return undefined;
  const shift = portrait ? { x: 0, y: 0 } : LANDSCAPE_SHIFT;
  const canvas = document.createElement('canvas');
  const renderer = new Renderer(canvas);
  renderer.resize(w, h, 1);
  renderer.draw({
    area, appearance: DEFAULT_APPEARANCE,
    player: { ...feetAtTile(world.start.x + shift.x, world.start.y + shift.y), facing: world.start.facing },
    moving: false, walkTime: 0, dialog: null, hidePlayer: true, instant: true, projection: 'isometric',
  }, 0);
  baked = { w, h, canvas };
  return canvas;
}
