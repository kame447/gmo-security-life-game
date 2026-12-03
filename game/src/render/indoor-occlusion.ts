import { TILE } from '../core/coords';
import { HITBOX } from '../map/explorer';
import type { AreaRuntime } from '../world';
import { isSolidGround, T } from '../world/tiles';
import type { C2D } from './draw';
import { PLAYER_H } from './player-sprite';

const isWall = (tile: number) => tile === T.WALL || tile === T.WALL_TOP;
// Adult NPCs use five rows for their legs, children and the player use four.
const LEG_ROWS = 5;

export class IndoorOcclusion {
  readonly characterClip = new Path2D();
  readonly northOverhang: number;
  private readonly partitions: Uint8Array;
  private readonly width: number;

  constructor(area: AreaRuntime) {
    const { width, height, ground } = area;
    this.width = width;
    const inside = (x: number, y: number) => x >= 0 && x < width && y >= 0 && y < height;
    const outside = new Uint8Array(ground.length);
    const queue: number[] = [];
    const visit = (x: number, y: number) => {
      if (!inside(x, y)) return;
      const i = y * width + x;
      if (outside[i] || ground[i] !== T.VOID) return;
      outside[i] = 1;
      queue.push(i);
    };
    for (let x = 0; x < width; x++) { visit(x, 0); visit(x, height - 1); }
    for (let y = 0; y < height; y++) { visit(0, y); visit(width - 1, y); }
    for (let n = 0; n < queue.length; n++) {
      const x = queue[n] % width, y = Math.floor(queue[n] / width);
      visit(x - 1, y); visit(x + 1, y); visit(x, y - 1); visit(x, y + 1);
    }
    const exterior = (x: number, y: number) => !inside(x, y) || outside[y * width + x] !== 0;
    const partitions = this.partitions = new Uint8Array(ground.length);
    let northOverhang = 0;
    for (let y = 0; y < height; y++) {
      let start = 0;
      for (let x = 0; x < width; x++) {
        const i = y * width + x, tile = ground[i], wall = isWall(tile);
        // North-facing map edges are the room's back wall. A side/south edge
        // takes precedence at a corner, regardless of the wall's artwork.
        const foreground = wall && (exterior(x - 1, y) || exterior(x + 1, y) || exterior(x, y + 1));
        const back = wall && !foreground && exterior(x, y - 1);
        partitions[i] = Number(wall && !foreground && !back);
        if (tile === T.VOID || foreground) {
          if (x > start) this.characterClip.rect(start * TILE, y * TILE, (x - start) * TILE, TILE);
          start = x + 1;
        }
        if (y === 0 && (back || !isSolidGround(tile))) {
          const floor = back ? ground[width + x] : tile;
          if (floor === undefined || isSolidGround(floor)) continue;
          const overhang = PLAYER_H - HITBOX.h - (back ? TILE : 0);
          if (overhang > 0) {
            this.characterClip.rect(x * TILE, -overhang, TILE, overhang);
            northOverhang = Math.max(northOverhang, overhang);
          }
        }
      }
      if (width > start) this.characterClip.rect(start * TILE, y * TILE, (width - start) * TILE, TILE);
    }
    this.northOverhang = northOverhang;
  }

  /** Keep the legs on the floor while allowing the upper silhouette beside or in front of a partition. */
  clipLegs(c: C2D, left: number, top: number, spriteWidth: number, spriteHeight: number): void {
    const width = this.width, right = left + spriteWidth, feetY = top + spriteHeight;
    const legTop = feetY - LEG_ROWS;
    let path: Path2D | undefined;
    for (let y = Math.max(0, Math.floor(legTop / TILE)); y <= Math.floor((feetY - 1) / TILE); y++) {
      for (let x = Math.max(0, Math.floor(left / TILE)); x <= Math.min(width - 1, Math.floor((right - 1) / TILE)); x++) {
        if (!this.partitions[y * width + x]) continue;
        if (!path) {
          path = new Path2D();
          path.rect(left, top, spriteWidth, spriteHeight);
        }
        const x0 = Math.max(left, x * TILE), y0 = Math.max(legTop, y * TILE);
        path.rect(x0, y0, Math.min(right, (x + 1) * TILE) - x0, Math.min(feetY, (y + 1) * TILE) - y0);
      }
    }
    if (path) c.clip(path, 'evenodd');
  }
}
