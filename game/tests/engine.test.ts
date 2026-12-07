import { describe, expect, it, vi } from 'vitest';
import { feetAtTile, TILE, type Facing } from '../src/core/coords';
import { DEFAULT_APPEARANCE, type PlayerAppearance } from '../src/core/appearance';
import type { AreaDef, InteractionDef, MapEvent, PortalDef } from '../src/core/types';
import { canStand, HITBOX, MapExplorer, positionAt, RUN_SPEED, WALK_SPEED } from '../src/map/explorer';
import { PLAYER_H } from '../src/render/player-sprite';
import { createClassroom, createHome } from '../src/world/interiors';
import { toRuntime } from '../src/world/runtime';
import { T } from '../src/world/tiles';
import { createNeighborStation, createNeighborTown } from '../src/world/towns/neighbor';
import { Game } from '../src/session/game';
import { parseSave, type SaveData } from '../src/state/save';
import type { AreaRuntime, World } from '../src/world';

function smallWorld(): World {
  const width = 8, height = 8;
  const npc: InteractionDef = { id: 'friend', kind: 'npc', name: 'ともだち', x: 2, y: 2,
    solid: true, eventKey: 'test.friend', lines: ['こんにちは。', 'またあそぼうね。'] };
  const def: AreaDef = { id: 'test', name: 'テスト', kind: 'outdoor', width, height,
    ground: new Uint8Array(width * height), objects: [], portals: [], interactions: [npc] };
  const solid = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) solid[y * width + 5] = 1;
  solid[npc.y * width + npc.x] = 1;
  const area: AreaRuntime = { def, width, height, ground: def.ground, solid,
    portalAt: new Map(), interactionAt: new Map([[npc.y * width + npc.x, npc]]),
    objects: [], interactions: [npc] };
  return { areas: new Map([['test', area]]), facilities: new Map(),
    start: { areaId: 'test', x: 2, y: 3, facing: 'up' }, variant: { id: 'childhood', stage: 'childhood' } };
}

function move(game: Game, dir: Facing, pixels: number): void {
  for (let i = 0; i < pixels; i++) game.update(1 / RUN_SPEED, { dir, run: true });
}

function indoorWorld(): World {
  const world = smallWorld(), width = 8, height = 8;
  const ground = new Uint8Array(width * height).fill(T.FLOOR_WOOD);
  for (let x = 0; x < width; x++) {
    ground[x] = T.WALL;
    ground[(height - 1) * width + x] = T.WALL_TOP;
  }
  for (let y = 1; y < height - 1; y++) {
    ground[y * width] = ground[y * width + width - 1] = T.WALL_TOP;
  }
  const def: AreaDef = { id: 'test', name: '屋内テスト', kind: 'indoor', width, height,
    ground, objects: [], interactions: [], portals: [] };
  world.areas.set('test', toRuntime(def));
  world.start = { areaId: 'test', x: 3, y: 4, facing: 'up' };
  return world;
}

describe('Phase 4-D1 feet-only indoor prototype', () => {
  it.each([false, true])('reaches the north wall at the feet boundary and can turn/move along it (run=%s)', run => {
    const game = new Game(indoorWorld());
    game.update(2, { dir: 'up', run });
    expect(game.player.y).toBe(16 + HITBOX.h);
    expect(canStand(game.area, game.player.x, game.player.y)).toBe(true);
    expect(canStand(game.area, game.player.x, game.player.y - 1)).toBe(false);
    const stopped = { ...game.player };
    game.update(10, { dir: 'up', run });
    expect(game.player).toEqual(stopped);
    const x = game.player.x;
    game.update(1 / (run ? RUN_SPEED : WALK_SPEED), { dir: 'left', run });
    expect(game.player).toMatchObject({ x: x - 1, y: 24, facing: 'left' });
    game.update(1 / (run ? RUN_SPEED : WALK_SPEED), { dir: 'right', run });
    expect(game.player).toMatchObject({ x, y: 24, facing: 'right' });
    game.update(1 / (run ? RUN_SPEED : WALK_SPEED), { dir: 'down', run });
    expect(game.player).toMatchObject({ x, y: 25, facing: 'down' });
    game.update(1 / (run ? RUN_SPEED : WALK_SPEED), { dir: 'up', run });
    expect(game.player).toMatchObject({ x, y: 24, facing: 'up' });
  });

  it('keeps a valid wall-side save and repairs a save whose feet enter solid terrain', () => {
    const world = indoorWorld(), position = { areaId: 'test', x: 56.25, y: 24, facing: 'up' as const };
    const save = { ...new Game(world).serialize(), ...position };
    expect(new Game(world, { save }).player).toEqual(position);
    const invalid = { ...save, y: 23 };
    expect(canStand(world.areas.get('test')!, invalid.x, invalid.y)).toBe(false);
    expect(new Game(world, { save: invalid }).player).toEqual(positionAt(world.start));
    expect(invalid.y).toBe(23);
  });

  it.each([T.WALL, T.WALL_TOP, T.VOID])('retains feet collision with internal terrain %s', tile => {
    const world = indoorWorld(), area = world.areas.get('test')!;
    area.ground[3 * area.width + 3] = tile;
    area.solid[3 * area.width + 3] = 1;
    const game = new Game(world);
    game.update(2, { dir: 'up', run: true });
    expect(game.player.y).toBe(4 * TILE + HITBOX.h);
    expect(canStand(area, game.player.x, game.player.y)).toBe(true);
  });

  it('preserves furniture collision while allowing the head to overlap its artwork', () => {
    const world = indoorWorld(), area = world.areas.get('test')!;
    area.objects.push({ kind: 'desk', x: 3, y: 3, w: 1, h: 1, solid: true });
    area.solid[3 * area.width + 3] = 1;
    const game = new Game(world);
    game.update(2, { dir: 'up', run: true });
    expect(game.player.y).toBe(4 * TILE + HITBOX.h);
    expect(canStand(area, game.player.x, game.player.y)).toBe(true);
  });
});

describe('orthographic indoor plan rendering compatibility', () => {
  class DrawPath {
    readonly rectangles: [number, number, number, number][] = [];
    rect(x: number, y: number, w: number, h: number) { this.rectangles.push([x, y, w, h]); }
    hits(x: number, y: number) {
      return this.rectangles.filter(([left, top, w, h]) => x >= left && x < left + w && y >= top && y < top + h).length;
    }
  }
  class Canvas {
    width = 844; height = 390; clientWidth = 844; clientHeight = 390;
    style: Record<string, string> = {};
    clips: { path: DrawPath; rule?: CanvasFillRule }[] = [];
    stack: Canvas['clips'][] = [];
    draws: { image: Canvas; clips: Canvas['clips']; x: number; y: number }[] = [];
    context = {
      fillStyle: '', imageSmoothingEnabled: false,
      save: () => this.stack.push(this.clips.slice()),
      restore: () => { this.clips = this.stack.pop()!; },
      translate() {}, scale() {}, setTransform() {},
      beginPath() {}, rect() {}, fillRect() {}, fillText() {},
      clip: (path?: DrawPath, rule?: CanvasFillRule) => { if (path) this.clips.push({ path, rule }); },
      drawImage: (image: Canvas, x: number, y: number) => { this.draws.push({ image, x, y, clips: this.clips.slice() }); },
    };
    getContext() { return this.context; }
    visible(image: Canvas, x: number, y: number) {
      const draw = [...this.draws].reverse().find(draw => draw.image === image);
      expect(draw).toBeDefined();
      return draw!.clips.every(({ path, rule }) => rule === 'evenodd' ? path.hits(x, y) % 2 === 1 : path.hits(x, y) > 0);
    }
  }
  async function fixture() {
    vi.stubGlobal('document', { createElement: () => new Canvas() });
    vi.stubGlobal('Path2D', DrawPath);
    const { Renderer } = await import('../src/render/renderer');
    const { objectSprite, playerSprite, characterSprite } = await import('../src/render/sprites');
    const width = 10, height = 16, ground = new Uint8Array(width * height).fill(T.FLOOR_WOOD);
    for (let x = 0; x < width; x++) ground[x] = T.WALL;
    for (let y = 1; y < height; y++) ground[y * width] = ground[y * width + width - 1] = T.WALL_TOP;
    for (let y = 1; y <= 3; y++) ground[y * width + 5] = T.WALL_TOP;
    ground[4 * width + 5] = ground[4 * width + 6] = T.WALL;
    const window = { id: 'partition-window', kind: 'window', catalogId: 'window-wall',
      x: 5, y: 4, w: 2, h: 1, solid: false, layer: 'decal' as const };
    const area = toRuntime({ id: 'd2-room', name: 'D2', kind: 'indoor', width, height, ground,
      objects: [window], portals: [], interactions: [{ id: 'd2-npc', kind: 'npc', name: 'D2',
        x: 4, y: 3, sprite: 'friend', facing: 'up', solid: true, eventKey: 'd2.npc', lines: [] }] });
    const canvas = new Canvas(), renderer = new Renderer(canvas as unknown as HTMLCanvasElement);
    const view = { area, player: { x: 75, y: 62, facing: 'up' as const }, appearance: DEFAULT_APPEARANCE,
      moving: false, walkTime: 0, dialog: {}, instant: true, projection: 'orthographic' as const };
    return { canvas, renderer, view, objectSprite, windowSprite: objectSprite(window).canvas as unknown as Canvas,
      playerCanvas: playerSprite(DEFAULT_APPEARANCE, 'up', 0).canvas as unknown as Canvas,
      npcCanvas: characterSprite('friend', 'up', 0).canvas as unknown as Canvas };
  }

  it('draws one live window across both columns, with NPC and player legs clear of the partition', async () => {
    try {
      const f = await fixture();
      f.renderer.draw(f.view, 1);
      expect(f.canvas.draws.filter(draw => draw.image === f.windowSprite)).toMatchObject([{ x: 80, y: 64 }]);
      expect(f.canvas.visible(f.playerCanvas, 81, 49)).toBe(true);
      expect(f.canvas.visible(f.npcCanvas, 80, 49)).toBe(true);
      expect(f.canvas.visible(f.playerCanvas, 80, 60)).toBe(false);
      expect(f.canvas.visible(f.playerCanvas, 79, 60)).toBe(true);
      f.canvas.draws.length = 0;
      f.renderer.draw({ ...f.view, player: { ...f.view.player, x: 88, y: 88 } }, 1);
      expect(f.canvas.visible(f.playerCanvas, 88, 68)).toBe(true);
      expect(f.canvas.visible(f.playerCanvas, 88, 87)).toBe(true);
      expect(f.renderer.stats.chunksBakedThisFrame).toBe(0);
    } finally { vi.unstubAllGlobals(); }
  });

  it('clips both outer WALL sides of the neighboring station and keeps the exit mat open', async () => {
    try {
      const f = await fixture(), area = toRuntime(createNeighborStation());
      const view = { ...f.view, area };
      const right = (area.width - 1) * TILE;
      for (const { x, blockedX, floorX } of [{ x: TILE + HITBOX.halfW, blockedX: TILE - 1, floorX: TILE },
        { x: right - HITBOX.halfW, blockedX: right, floorX: right - 1 }]) {
        const y = (area.height - 2) * TILE + 14;
        f.renderer.draw({ ...view, player: { ...view.player, x, y } }, 1);
        expect(canStand(area, x, y)).toBe(true);
        expect(f.canvas.visible(f.playerCanvas, blockedX, y - 10)).toBe(false);
        expect(f.canvas.visible(f.playerCanvas, floorX, y - 10)).toBe(true);
      }
      const exit = area.def.portals[0].from;
      const x = exit.x * TILE + HITBOX.halfW, south = exit.y * TILE, y = south + 14;
      f.renderer.draw({ ...view, player: { ...view.player, x, y } }, 1);
      expect(canStand(area, x, y)).toBe(true);
      expect(canStand(area, x - 1, y)).toBe(false);
      expect(f.canvas.visible(f.playerCanvas, exit.x * TILE - 1, south + 2)).toBe(false);
      expect(f.canvas.visible(f.playerCanvas, exit.x * TILE, south + 2)).toBe(true);
      expect(f.canvas.visible(f.playerCanvas, exit.x * TILE - 1, south - 1)).toBe(true);
    } finally { vi.unstubAllGlobals(); }
  });

  it('excludes the NW/NE corner columns above and below the north edge and keeps the adjacent head and feet', async () => {
    try {
      const f = await fixture(), area = toRuntime(createClassroom());
      const east = (area.width - 1) * TILE, y = TILE + HITBOX.h;
      for (const { x, blockedX, floorX } of [
        { x: TILE + HITBOX.halfW, blockedX: TILE - 1, floorX: TILE },
        { x: east - HITBOX.halfW, blockedX: east, floorX: east - 1 },
      ]) {
        expect(canStand(area, x, y)).toBe(true);
        f.renderer.draw({ ...f.view, area, player: { ...f.view.player, x, y } }, 1);
        for (const row of [y - PLAYER_H, 0, TILE - 1, y - 1]) {
          expect(f.canvas.visible(f.playerCanvas, blockedX, row)).toBe(false);
          expect(f.canvas.visible(f.playerCanvas, floorX, row)).toBe(true);
        }
      }
    } finally { vi.unstubAllGlobals(); }
  });

  it('derives inset outer walls from connected void while keeping a partition beside an enclosed void', async () => {
    try {
      const f = await fixture(), width = 9, height = 7, ground = new Uint8Array(width * height);
      for (let y = 1; y < height - 1; y++) for (let x = 1; x < width - 1; x++) {
        ground[y * width + x] = x === 1 || x === width - 2 || y === 1 || y === height - 2 ? T.WALL : T.FLOOR_WOOD;
      }
      ground[3 * width + 4] = T.WALL_TOP;
      ground[3 * width + 5] = T.VOID;
      const area = toRuntime({ ...f.view.area.def, width, height, ground, objects: [], interactions: [] });
      f.renderer.draw({ ...f.view, area, player: { ...f.view.player, x: 59, y: 63 } }, 1);
      const outline = f.canvas.draws.find(draw => draw.image === f.playerCanvas)!.clips[0].path;
      expect(outline.hits(24, 50)).toBe(0);
      expect(outline.hits(48, 24)).toBe(1);
      expect(outline.hits(80, 50)).toBe(0);
      expect(f.canvas.visible(f.playerCanvas, 64, 50)).toBe(true);
      expect(f.canvas.visible(f.playerCanvas, 64, 62)).toBe(false);
    } finally { vi.unstubAllGlobals(); }
  });

  it('uses loaded school blackboard artwork on the north wall and when mounted on a partition', async () => {
    try {
      const f = await fixture(), def = createClassroom();
      const board = { ...def.objects.find(o => o.kind === 'blackboard')!, x: 5, y: 0, w: 8, h: 1, facing: 'down' as const };
      def.objects = [board];
      const live = f.objectSprite(board).canvas as unknown as Canvas;
      const area = toRuntime(def);
      f.renderer.draw({ ...f.view, area }, 1);
      expect(f.canvas.draws.filter(draw => draw.image === live)).toMatchObject([{ x: board.x * TILE, y: 0 }]);
      const placed = { ...board, y: 5 }, ground = def.ground.slice();
      ground.fill(T.WALL, placed.y * area.width + placed.x, placed.y * area.width + placed.x + placed.w);
      const changed = toRuntime({ ...def, ground, objects: [placed] });
      f.canvas.draws.length = 0;
      f.renderer.draw({ ...f.view, area: changed }, 1);
      expect(f.canvas.draws.filter(draw => draw.image === live)).toMatchObject([{ x: board.x * TILE, y: placed.y * TILE }]);
      expect(f.canvas.draws.filter(draw => draw.image.draws.some(copy => copy.image === live))).toHaveLength(0);
    } finally { vi.unstubAllGlobals(); }
  });

  it('keeps the plan-view head inside a short viewport and restores the gameplay ground projection', async () => {
    try {
      const f = await fixture();
      f.renderer.resize(844, 390, 2);
      const view = { ...f.view, player: { ...f.view.player, x: 40, y: 24 } };
      f.renderer.draw(view, 1);
      expect(f.renderer.stats.camY).toBe(-2);
      expect(view.player.y - PLAYER_H - f.renderer.stats.camY).toBe(0);
      f.renderer.draw({ ...view, camera: { centerX: 80, centerY: 100, zoom: 2 } }, 1);
      expect(f.renderer.stats.camY).toBe(-95); // 780 physical pixels / zoom 2, centered at 100.
      f.renderer.draw({ ...view, projection: undefined, area: { ...view.area, def: { ...view.area.def, kind: 'outdoor' } } }, 1);
      expect(f.renderer.stats.projection).toBe('isometric');
      const screen = f.renderer.areaToScreen(view.player.x, view.player.y);
      const world = f.renderer.screenToArea(screen.x, screen.y);
      expect(world.x).toBeCloseTo(view.player.x);
      expect(world.y).toBeCloseTo(view.player.y);
      expect(screen.y).toBeGreaterThan(PLAYER_H);
      f.renderer.draw({ ...view, projection: undefined }, 1);
      expect(f.renderer.stats).toMatchObject({ projection: 'isometric', indoor: true });
      const indoorScreen = f.renderer.areaToScreen(view.player.x, view.player.y);
      const indoorWorld = f.renderer.screenToArea(indoorScreen.x, indoorScreen.y);
      expect(indoorWorld.x).toBeCloseTo(view.player.x);
      expect(indoorWorld.y).toBeCloseTo(view.player.y);
    } finally { vi.unstubAllGlobals(); }
  });

  it('keeps indoor exit edges inside a physical canvas that is not divisible by its integer zoom', async () => {
    try {
      const f = await fixture(), width = 74, height = 18;
      const area = toRuntime({ ...f.view.area.def, width, height,
        ground: new Uint8Array(width * height).fill(T.FLOOR_WOOD), objects: [], interactions: [], portals: [] });
      f.renderer.resize(1280, 658, 1);
      f.renderer.draw({ ...f.view, area, player: { ...f.view.player, x: width * TILE - 8, y: height * TILE - 8 } }, 1);
      expect(f.renderer.stats).toMatchObject({ zoom: 3, viewW: 427, viewH: 220 });
      const edge = f.renderer.areaToScreen(width * TILE, height * TILE);
      expect(edge.x).toBeLessThanOrEqual(1280);
      expect(edge.y).toBeLessThanOrEqual(658);
      expect(edge.y).toBeGreaterThan(650);
    } finally { vi.unstubAllGlobals(); }
  });

  it('centers a 192px room consistently in a 195px view as the feet move off the north wall', async () => {
    try {
      const f = await fixture(), area = toRuntime(createHome());
      f.renderer.resize(844, 390, 2);
      for (const y of [24, 25, 26, 100, 140]) {
        f.renderer.draw({ ...f.view, area, player: { ...f.view.player, x: 56, y } }, 1);
        expect(f.renderer.stats).toMatchObject({ viewH: 195, camY: -2 });
      }
      // Exactly one map high: scrolling over the two extra pixels keeps both edges reachable.
      f.renderer.resize(600, 192, 1);
      f.renderer.draw({ ...f.view, area, player: { ...f.view.player, x: 56, y: 24 } }, 1);
      expect(f.renderer.stats.camY).toBe(-2);
      f.renderer.draw({ ...f.view, area, player: { ...f.view.player, x: 120, y: 190 } }, 1);
      expect(f.renderer.stats.camY).toBe(0);
    } finally { vi.unstubAllGlobals(); }
  });
});

describe('indoor feet collision and placement regressions', () => {
  it('walks over the neighboring station mat and returns through the authored portal', () => {
    const world = smallWorld(), indoor = toRuntime(createNeighborStation()), outdoor = toRuntime(createNeighborTown());
    for (const area of [indoor, outdoor]) world.areas.set(area.def.id, area);
    const exit = indoor.def.portals[0], events: MapEvent[] = [];
    const start = positionAt({ areaId: indoor.def.id, x: exit.from.x, y: exit.from.y - 1, facing: 'down' });
    const explorer = new MapExplorer(world, start, event => events.push(event));
    const move = (dir: Facing) => {
      explorer.update(1 / RUN_SPEED, { dir, run: true });
      expect(canStand(explorer.area, explorer.player.x, explorer.player.y)).toBe(true);
    };
    for (let i = 0; i < TILE && explorer.area === indoor; i++) move('down');
    expect(explorer.player).toEqual(positionAt(exit.to));
    for (let i = 0; i < 2 * TILE && explorer.area === outdoor; i++) move('up');
    expect(explorer.player).toEqual(positionAt(outdoor.def.portals[0].to));
    expect(events.map(event => event.type)).toEqual(['portal', 'area-enter', 'portal', 'area-enter']);
  });
  it('checks corner correction with the feet hitbox at every movement step', () => {
    const world = indoorWorld(), area = world.areas.get('test')!;
    area.ground[2 * area.width + 3] = T.WALL;
    area.solid[2 * area.width + 3] = 1;
    const game = new Game(world);
    game.player = { areaId: 'test', x: 46, y: 74, facing: 'up' };
    for (let i = 0; i < 30; i++) {
      move(game, 'up', 1);
      expect(canStand(area, game.player.x, game.player.y)).toBe(true);
    }
    expect(game.player.x).toBeLessThan(46);
    expect(game.player.y).toBeLessThan(56);
  });

  it.each(['left', 'right', 'down'] as const)('keeps the %s feet boundary', dir => {
    const game = new Game(indoorWorld());
    for (let i = 0; i < 200; i++) {
      move(game, dir, 1);
      expect(canStand(game.area, game.player.x, game.player.y)).toBe(true);
    }
    if (dir === 'left') expect(game.player.x).toBe(TILE + HITBOX.halfW);
    if (dir === 'right') expect(game.player.x).toBe(7 * TILE - HITBOX.halfW);
    if (dir === 'down') expect(game.player.y).toBe(7 * TILE);
    const stopped = { ...game.player };
    move(game, dir, 10);
    expect(game.player).toEqual(stopped);
  });

  it('allows continuous horizontal travel along the nearest north-wall boundary', () => {
    const game = new Game(indoorWorld());
    game.player = { areaId: 'test', x: 40, y: 24, facing: 'right' };
    move(game, 'right', 40);
    expect(game.player).toMatchObject({ x: 80, y: 24 });
    expect(canStand(game.area, 80, 24)).toBe(true);
    expect(canStand(game.area, 80, 23)).toBe(false);
  });

  it('keeps outdoor movement on the same feet collision contract', () => {
    const world = indoorWorld(), area = world.areas.get('test')!;
    area.def.kind = 'outdoor';
    const game = new Game(world);
    move(game, 'up', 100);
    expect(game.player.y).toBe(TILE + HITBOX.h);
    expect(canStand(area, game.player.x, game.player.y)).toBe(true);
    expect(canStand(area, game.player.x, game.player.y - 1)).toBe(false);
  });

  it.each([
    ['home-family-interior', 40, 30, 'right'],
    ['home-family-interior', 56, 24, 'down'],
    ['home-family-2f', 120, 30, 'left'],
    ['school-classroom-interior', 136, 30, 'up'],
  ] as const)('resumes an old wall-side save in %s without moving or losing saved state', async (areaId, x, y, facing) => {
    const { buildWorld } = await import('../src/world');
    const world = buildWorld(), baseline = new Game(world);
    baseline.assets.changeMoney(123);
    const save = { ...baseline.serialize(), areaId, x, y, facing, story: { phase: 'errands' } };
    const original = structuredClone(save), game = new Game(world, { save });
    expect(game.player).toEqual({ areaId, x, y, facing });
    expect(canStand(game.area, x, y)).toBe(true);
    expect(parseSave(save, world)?.story).toEqual(save.story);
    expect(game.serialize().assets).toEqual(save.assets);
    expect(game.serialize().appearance).toEqual(save.appearance);
    expect(game.serialize().phone).toEqual(save.phone);
    expect(save).toEqual(original);
    move(game, 'down', 1);
    expect(canStand(game.area, game.player.x, game.player.y)).toBe(true);
    expect(game.player.y).toBe(y + 1);
  });

  it('keeps a valid fractional save at exactly the same position', () => {
    const world = indoorWorld(), save = { ...new Game(world).serialize(), x: 56.25, y: 24.75, facing: 'left' as const };
    expect(new Game(world, { save }).player).toEqual({ areaId: 'test', x: save.x, y: save.y, facing: save.facing });
  });

  it.each(['constructor', 'assignment', 'reset', 'warp', 'train'] as const)('preserves the feet-valid wall-side position for %s placement', route => {
    const world = indoorWorld(), start = { ...world.start, y: 1, facing: 'left' as const };
    const game = new Game(world, { start }), events: MapEvent[] = [];
    game.on(e => events.push(e));
    if (route !== 'constructor') game.player = { areaId: 'test', x: 56, y: 78, facing: 'down' };
    if (route === 'assignment') game.player = { areaId: 'test', x: 56, y: 30, facing: 'left' };
    if (route === 'reset') game.reset();
    if (route === 'warp') expect(game.warp(start)).toBe(true);
    if (route === 'train') expect(game.arriveByTrain(start)).toBe(true);
    expect(game.player).toEqual({ areaId: 'test', x: 56, y: 30, facing: 'left' });
    expect(canStand(game.area, game.player.x, game.player.y)).toBe(true);
    expect(events).toEqual(['reset', 'warp', 'train'].includes(route) ? [{ type: 'area-enter', areaId: 'test' }] : []);
  });

  it.each(['warp', 'train'] as const)('rejects a solid-footprint %s arrival without changing position or saved state', route => {
    const game = new Game(indoorWorld()), before = game.serialize(), events: MapEvent[] = [];
    game.on(e => events.push(e));
    const blocked = { areaId: 'test', x: 0, y: 0, facing: 'up' as const };
    expect(route === 'warp' ? game.warp(blocked) : game.arriveByTrain(blocked)).toBe(false);
    expect(game.serialize()).toEqual(before);
    expect(events).toEqual([]);
  });

  it('enters a tight but feet-valid portal arrival before notifying listeners, preserving event order', () => {
    const world = smallWorld(), room = indoorWorld().areas.get('test')!;
    room.def.id = 'room'; world.areas.set('room', room);
    // A furniture barrier below the arrival no longer forces a visual-overlap detour.
    for (let x = 1; x <= 6; x++) room.solid[2 * room.width + x] = 1;
    world.areas.get('test')!.portalAt.set(3 * 8 + 3, { id: 'door', from: { x: 3, y: 3 },
      to: { areaId: 'room', x: 3, y: 1, facing: 'left' } });
    const game = new Game(world), events: MapEvent[] = [];
    game.on(e => {
      expect(game.player).toEqual({ areaId: 'room', x: 56, y: 30, facing: 'left' });
      expect(canStand(game.area, game.player.x, game.player.y)).toBe(true);
      events.push(e);
    });
    for (let i = 0; i < 20 && game.player.areaId === 'test'; i++) move(game, 'right', 1);
    expect(events.map(e => e.type)).toEqual(['portal', 'area-enter']);
    const blocked = new Game(world, { portalGuard: () => false }), blockedEvents: MapEvent[] = [];
    blocked.on(e => blockedEvents.push(e));
    move(blocked, 'right', 20);
    expect(blocked.player.areaId).toBe('test');
    expect(canStand(blocked.area, blocked.player.x, blocked.player.y)).toBe(true);
    expect(blockedEvents.map(e => e.type)).toEqual(['portal-blocked']);
  });
});

describe('DOM-independent game engine', () => {
  it('walks and runs at the contracted speeds, with fractional pixels', () => {
    const game = new Game(smallWorld());
    const start = game.player.x;
    game.update(0.125, { dir: 'right', run: false });
    expect(game.player.x).toBe(start + WALK_SPEED * 0.125);
    game.update(0.125, { dir: 'right', run: true });
    expect(game.player.x).toBe(start + (WALK_SPEED + RUN_SPEED) * 0.125);
    expect(game.moving).toBe(true);
    expect(game.walkTime).toBeCloseTo(0.25);
    game.update(1, { dir: null, run: false });
    expect(game.moving).toBe(false);
  });

  it('cannot enter a wall when movement is held, even across a long update', () => {
    const game = new Game(smallWorld());
    move(game, 'right', 300);
    expect(game.player.x + HITBOX.halfW).toBe(5 * TILE);
    const stopped = { ...game.player };
    game.update(3, { dir: 'right', run: true });
    expect(game.player).toEqual(stopped);
    expect(game.moving).toBe(false);
  });

  it.each(['up', 'down', 'left', 'right'] as const)('stops at the %s edge and emits once while held', dir => {
    const world = smallWorld();
    world.areas.get('test')!.solid.fill(0);
    const game = new Game(world);
    const events: MapEvent[] = [];
    const unsubscribe = game.on(e => events.push(e));
    move(game, dir, 300);
    const stopped = { ...game.player };
    move(game, dir, 100);
    expect(game.player).toEqual(stopped);
    expect(events).toEqual([{ type: 'edge', areaId: 'test', side: dir }]);
    expect(game.player.x).toBeGreaterThanOrEqual(HITBOX.halfW);
    expect(game.player.x).toBeLessThanOrEqual(8 * TILE - HITBOX.halfW);
    expect(game.player.y).toBeGreaterThanOrEqual(HITBOX.h);
    expect(game.player.y).toBeLessThanOrEqual(8 * TILE);
    unsubscribe();
    game.reset();
    expect(events).toHaveLength(1);
  });

  it('corrects a small corner overlap without entering the obstacle', () => {
    const world = smallWorld();
    const area = world.areas.get('test')!;
    area.solid.fill(0);
    area.solid[2 * area.width + 3] = 1;
    const game = new Game(world);
    game.player = { areaId: 'test', x: 46, y: 56, facing: 'up' };
    move(game, 'up', 2);
    expect(game.player.x + HITBOX.halfW).toBeLessThanOrEqual(3 * TILE);
    expect(game.player.y).toBe(54);
    expect(parseSave(game.serialize(), world)).not.toBeNull();
  });

  it('stops the current movement at a portal and notifies in order', () => {
    const world = smallWorld();
    const source = world.areas.get('test')!;
    const portal: PortalDef = { id: 'door', from: { x: 3, y: 3 },
      to: { areaId: 'room', x: 1, y: 1, facing: 'down' }, facilityId: 'home' };
    source.portalAt.set(3 * source.width + 3, portal);
    const room: AreaRuntime = { ...source, def: { ...source.def, id: 'room', portals: [] },
      solid: new Uint8Array(64), portalAt: new Map(), interactionAt: new Map(), interactions: [] };
    world.areas.set('room', room);
    const sinkEvents: MapEvent[] = [];
    const game = new Game(world, { sink: { onMapEvent: e => { sinkEvents.push(e); } } });
    const events: MapEvent[] = [];
    game.on(e => events.push(e));
    game.update(1, { dir: 'right', run: true });
    expect(game.player).toEqual({ areaId: 'room', ...feetAtTile(1, 1), facing: 'down' });
    expect(events).toEqual([
      { type: 'portal', portalId: 'door', fromAreaId: 'test', toAreaId: 'room', facilityId: 'home' },
      { type: 'area-enter', areaId: 'room' },
    ]);
    expect(sinkEvents).toEqual(events);
  });

  it('notifies and opens NPC dialog, blocks movement, advances and closes it', () => {
    const game = new Game(smallWorld());
    const events: MapEvent[] = [];
    game.on(e => events.push(e));
    expect(game.facingInteraction()?.id).toBe('friend');
    game.action();
    expect(events).toEqual([{ type: 'interact', areaId: 'test', interactionId: 'friend', eventKey: 'test.friend' }]);
    expect(game.dialog).toEqual({ speaker: 'ともだち', lines: ['こんにちは。', 'またあそぼうね。'], index: 0 });
    const before = { ...game.player };
    move(game, 'right', 32);
    expect(game.player).toEqual(before);
    expect(game.moving).toBe(false);
    game.action();
    expect(game.dialog?.index).toBe(1);
    game.action();
    expect(game.dialog).toBeNull();
    move(game, 'right', 1);
    expect(game.player.x).toBe(before.x + 1);
  });

  it('uses sink dialog and supports an empty response to suppress default dialog', () => {
    const world = smallWorld();
    const game = new Game(world, { sink: { onMapEvent: () => ({ speaker: 'イベント', lines: ['べつのはなし。'] }) } });
    game.action();
    expect(game.dialog).toEqual({ speaker: 'イベント', lines: ['べつのはなし。'], index: 0 });
    const silent = new Game(world, { sink: { onMapEvent: () => ({ lines: [] }) } });
    silent.action();
    expect(silent.dialog).toBeNull();
  });

  it('serializes and restores exact pixel position and facing; reset returns to start', () => {
    const world = smallWorld();
    const game = new Game(world);
    game.update(0.1, { dir: 'right', run: false });
    const save = JSON.parse(JSON.stringify(game.serialize()));
    const restored = new Game(world, { save });
    expect(restored.player).toEqual(game.player);
    expect(restored.serialize()).toEqual(save);
    restored.reset();
    expect(restored.player).toEqual({ areaId: world.start.areaId, ...feetAtTile(world.start.x, world.start.y), facing: world.start.facing });
    expect(restored.dialog).toBeNull();
    expect(restored.walkTime).toBe(0);
    expect(new Game(world, { save: { v: 99 } }).player).toEqual(restored.player);
  });

  it('rejects unsupported saves and repairs unknown areas, solid tiles and partial hitbox overlap', () => {
    const world = smallWorld();
    const valid = new Game(world).serialize();
    const invalid: unknown[] = [null, undefined, [], 'save', {}, { ...valid, v: 2 }, { ...valid, variantId: 'unknown' }];
    for (const value of invalid) expect(parseSave(value, world), JSON.stringify(value)).toBeNull();
    const damagedPosition: unknown[] = [{ ...valid, areaId: 'missing' },
      { ...valid, facing: 'north' }, { ...valid, x: '40' }, { ...valid, x: NaN },
      { ...valid, y: Infinity }, { ...valid, x: -1 }, { ...valid, y: -1 },
      { ...valid, y: 8 * TILE + 1 }, { ...valid, x: 8 * TILE },
      { ...valid, ...feetAtTile(5, 3) }, { ...valid, x: 5 * TILE - 4 },
      { ...valid, x: 0 }, { ...valid, y: 0 }];
    for (const value of damagedPosition) expect(parseSave(value, world), JSON.stringify(value)).toEqual(valid);
    expect(parseSave(valid, world)).toEqual(valid);
  });

  it('ignores invalid time deltas', () => {
    const game = new Game(smallWorld());
    const before = game.serialize();
    for (const dt of [NaN, Infinity, -1, 0]) game.update(dt, { dir: 'right', run: true });
    expect(game.serialize()).toEqual(before);
  });

  it('applies appearance changes without emitting map events or sharing caller objects', () => {
    const game = new Game(smallWorld());
    const events: MapEvent[] = [];
    game.on(e => events.push(e));
    expect(game.appearance).toEqual(DEFAULT_APPEARANCE);
    const changed = { ...DEFAULT_APPEARANCE, hairStyle: 'bob', outfitColor: 'red' };
    game.setAppearance(changed);
    expect(game.appearance).toEqual(changed);
    changed.hairStyle = 'tied';
    expect(game.appearance.hairStyle).toBe('bob');
    game.setAppearance({ ...changed, hairColor: 'unknown' });
    expect(game.appearance).toEqual({ ...changed, hairColor: DEFAULT_APPEARANCE.hairColor });
    expect(events).toEqual([]);
  });

  it('restores appearance, repairs partial damage, and accepts v1 saves without appearance', () => {
    const world = smallWorld();
    const game = new Game(world);
    game.setAppearance({ ...DEFAULT_APPEARANCE, silhouette: 'type-b', hairColor: 'black', outfit: 'overalls' });
    const saved = game.serialize();
    const restored = new Game(world, { save: JSON.parse(JSON.stringify(saved)) });
    expect(restored.appearance).toEqual(game.appearance);
    const damaged = { ...saved, appearance: { ...saved.appearance, hairStyle: 'unknown', outfitColor: null } };
    const repaired = new Game(world, { save: damaged });
    expect(repaired.player).toEqual(game.player);
    expect(repaired.appearance).toEqual(game.appearance);
    const { appearance: _oldAppearance, ...oldSave } = saved;
    expect(parseSave(oldSave, world)).not.toBeNull();
    expect(new Game(world, { save: oldSave }).appearance).toEqual(DEFAULT_APPEARANCE);
    saved.appearance!.hairColor = 'gold';
    expect(game.appearance.hairColor).toBe('black');
  });

  it('keeps appearance through reset and does not affect movement, collision or notification', () => {
    const world = smallWorld();
    const original = new Game(world);
    const changed = new Game(world);
    const appearance: PlayerAppearance = { silhouette: 'type-b', hairStyle: 'tied', hairColor: 'gold', outfit: 'shirt', outfitColor: 'purple' };
    changed.setAppearance(appearance);
    const originalEvents: MapEvent[] = [], changedEvents: MapEvent[] = [];
    original.on(e => originalEvents.push(e));
    changed.on(e => changedEvents.push(e));
    for (const game of [original, changed]) {
      move(game, 'right', 300);
      move(game, 'down', 300);
      game.reset();
      game.action();
    }
    expect(changed.player).toEqual(original.player);
    expect(changed.dialog).toEqual(original.dialog);
    expect(changedEvents).toEqual(originalEvents);
    expect(changed.appearance).toEqual(appearance);
  });

  it.each([1 / 240, 1 / 60, 1 / 30, 0.05])('keeps walk/run distance proportional to elapsed time at dt=%s', dt => {
    for (const run of [false, true]) {
      const world = smallWorld();
      const area = world.areas.get('test')!;
      area.width = area.def.width = 40;
      area.solid = new Uint8Array(40 * area.height);
      const game = new Game(world);
      const startX = game.player.x;
      let elapsed = 0;
      while (elapsed < 1 - 1e-10) {
        const step = Math.min(dt, 1 - elapsed);
        game.update(step, { dir: 'right', run });
        elapsed += step;
      }
      expect(game.player.x - startX).toBeCloseTo(run ? RUN_SPEED : WALK_SPEED, 8);
    }
  });

  it.each([1 / 240, 1 / 60, 1 / 30, 0.05, 1])('cannot skip walls or narrow entrances at dt=%s', dt => {
    for (const run of [false, true]) {
      const world = smallWorld();
      const game = new Game(world);
      for (let time = 0; time < 2; time += dt) game.update(dt, { dir: 'right', run });
      expect(game.player.x + HITBOX.halfW).toBeLessThanOrEqual(5 * TILE);
      expect(parseSave(game.serialize(), world)).not.toBeNull();
      const portal: PortalDef = { id: 'narrow-door', from: { x: 3, y: 3 },
        to: { areaId: 'test', x: 1, y: 6, facing: 'down' } };
      game.area.portalAt.set(3 * game.area.width + 3, portal);
      game.reset();
      const events: MapEvent[] = [];
      game.on(e => events.push(e));
      for (let time = 0; time < 1 && !events.some(e => e.type === 'portal'); time += dt) {
        game.update(dt, { dir: 'right', run });
      }
      expect(game.player).toEqual({ areaId: 'test', ...feetAtTile(1, 6), facing: 'down' });
      expect(events.map(e => e.type)).toEqual(['portal', 'area-enter']);
    }
  });

  it('keeps the hitbox outside a corner and the authored river bank at dt=0.05', async () => {
    const world = smallWorld();
    const area = world.areas.get('test')!;
    area.solid.fill(0);
    area.solid[2 * area.width + 3] = 1;
    const game = new Game(world);
    game.player = { areaId: 'test', x: 46, y: 56, facing: 'up' };
    for (let i = 0; i < 20; i++) game.update(0.05, { dir: 'up', run: true });
    expect(parseSave(game.serialize(), world)).not.toBeNull();
    const { buildWorld } = await import('../src/world');
    const { T } = await import('../src/world/tiles');
    const town = buildWorld();
    const riverGame = new Game(town);
    const a = riverGame.area;
    let bank: { x: number; y: number } | undefined;
    for (let y = 1; y < a.height - 1 && !bank; y++) for (let x = 1; x < a.width - 1; x++) {
      if (a.ground[y * a.width + x] === T.BANK && !a.solid[y * a.width + x - 1] &&
          a.solid[(y - 1) * a.width + x] && a.solid[(y + 1) * a.width + x]) {
        bank = { x, y }; break;
      }
    }
    expect(bank).toBeDefined();
    riverGame.player = { areaId: 'town-main', ...feetAtTile(bank!.x - 1, bank!.y), facing: 'right' };
    expect(parseSave(riverGame.serialize(), town)).not.toBeNull();
    for (let i = 0; i < 100; i++) riverGame.update(0.05, { dir: 'right', run: true });
    expect(riverGame.player.x + HITBOX.halfW).toBeLessThanOrEqual(bank!.x * TILE);
    expect(parseSave(riverGame.serialize(), town)).not.toBeNull();
  });

  it('continues the remaining fixed substeps after entering a portal in one rendered frame', async () => {
    const { buildWorld } = await import('../src/world');
    const game = new Game(buildWorld());
    const events: MapEvent[] = [];
    game.on(e => events.push(e));
    for (let step = 0; step < 30; step++) game.update(1 / 120, { dir: 'up', run: false });
    expect(game.player.areaId).toBe('home-family-interior');
    expect(game.player.facing).toBe('up');
    expect(game.player.y).toBeLessThan(feetAtTile(7, 10).y);
    expect(game.player.y).toBeGreaterThan(feetAtTile(7, 9).y);
    expect(events.map(e => e.type)).toEqual(['portal', 'area-enter']);
    expect(parseSave(game.serialize(), game.world)).not.toBeNull();
  });

  it('keeps edge notification and dialog pause stable across multiple substeps per frame', () => {
    const world = smallWorld();
    const game = new Game(world);
    game.action();
    const before = { ...game.player };
    for (let step = 0; step < 30; step++) game.update(1 / 120, { dir: 'left', run: true });
    expect(game.player).toEqual(before);
    game.action(); game.action();
    const events: MapEvent[] = [];
    game.on(e => events.push(e));
    for (let frame = 0; frame < 20; frame++) {
      for (let step = 0; step < 30; step++) game.update(1 / 120, { dir: 'left', run: true });
    }
    expect(game.player.x).toBeGreaterThanOrEqual(HITBOX.halfW);
    expect(game.player.x).toBeLessThan(HITBOX.halfW + 1);
    expect(events).toEqual([{ type: 'edge', areaId: 'test', side: 'left' }]);
  });
});

describe('real childhood world movement', () => {
  it.each(['schoolGate', 'stationFront', 'parkPlaza'] as const)('walks the BFS path from home to %s through Game.update', async name => {
    const { buildWorld, findPath, LANDMARKS } = await import('../src/world');
    const world = buildWorld();
    const game = new Game(world);
    const path = findPath(game.area, LANDMARKS.homeFront, LANDMARKS[name]);
    expect(path).not.toBeNull();
    for (const next of path!) {
      const destination = feetAtTile(next.x, next.y);
      const dx = destination.x - game.player.x;
      const dy = destination.y - game.player.y;
      if (dx) move(game, dx > 0 ? 'right' : 'left', Math.abs(dx));
      if (dy) move(game, dy > 0 ? 'down' : 'up', Math.abs(dy));
      expect(game.player.areaId).toBe('town-main');
      expect({ x: game.player.x, y: game.player.y }).toEqual(destination);
    }
    expect(game.player).toMatchObject({ areaId: 'town-main', ...feetAtTile(LANDMARKS[name].x, LANDMARKS[name].y) });
  });

  it.each([
    ['home-family-interior', 'homeFront'],
    ['school-corridor-1f', 'schoolDoorFront'],
    ['shop-konbini-interior', 'konbiniDoorFront'],
  ] as const)('enters and exits %s at the exact outdoor position facing down', async (interiorId, landmark) => {
    const { buildWorld, LANDMARKS } = await import('../src/world');
    const world = buildWorld();
    const point = LANDMARKS[landmark];
    const save: SaveData = { v: 1, variantId: world.variant.id, areaId: 'town-main', ...feetAtTile(point.x, point.y), facing: 'up' };
    const game = new Game(world, { save });
    const events: MapEvent[] = [];
    game.on(e => events.push(e));
    for (let i = 0; i < 32 && game.player.areaId === 'town-main'; i++) move(game, 'up', 1);
    expect(game.player.areaId).toBe(interiorId);
    expect(game.player.facing).toBe('up');
    expect(events.map(e => e.type)).toEqual(['portal', 'area-enter']);
    const exit = game.area.def.portals.find((p: PortalDef) => p.to.areaId === 'town-main')!;
    // The authored entrance spawns immediately north of the exit mat.
    expect(Math.floor(game.player.x / TILE)).toBeGreaterThanOrEqual(exit.from.x);
    expect(Math.floor(game.player.x / TILE)).toBeLessThan(exit.from.x + (exit.from.w ?? 1));
    for (let i = 0; i < 48 && game.player.areaId === interiorId; i++) move(game, 'down', 1);
    expect(game.player).toEqual({ areaId: 'town-main', ...feetAtTile(point.x, point.y), facing: 'down' });
    expect(events.map(e => e.type)).toEqual(['portal', 'area-enter', 'portal', 'area-enter']);
    game.update(0.05, { dir: null, run: false });
    expect(game.player.areaId).toBe('town-main');
  });
});
