import { describe, expect, it } from 'vitest';
import type { C2D } from '../src/render/draw';
import { MapExplorer } from '../src/map/explorer';
import { DEFAULT_APPEARANCE } from '../src/core/appearance';
import { drawPlayer, PLAYER_H, PLAYER_W, RUN_CYCLE, stageLook, type PlayerFrame } from '../src/render/player-sprite';
import { feetAtTile } from '../src/core/coords';
import { buildWorld } from '../src/world';

function pixels(frame: PlayerFrame, facing: 'down' | 'up' | 'right', stage?: string): string[] {
  const out: string[] = [];
  const context = { fillStyle: '', translate() {}, scale() {},
    fillRect(x: number, y: number) { out.push(`${x},${y},${this.fillStyle}`); } };
  drawPlayer(context as unknown as C2D, DEFAULT_APPEARANCE, facing, frame, stageLook(stage));
  return out;
}

describe('走るモーション', () => {
  it('draws running frames that differ from walking and stay inside the sprite', () => {
    for (const stage of [undefined, 'high-school', 'work']) for (const facing of ['down', 'up', 'right'] as const) {
      const walk = new Set([1, 2].map(frame => pixels(frame as PlayerFrame, facing, stage).join('|')));
      for (const frame of new Set(RUN_CYCLE)) {
        const drawn = pixels(frame, facing, stage);
        expect(walk.has(drawn.join('|')), `${stage}/${facing}/${frame}`).toBe(false);
        for (const pixel of drawn) {
          const [x, y] = pixel.split(',').map(Number);
          expect(x >= 0 && x < PLAYER_W && y >= 0 && y < PLAYER_H + stageLook(stage).tall, `${stage}/${facing}/${frame} ${pixel}`).toBe(true);
        }
      }
    }
    expect(RUN_CYCLE).toEqual([3, 4, 5, 4]);
  });

  it('reports running only while moving on foot with the run input held', () => {
    const world = buildWorld();
    const area = world.areas.get('town-main')!;
    let start: { x: number; y: number } | undefined;
    for (let ty = 2; ty < area.height - 2 && !start; ty++) for (let tx = 2; tx < area.width - 4 && !start; tx++) {
      if ([0, 1, 2, 3].every(dx => !area.solid[ty * area.width + tx + dx])) start = feetAtTile(tx, ty);
    }
    const explorer = new MapExplorer(world, { areaId: 'town-main', ...start!, facing: 'right' }, () => {});
    explorer.update(0.02, { dir: 'right', run: true });
    expect(explorer.moving && explorer.running).toBe(true);
    explorer.update(0.02, { dir: 'right', run: false });
    expect(explorer.moving).toBe(true);
    expect(explorer.running).toBe(false);
    explorer.update(0.02, { dir: null, run: true });
    expect(explorer.running).toBe(false);
    explorer.riding = true;
    explorer.update(0.02, { dir: 'left', run: true });
    expect(explorer.running).toBe(false);
  });
});
