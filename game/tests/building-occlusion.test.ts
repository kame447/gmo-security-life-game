import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { DEFAULT_APPEARANCE } from '../src/core/appearance';
import { feetAtTile } from '../src/core/coords';
import type { ObjectDef } from '../src/core/types';
import { Renderer, type RenderView } from '../src/render/renderer';
import { characterSprite, objectSprite, playerSprite } from '../src/render/sprites';
import { toRuntime } from '../src/world/runtime';
import { T } from '../src/world/tiles';

class Context {
  fillStyle = ''; font = ''; textBaseline = ''; imageSmoothingEnabled = false;
  readonly images: HTMLCanvasElement[] = [];
  fillRect() {} clearRect() {} fillText() {} setTransform() {} save() {} restore() {}
  beginPath() {} rect() {} clip() {} translate() {} scale() {}
  drawImage(canvas: HTMLCanvasElement) { this.images.push(canvas); }
  getImageData(_x: number, _y: number, w: number, h: number) { return { data: new Uint8ClampedArray(w * h * 4) }; }
}
class Canvas {
  width = 640; height = 480; clientWidth = 640; clientHeight = 480;
  style: Record<string, string> = {};
  readonly context = new Context();
  getContext() { return this.context; }
}

const building: ObjectDef = { id: 'bookshop', kind: 'shop', style: 'bookstore', facilityId: 'shop-bookstore',
  x: 8, y: 6, w: 8, h: 8, solid: true, layer: 'sorted' };

function frame(row: number, camera = { centerX: 320, centerY: 240, zoom: 1 }) {
  const area = toRuntime({ id: 'building-depth-town', name: 'Depth town', kind: 'outdoor', width: 40, height: 30,
    ground: new Uint8Array(40 * 30).fill(T.PARKPATH), objects: [building], portals: [], interactions: [
      { id: 'shop-neighbor', kind: 'npc', name: 'Neighbor', x: 12, y: row, sprite: 'clerk', facing: 'down',
        solid: true, eventKey: 'review.neighbor', lines: [] },
    ] });
  const canvas = new Canvas(), renderer = new Renderer(canvas as unknown as HTMLCanvasElement);
  renderer.resize(640, 480, 1);
  const view: RenderView = { area, player: { ...feetAtTile(10, row), facing: 'down' }, appearance: DEFAULT_APPEARANCE,
    moving: false, walkTime: 0, dialog: {}, camera, instant: true, projection: 'orthographic',
    ambientLife: { journeys: { walkers: [
      { ...feetAtTile(14, row), sprite: 'friend', facing: 'down', frame: 0, visible: true },
    ] } } as unknown as RenderView['ambientLife'],
  };
  renderer.draw(view, 0);
  return canvas.context.images;
}

describe('exterior depth and people walking behind buildings', () => {
  beforeAll(() => vi.stubGlobal('document', { createElement: () => new Canvas() }));
  afterAll(() => vi.unstubAllGlobals());

  it('occludes the player, a placed NPC and a walking NPC behind the same building', () => {
    const images = frame(8), buildingIndex = images.indexOf(objectSprite(building).canvas);
    expect(buildingIndex).toBeGreaterThanOrEqual(0);
    for (const sprite of [playerSprite(DEFAULT_APPEARANCE, 'down', 0), characterSprite('clerk', 'down', 0), characterSprite('friend', 'down', 0)]) {
      const personIndex = images.indexOf(sprite.canvas);
      expect(personIndex).toBeGreaterThanOrEqual(0);
      expect(personIndex).toBeLessThan(buildingIndex);
    }
  });

  it('draws the same people in front after they emerge past the front wall', () => {
    const images = frame(15), buildingIndex = images.indexOf(objectSprite(building).canvas);
    expect(buildingIndex).toBeGreaterThanOrEqual(0);
    for (const sprite of [playerSprite(DEFAULT_APPEARANCE, 'down', 0), characterSprite('clerk', 'down', 0), characterSprite('friend', 'down', 0)]) {
      expect(images.indexOf(sprite.canvas)).toBeGreaterThan(buildingIndex);
    }
  });

  it('keeps the visible roof when the ground footprint is below the camera', () => {
    // The viewport ends at y=160; the lower footprint begins there, but the roof is already visible.
    const images = frame(8, { centerX: 192, centerY: -80, zoom: 1 });
    expect(images).toContain(objectSprite(building).canvas);
  });
});
