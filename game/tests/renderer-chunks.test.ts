import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { DEFAULT_APPEARANCE } from '../src/core/appearance';
import { Renderer, type RenderView } from '../src/render/renderer';
import { toRuntime } from '../src/world/runtime';
import { T } from '../src/world/tiles';

class Context {
  fillStyle = ''; imageSmoothingEnabled = false;
  readonly images: { canvas: Canvas; x: number; y: number }[] = [];
  fillRect() {} setTransform() {} save() {} restore() {} beginPath() {} rect() {} clip() {}
  drawImage(canvas: Canvas, x: number, y: number) { this.images.push({ canvas, x, y }); }
}
class Canvas {
  width = 640; height = 480; clientWidth = 640; clientHeight = 480;
  style: Record<string, string> = {};
  readonly context = new Context();
  getContext() { return this.context; }
}

function fixture() {
  const area = toRuntime({ id: 'chunk-cache-town', name: 'Cache town', kind: 'outdoor', width: 128, height: 96,
    ground: new Uint8Array(128 * 96).fill(T.GRASS), objects: [], interactions: [], portals: [] });
  const view: RenderView = { area, player: { x: 600, y: 700, facing: 'down' }, appearance: DEFAULT_APPEARANCE,
    moving: false, walkTime: 0, dialog: null, hidePlayer: true, instant: true, projection: 'orthographic' };
  const canvas = new Canvas(), renderer = new Renderer(canvas as unknown as HTMLCanvasElement);
  return { canvas, renderer, view };
}

describe('visible terrain chunk retention', () => {
  beforeAll(() => vi.stubGlobal('document', { createElement: () => new Canvas() }));
  afterAll(() => vi.unstubAllGlobals());

  it('warms the entire town once, preserves paint order, and releases the extra cache on return to gameplay', () => {
    const { canvas, renderer, view } = fixture();
    renderer.resize(2112, 1600, 1);
    const overview = { ...view, camera: { centerX: 1024, centerY: 768, zoom: 1 } };
    renderer.draw(overview, 0);
    expect(renderer.stats).toMatchObject({ chunksDrawn: 48, chunksCached: 48, chunksBakedThisFrame: 48 });
    const first = [...canvas.context.images]; canvas.context.images.length = 0;
    renderer.draw(overview, 1);
    expect(renderer.stats).toMatchObject({ chunksDrawn: 48, chunksCached: 48, chunksBakedThisFrame: 0 });
    expect(canvas.context.images).toEqual(first);

    renderer.resize(640, 480, 1);
    renderer.draw(view, 2);
    expect(renderer.stats.chunksCached).toBeLessThanOrEqual(24);
    expect(renderer.stats.chunksDrawn).toBeLessThanOrEqual(24);
    renderer.draw(view, 3);
    expect(renderer.stats.chunksBakedThisFrame).toBe(0);
    expect(renderer.stats.chunksCached).toBeLessThanOrEqual(24);
  });

  it('budgets only the visible in-map chunks, including a camera that extends past the map edge', () => {
    const { renderer, view } = fixture();
    renderer.resize(1536, 1280, 1);
    const partial = { ...view, camera: { centerX: 768, centerY: 640, zoom: 1 } };
    renderer.draw(partial, 0);
    expect(renderer.stats).toMatchObject({ chunksDrawn: 30, chunksCached: 30, chunksBakedThisFrame: 30 });
    renderer.draw(partial, 1);
    expect(renderer.stats.chunksBakedThisFrame).toBe(0);

    const edge = { ...view, camera: { centerX: 2048, centerY: 768, zoom: 1 } };
    renderer.draw(edge, 2);
    expect(renderer.stats.chunksDrawn).toBe(18);
    expect(renderer.stats.chunksCached).toBeLessThanOrEqual(24);
    renderer.draw(edge, 3);
    expect(renderer.stats.chunksBakedThisFrame).toBe(0);
  });
});
