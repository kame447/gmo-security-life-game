import { CHUNK_PX, CHUNK_TILES, TILE, chunkId, feetAtTile, hash2, type Facing } from '../core/coords';
import { objectGroundFootprint } from '../core/object-geometry';
import { projectWorld, unprojectWorld, type WorldProjection } from '../core/projection';
import type { PlayerAppearance } from '../core/appearance';
import type { AreaRuntime } from '../world';
import { T } from '../world/tiles';
import type { AmbientLife } from '../world/ambient-life';
import { drawTrainFrame, townTrainPaints } from '../town-train/render';
import { stationScene } from '../town-train/station-scene';
import { stationTrackRow, trainHeading } from '../town-train/station-scene';
import { TRAIN_HEIGHT_PX, TRAIN_LENGTH_PX, trainSprite } from '../town-train/car';
import { crossingState, getCrossings, type CrossingState } from '../town-train/crossings';
import { drawCrossingGate, drawCrossingStopLines } from '../town-train/crossing-render';
import { makeCanvas, R, type C2D } from './draw';
import { drawGroundTile, drawInteriorEntrance } from './ground';
import { characterSprite, facadeDoor, objectSprite, playerSprite, type Sprite } from './sprites';
import { PLAYER_H, RUN_CYCLE } from './player-sprite';
import { IndoorOcclusion } from './indoor-occlusion';
import { drawSurfaceTile, SURFACES } from './surfaces';
import { IsometricRenderer } from './isometric';
import { drawSnow, type Season } from './season';

const CACHE_LIMIT = 24;
interface Chunk { canvas: HTMLCanvasElement; water: { x: number; y: number; phase: number }[] }
interface Item { sprite: Sprite; x: number; y: number; depth: number; decal: boolean; character: boolean; seen: number; actorId?: string; paint?: (c: C2D) => void }
interface Marker { x: number; y: number; feetX: number; feetY: number; actorId: string }
interface AreaIndex { buckets: Map<string, Item[]>; markers: Marker[]; occlusion?: IndoorOcclusion; objects: AreaRuntime['objects']; interactions: AreaRuntime['interactions']; ground: AreaRuntime['ground'] }
export interface RenderCamera {
  /** Area pixels at the center of the canvas; zoom is an integer in physical pixels. */
  centerX: number;
  centerY: number;
  zoom: number;
}
/** Temporary actors move through the ordinary map and share its depth ordering. */
export interface ScriptedMapActor {
  id: string;
  sprite: string;
  x: number;
  y: number;
  facing: Facing;
  moving: boolean;
  walkTime: number;
  seated?: boolean;
}
/** 描画に必要な読み取り専用の状態。ゲーム本体（session/）には依存しない。 */
export interface RenderView {
  readonly area: AreaRuntime;
  readonly player: { readonly x: number; readonly y: number; readonly facing: Facing };
  readonly appearance: PlayerAppearance;
  readonly moving: boolean;
  readonly walkTime: number;
  readonly running?: boolean;
  readonly riding?: boolean;
  readonly seated?: boolean;
  readonly ambientLife?: AmbientLife;
  /** While a dialog is open, interaction markers are hidden. */
  readonly dialog: object | null;
  readonly camera?: RenderCamera;
  readonly hidePlayer?: boolean;
  readonly instant?: boolean;
  /** Map editors may request an orthographic plan; gameplay shares one indoor/outdoor projection. */
  readonly projection?: WorldProjection;
  readonly facingVector?: { readonly x: number; readonly y: number };
  /** Actual displacement after sliding along walls; interaction facing remains independent. */
  readonly visualFacingVector?: { readonly x: number; readonly y: number };
  readonly scriptedActors?: readonly ScriptedMapActor[];
  /** Hide authored actors while the choreography supplies their moving versions. */
  readonly hiddenActorIds?: ReadonlySet<string>;
}
export interface RenderTimings {
  totalMs: number; clearMs: number; groundMs: number; bakeMs: number;
  gatherMs: number; sortMs: number; spritesMs: number; waterMs: number; markersMs: number; fadeMs: number;
}

/** Static terrain is baked lazily; only the visible sprite buckets are visited each frame. */
export class Renderer {
  private readonly c: C2D;
  private readonly isometric: IsometricRenderer;
  private readonly chunks = new Map<string, Chunk>();
  private chunkCacheLimit = CACHE_LIMIT;
  private indices = new WeakMap<AreaRuntime, AreaIndex>();
  private activeArea?: AreaRuntime;
  private fadeStartedAt: number | null = null;
  /** 人生の段階 id。主人公が年を取った見た目にするかの切り替えに使う（render/player-sprite.ts）。 */
  private stageId?: string;
  get lifeStage(): string | undefined { return this.stageId; }
  set lifeStage(value: string | undefined) {
    if (value === this.stageId) return;
    this.stageId = value;
    this.indices = new WeakMap<AreaRuntime, AreaIndex>();
  }
  /** 物語の季節。木の色を変える（render/season.ts）。 */
  set season(value: Season | undefined) { this.currentSeason = value; this.isometric.setSeason(value); }
  private currentSeason?: Season;
  private tick = 0;
  private zoom = 1;
  private viewW = 1;
  private viewH = 1;
  private cssW = 1;
  private cssH = 1;
  private lastProjection?: { camX: number; camY: number; xScale: number; yScale: number; kind: WorldProjection };
  private readonly decals: Item[] = [];
  private readonly sorted: Item[] = [];
  private readonly visibleChunks: Chunk[] = [];
  /** Opt in only while profiling; ordinary draws never call performance.now(). */
  measureTimings = false;
  private readonly timings: RenderTimings = { totalMs: 0, clearMs: 0, groundMs: 0, bakeMs: 0, gatherMs: 0, sortMs: 0, spritesMs: 0, waterMs: 0, markersMs: 0, fadeMs: 0 };
  readonly stats = { projection: 'orthographic' as WorldProjection, chunksCached: 0, chunksDrawn: 0, spritesDrawn: 0, zoom: 1, viewW: 1, viewH: 1, indoor: false, fading: false, camX: 0, camY: 0, chunksBakedThisFrame: 0, timings: null as RenderTimings | null,
    /** この1フレームに描いた列車（足元の y を含む箱）。E2E が線路の上にあることを確かめる。 */
    trains: [] as { x: number; y: number; w: number; h: number; areaId: string; heading: string; doorOpen: number; direction?: string }[],
    crossings: [] as { id: string; left: number; right: number; northWaitY: number; southWaitY: number; northGateY: number; southGateY: number; time: number; state: CrossingState }[] };

  constructor(private readonly canvas: HTMLCanvasElement) {
    const c = canvas.getContext('2d');
    if (!c) throw new Error('Canvas 2D is unavailable');
    this.c = c;
    this.isometric = new IsometricRenderer(canvas, c);
    this.resize(canvas.clientWidth || 640, canvas.clientHeight || 480, 1);
  }

  /** Prepare the next room in short slices without drawing it or changing the camera. */
  prepare(area: AreaRuntime, budgetMs = 2): boolean {
    return this.isometric.prepare(area, this.stageId, budgetMs);
  }

  resize(cssW: number, cssH: number, dpr: number, tilesAcross = 26): void {
    const w = Math.max(1, Math.round(cssW));
    const h = Math.max(1, Math.round(cssH));
    const density = Number.isFinite(dpr) && dpr > 0 ? dpr : 1;
    this.cssW = w; this.cssH = h;
    this.canvas.width = Math.max(1, Math.round(w * density));
    this.canvas.height = Math.max(1, Math.round(h * density));
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
    this.canvas.style.imageRendering = 'pixelated';
    // Keep the scale an integer in physical pixels at the requested field of view.
    this.zoom = Math.max(1, Math.round(this.canvas.width / (tilesAcross * TILE)));
    // Cover the partial logical pixel at the right/bottom without introducing a
    // fractional camera coordinate or rescaling the backing canvas in CSS.
    this.viewW = Math.ceil(this.canvas.width / this.zoom);
    this.viewH = Math.ceil(this.canvas.height / this.zoom);
    this.c.imageSmoothingEnabled = false;
    Object.assign(this.stats, { zoom: this.zoom, viewW: this.viewW, viewH: this.viewH });
  }

  private ground(area: AreaRuntime, cx: number, cy: number): Chunk {
    const key = chunkId(area.def.id, cx, cy);
    const hit = this.chunks.get(key);
    if (hit) {
      this.chunks.delete(key);
      this.chunks.set(key, hit);
      return hit;
    }
    const bakeStart = this.measureTimings ? performance.now() : 0;
    this.stats.chunksBakedThisFrame++;
    const [canvas, c] = makeCanvas(CHUNK_PX, CHUNK_PX);
    const water: Chunk['water'] = [];
    const get = (tx: number, ty: number) => tx < 0 || ty < 0 || tx >= area.width || ty >= area.height ? T.VOID : area.ground[ty * area.width + tx];
    for (let ly = 0; ly < CHUNK_TILES; ly++) for (let lx = 0; lx < CHUNK_TILES; lx++) {
      const tx = cx * CHUNK_TILES + lx, ty = cy * CHUNK_TILES + ly;
      if (tx >= area.width || ty >= area.height) continue;
      const tile = get(tx, ty);
      if (area.def.kind === 'indoor' && tile === T.VOID) R(c, '#000000', lx * TILE, ly * TILE, TILE, TILE);
      else drawGroundTile(c, tile, lx * TILE, ly * TILE, tx, ty, (dx, dy) => get(tx + dx, ty + dy));
      if (area.def.surfaces) this.surface(c, area, tile, lx * TILE, ly * TILE, tx, ty);
      if (area.def.kind === 'indoor' && ty >= area.height - 2) drawInteriorEntrance(c, area, tx, ty, lx * TILE, ly * TILE);
      if (tile === T.WATER && hash2(tx, ty, 140) > 0.66) water.push({ x: tx * TILE + 3 + Math.floor(hash2(tx, ty, 141) * 9), y: ty * TILE + 4 + Math.floor(hash2(tx, ty, 142) * 8), phase: hash2(tx, ty, 143) * Math.PI * 2 });
    }
    const chunk = { canvas, water };
    this.chunks.set(key, chunk);
    if (this.chunks.size > this.chunkCacheLimit) {
      const oldest = this.chunks.keys().next().value;
      if (oldest !== undefined) this.chunks.delete(oldest);
    }
    if (this.measureTimings) this.timings.bakeMs += performance.now() - bakeStart;
    return chunk;
  }

  private surface(c: C2D, area: AreaRuntime, tile: number, px: number, py: number, tx: number, ty: number): void {
    const surfaces = area.def.surfaces;
    if (!surfaces || surfaces.cells.length !== area.width * area.height) return;
    const id = surfaces.palette[surfaces.cells[ty * area.width + tx] - 1];
    const surface = SURFACES.find(entry => entry.id === id);
    const floor = tile === T.FLOOR_WOOD || tile === T.FLOOR_TATAMI || tile === T.FLOOR_CLASS || tile === T.MAT;
    if (surface && (surface.kind === 'wall' ? tile === T.WALL : floor)) drawSurfaceTile(c, surface.id, px, py, tx, ty);
  }

  /** CSS coordinates relative to the canvas, using the last completed frame's camera. */
  screenToArea(cssX: number, cssY: number): { x: number; y: number } {
    const projection = this.lastProjection;
    if (!projection) throw new Error('Draw before converting screen coordinates');
    const x = projection.camX + cssX * projection.xScale, y = projection.camY + cssY * projection.yScale;
    return projection.kind === 'isometric' ? unprojectWorld(x, y) : { x, y };
  }

  /** Ground or elevated world point to CSS pixels, using exactly the displayed camera. */
  areaToScreen(x: number, y: number, z = 0): { x: number; y: number } {
    const projection = this.lastProjection;
    if (!projection) throw new Error('Draw before converting area coordinates');
    const point = projection.kind === 'isometric' ? projectWorld(x, y, z) : { x, y: y - z };
    return { x: (point.x - projection.camX) / projection.xScale, y: (point.y - projection.camY) / projection.yScale };
  }

  /** Read editor overrides once, keeping the gameplay projection available for the next frame. */
  private beginView(view: RenderView) {
    const { camera, hidePlayer, instant } = view;
    if (camera && (!Number.isFinite(camera.centerX) || !Number.isFinite(camera.centerY) ||
        !Number.isSafeInteger(camera.zoom) || camera.zoom < 1)) throw new RangeError('Invalid render camera');
    const previous = { zoom: this.zoom, viewW: this.viewW, viewH: this.viewH };
    if (camera) {
      this.zoom = camera.zoom;
      this.viewW = Math.ceil(this.canvas.width / camera.zoom);
      this.viewH = Math.ceil(this.canvas.height / camera.zoom);
    }
    return { camera, hidePlayer, instant, previous };
  }

  private index(area: AreaRuntime): AreaIndex {
    const existing = this.indices.get(area);
    if (existing && existing.objects === area.objects && existing.interactions === area.interactions && existing.ground === area.ground) return existing;
    const buckets = new Map<string, Item[]>();
    const insert = (sprite: Sprite, x: number, y: number, depth: number, decal: boolean, character = false, actorId?: string) => {
      const item: Item = { sprite, x: x + sprite.ox, y: y + sprite.oy, depth, decal, character, seen: -1, actorId };
      // Bucket by the rendered bounds, including a tree crown / roof above its footprint.
      const left = Math.floor(item.x / CHUNK_PX), right = Math.floor((item.x + sprite.canvas.width - 1) / CHUNK_PX);
      const top = Math.floor(item.y / CHUNK_PX), bottom = Math.floor((item.y + sprite.canvas.height - 1) / CHUNK_PX);
      for (let cy = top; cy <= bottom; cy++) for (let cx = left; cx <= right; cx++) {
        const key = `${cx},${cy}`;
        let list = buckets.get(key);
        if (!list) { list = []; buckets.set(key, list); }
        list.push(item);
      }
    };
    for (const o of area.objects) {
      const ground = objectGroundFootprint(o);
      // Sort at the wall's ground edge; the roof's projected area stays in the visual buckets above.
      insert(objectSprite(o, facadeDoor(area, o)), o.x * TILE, o.y * TILE,
        o.style === 'school-seat' ? o.y * TILE + 8 : (ground.y + ground.h) * TILE,
        o.layer === 'decal' && o.style !== 'school-seat');
    }
    for (const npc of area.interactions) {
      if (npc.kind !== 'npc') continue;
      const feet = feetAtTile(npc.x, npc.y);
      insert(characterSprite(npc.sprite ?? 'friend', npc.facing ?? 'down', 0, this.lifeStage), feet.x, feet.y, feet.y, false, true, npc.id);
    }
    const markers = area.interactions.map(interaction => {
      const feet = feetAtTile(interaction.x, interaction.y);
      const x = interaction.x * TILE + (interaction.w ?? 1) * TILE / 2;
      let y = interaction.y * TILE - 8;
      if (interaction.kind === 'npc') y = feet.y + characterSprite(interaction.sprite ?? 'friend', interaction.facing ?? 'down', 0, this.lifeStage).oy - 9;
      else {
        const object = area.objects.find(o => !(o.layer === 'decal' && !o.solid) && interaction.x >= o.x && interaction.x < o.x + o.w && interaction.y >= o.y && interaction.y < o.y + o.h);
        if (object) y = object.y * TILE + objectSprite(object).oy - 9;
      }
      return { x, y, feetX: x, feetY: (interaction.y + (interaction.h ?? 1)) * TILE - 2, actorId: interaction.id };
    });
    // Keep wall terrain in the tile chunks and draw wall decals from their
    // live sprite canvases. A second bake here would freeze late-loaded art.
    const occlusion = area.def.kind === 'indoor' ? new IndoorOcclusion(area) : undefined;
    const index = { buckets, markers, occlusion, objects: area.objects, interactions: area.interactions, ground: area.ground };
    this.indices.set(area, index);
    return index;
  }

  draw(game: RenderView, timeSec: number): void {
    const overrides = this.beginView(game);
    try {
    if (game.projection !== 'orthographic') {
      this.stats.timings = this.measureTimings ? this.timings : null;
      // A diamond is twice as wide as a logical tile. Show a neighborhood, while preserving integer device pixels.
      const zoom = overrides.camera?.zoom ?? Math.max(1, Math.round(this.zoom * 0.67));
      this.isometric.draw(game, timeSec, zoom, this.stats, this.lifeStage, overrides.camera);
      // 冬は、屋外で雪を降らせる（render/season.ts）。
      if (this.currentSeason === 'winter' && game.area.def.kind === 'outdoor') {
        this.c.setTransform(1, 0, 0, 1, 0, 0);
        drawSnow(this.c as CanvasRenderingContext2D, this.canvas.width, this.canvas.height, timeSec);
      }
      if (this.activeArea !== game.area) this.chunks.clear();
      this.activeArea = game.area;
      this.lastProjection = { camX: this.stats.camX, camY: this.stats.camY,
        xScale: this.canvas.width / this.cssW / zoom, yScale: this.canvas.height / this.cssH / zoom, kind: 'isometric' };
      return;
    }
    this.stats.projection = 'orthographic';
    this.isometric.leave();
    const profiling = this.measureTimings;
    let mark = profiling ? performance.now() : 0;
    const started = mark, timing = this.timings;
    this.stats.timings = profiling ? timing : null;
    if (profiling) {
      timing.bakeMs = 0;
      timing.spritesMs = 0;
    }
    const area = game.area;
    // Runtime ground is immutable. A different runtime with the same area id must not reuse its bake.
    if (this.activeArea !== area) {
      this.fadeStartedAt = this.activeArea ? timeSec : null;
      this.chunks.clear();
      this.activeArea = area;
    }
    const indoor = area.def.kind === 'indoor';
    if (overrides.instant) this.fadeStartedAt = null;
    this.stats.indoor = indoor;
    this.stats.chunksBakedThisFrame = 0;
    const mapW = area.width * TILE, mapH = area.height * TILE;
    // Share the player's rounding before subtracting an integer viewport anchor.
    // Rounding (p - view/2) separately makes odd viewport sizes wobble by 1px.
    const camera = (p: number, size: number, view: number, min = 0) => {
      if (size - min <= view) {
        const center = (size - view) / 2;
        return Math.min(min, indoor ? Math.floor(center) : Math.round(center));
      }
      return Math.max(min, Math.min(size - view, Math.round(p) - Math.floor(view / 2)));
    };
    // 駅の演出中は、実際の主人公の代わりに演出の人物を描き、カメラもその人物に追従する。状態が無ければ従来どおり。
    const scene = stationScene.get(area.def.id), actor = scene?.actor;
    const focus = actor ?? game.player;
    const index = this.index(area);
    // A room that fits with its headroom stays fixed. In a tighter viewport
    // the camera can reach both the north headroom and the south edge.
    const northLimit = 0 - (index.occlusion?.northOverhang ?? 0);
    // Culling covers partial pixels with ceil; edge clamping uses only complete pixels so exits stay visible.
    const cameraW = indoor ? Math.floor(this.canvas.width / this.zoom) : this.viewW;
    const cameraH = indoor ? Math.floor(this.canvas.height / this.zoom) : this.viewH;
    const camX = camera(focus.x, mapW, cameraW), camY = camera(focus.y - 8, mapH, cameraH, northLimit);
    const frameCamera = overrides.camera ? {
      camX: Math.round(overrides.camera.centerX) - Math.floor(this.viewW / 2),
      camY: Math.round(overrides.camera.centerY) - Math.floor(this.viewH / 2),
    } : { camX, camY };
    {
    const { camX, camY } = frameCamera;
    this.lastProjection = { camX, camY, kind: 'orthographic',
      xScale: this.canvas.width / this.cssW / this.zoom, yScale: this.canvas.height / this.cssH / this.zoom };
    Object.assign(this.stats, { zoom: this.zoom, viewW: this.viewW, viewH: this.viewH });
    this.stats.camX = camX;
    this.stats.camY = camY;
    const right = camX + this.viewW, bottom = camY + this.viewH;
    const c = this.c;
    c.setTransform(1, 0, 0, 1, 0, 0);
    R(c, indoor ? '#000000' : '#1b1922', 0, 0, this.canvas.width, this.canvas.height);
    c.setTransform(this.zoom, 0, 0, this.zoom, -camX * this.zoom, -camY * this.zoom);
    c.imageSmoothingEnabled = false;
    c.save();
    if (indoor) { c.beginPath(); c.rect(0, -PLAYER_H, mapW, mapH + PLAYER_H); c.clip(); }
    if (profiling) { const now = performance.now(); timing.clearMs = now - mark; mark = now; }
    const minCX = Math.floor(camX / CHUNK_PX), maxCX = Math.floor((right - 1) / CHUNK_PX);
    const minCY = Math.floor(camY / CHUNK_PX), maxCY = Math.floor((bottom - 1) / CHUNK_PX);
    const groundMinCX = Math.max(0, minCX), groundMaxCX = Math.min(Math.ceil(area.width / CHUNK_TILES) - 1, maxCX);
    const groundMinCY = Math.max(0, minCY), groundMaxCY = Math.min(Math.ceil(area.height / CHUNK_TILES) - 1, maxCY);
    // Whole-town views can need more than 24 chunks at once. Retain that visible
    // working set, then return to the ordinary LRU budget when the view shrinks.
    const visibleGroundCount = Math.max(0, groundMaxCX - groundMinCX + 1) * Math.max(0, groundMaxCY - groundMinCY + 1);
    this.chunkCacheLimit = Math.max(CACHE_LIMIT, visibleGroundCount);
    for (const key of this.chunks.keys()) {
      if (this.chunks.size <= this.chunkCacheLimit) break;
      this.chunks.delete(key);
    }
    this.stats.chunksDrawn = 0;
    this.stats.spritesDrawn = 0;
    this.visibleChunks.length = 0;
    for (let cy = groundMinCY; cy <= groundMaxCY; cy++) {
      for (let cx = groundMinCX; cx <= groundMaxCX; cx++) {
        const chunk = this.ground(area, cx, cy);
        c.drawImage(chunk.canvas, cx * CHUNK_PX, cy * CHUNK_PX);
        this.visibleChunks.push(chunk);
        this.stats.chunksDrawn++;
      }
    }
    this.stats.chunksCached = this.chunks.size;
    if (profiling) { const now = performance.now(); timing.groundMs = Math.max(0, now - mark - timing.bakeMs); mark = now; }
    this.tick++;
    this.decals.length = 0;
    this.sorted.length = 0;
    for (let cy = minCY; cy <= maxCY; cy++) for (let cx = minCX; cx <= maxCX; cx++) {
      const list = index.buckets.get(`${cx},${cy}`);
      if (!list) continue;
      for (const item of list) {
        if (item.actorId && game.hiddenActorIds?.has(item.actorId)) continue;
        if (item.seen === this.tick) continue;
        item.seen = this.tick;
        if (item.x >= right || item.y >= bottom || item.x + item.sprite.canvas.width <= camX || item.y + item.sprite.canvas.height <= camY) continue;
        (item.decal ? this.decals : this.sorted).push(item);
      }
    }
    if (profiling) { const now = performance.now(); timing.gatherMs = now - mark; mark = now; }
    const drawCharacter = (canvas: HTMLCanvasElement, x: number, y: number) => {
      if (index.occlusion) {
        c.save();
        c.clip(index.occlusion.characterClip);
        index.occlusion.clipLegs(c, x, y, canvas.width, canvas.height);
      }
      c.drawImage(canvas, x, y);
      if (index.occlusion) c.restore();
    };
    const drawItem = (item: Item) => {
      if (item.character) drawCharacter(item.sprite.canvas, item.x, item.y);
      else if (item.paint) item.paint(c);
      else c.drawImage(item.sprite.canvas, item.x, item.y);
      this.stats.spritesDrawn++;
    };
    for (const item of this.decals) drawItem(item);
    if (profiling) { const now = performance.now(); timing.spritesMs = now - mark; mark = now; }
    for (const chunk of this.visibleChunks) for (const point of chunk.water) {
      if (point.x < camX || point.x > right || point.y < camY || point.y > bottom) continue;
      const wave = Math.sin(timeSec * 2.1 + point.phase);
      if (wave < 0.2) continue;
      R(c, wave > 0.8 ? '#def3de' : '#9ad7df', point.x, point.y, wave > 0.8 ? 4 : 2, 1);
      if (wave > 0.92) R(c, '#def3de', point.x + 1, point.y - 1, 1, 3);
    }
    if (profiling) { const now = performance.now(); timing.waterMs = now - mark; mark = now; }
    this.stats.trains.length = 0;
    const pushTrain = (x: number, bottom: number, heading: 'left' | 'right', doorOpen: number, paint?: (c: C2D) => void, direction?: string) => {
      const y = bottom - TRAIN_HEIGHT_PX;
      if (x >= right || x + TRAIN_LENGTH_PX <= camX || y >= camY + this.viewH || bottom <= camY) return;
      this.stats.trains.push({ x, y, w: TRAIN_LENGTH_PX, h: TRAIN_HEIGHT_PX, areaId: area.def.id, heading, doorOpen, direction });
      const sprite: Sprite = { canvas: trainSprite(heading, doorOpen), ox: 0, oy: 0 };
      this.sorted.push({ sprite, x, y, depth: bottom, decal: false, character: false, seen: this.tick, paint });
    };
    if (!indoor) for (const t of townTrainPaints(area, timeSec)) {
      const frame = t.frame;
      pushTrain(Math.round(frame.x), Math.round(frame.footY), frame.heading, 0, ctx => drawTrainFrame(ctx as unknown as CanvasRenderingContext2D, frame, 0, t.layout), frame.direction);
    }
    for (const t of scene?.trains ?? []) {
      const row = stationTrackRow(area.def.id);
      if (row !== null) pushTrain(Math.round(t.x), (row + 1) * TILE, trainHeading(t), t.doorOpen);
    }
    this.stats.crossings.length = 0;
    const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    for (const crossing of getCrossings(area)) {
      const state = crossingState(area, crossing, timeSec);
      this.stats.crossings.push({ id: crossing.id, left: crossing.left, right: crossing.right,
        northWaitY: crossing.northWaitY, southWaitY: crossing.southWaitY,
        northGateY: crossing.northGateY, southGateY: crossing.southGateY, time: timeSec, state });
      if (crossing.right + 8 < camX || crossing.left - 8 > right) continue;
      drawCrossingStopLines(c, crossing);
      for (const south of [false, true]) {
        const depth = south ? crossing.southGateY : crossing.northGateY;
        if (depth < camY || depth - (crossing.right - crossing.left) / 2 - 20 > bottom) continue;
        // Dynamic paint uses the existing sorted-item path; the sprite is only a placeholder for this paint item.
        this.sorted.push({ sprite: { canvas: this.canvas, ox: 0, oy: 0 }, x: crossing.left, y: depth,
          depth, decal: false, character: false, seen: this.tick,
          paint: ctx => drawCrossingGate(ctx, crossing, state, timeSec, reduced, south) });
      }
    }
    // Route-based pedestrians participate in the same depth ordering as
    // buildings and the player, including when emerging from a doorway.
    for (const walker of game.ambientLife?.journeys.walkers ?? []) {
      if (!walker.visible) continue;
      const sprite = characterSprite(walker.sprite, walker.facing, walker.frame);
      const x = Math.round(walker.x) + sprite.ox, y = Math.round(walker.y) + sprite.oy;
      if (x >= right || y >= bottom || x + sprite.canvas.width <= camX || y + sprite.canvas.height <= camY) continue;
      this.sorted.push({ sprite, x, y, depth: walker.y, decal: false, character: true, seen: this.tick });
    }
    for (const actor of game.scriptedActors ?? []) {
      const frame = actor.moving ? (Math.floor(actor.walkTime / 0.15) % 2 + 1) as 1 | 2 : 0;
      const sprite = characterSprite(actor.seated ? `${actor.sprite}-seated` : actor.sprite, actor.facing, frame, this.lifeStage);
      const x = Math.round(actor.x) + sprite.ox, y = Math.round(actor.y) + sprite.oy;
      if (x >= right || y >= bottom || x + sprite.canvas.width <= camX || y + sprite.canvas.height <= camY) continue;
      this.sorted.push({ sprite, x, y, depth: actor.y, decal: false, character: true, seen: this.tick });
    }
    this.sorted.sort((a, b) => a.depth - b.depth || a.x - b.x);
    if (profiling) { const now = performance.now(); timing.sortMs = now - mark; mark = now; }
    const moving = actor ? actor.walking : game.moving;
    const running = !actor && !game.riding && !!game.running;
    const frame = !moving ? 0 : running ? RUN_CYCLE[Math.floor(game.walkTime / 0.09) % RUN_CYCLE.length]
      : (Math.floor((actor ? timeSec : game.walkTime) / 0.15) % 2 + 1) as 1 | 2;
    const player = playerSprite(game.appearance, actor ? actor.facing : game.player.facing, frame, game.riding, this.lifeStage, !actor && game.seated);
    const hidden = actor ? !actor.visible : false;
    let playerDrawn = false;
    const drawPlayer = () => {
      playerDrawn = true;
      if (overrides.hidePlayer || hidden) return;
      drawCharacter(player.canvas, Math.round(focus.x) + player.ox, Math.round(focus.y) + player.oy);
      this.stats.spritesDrawn++;
    };
    for (const item of this.sorted) {
      if (!playerDrawn && focus.y < item.depth) drawPlayer();
      drawItem(item);
    }
    if (!playerDrawn) drawPlayer();
    if (profiling) { const now = performance.now(); timing.spritesMs += now - mark; mark = now; }
    for (const portal of area.def.portals) {
      const x = portal.from.x * TILE + (portal.from.w ?? 1) * TILE / 2;
      const y = indoor ? portal.from.y * TILE + 10 : (portal.from.y + 1) * TILE + 3;
      if (x < camX - 8 || x > right + 8 || y < camY - 8 || y > bottom + 8) continue;
      // A tiny outlined upward arrow: entrance affordance also works without color.
      c.save(); c.translate(x, y); if (indoor) c.scale(1, -1);
      R(c, '#526d6a', -1, -1, 3, 2);
      R(c, '#526d6a', -3, 1, 7, 2);
      R(c, '#526d6a', -2, 3, 5, 3);
      R(c, '#fff1bf', 0, 0, 1, 2);
      R(c, '#fff1bf', -2, 2, 5, 1);
      R(c, '#fff1bf', -1, 3, 3, 2);
      c.restore();
    }
    if (!game.dialog) for (const marker of index.markers) {
      if (game.hiddenActorIds?.has(marker.actorId)) continue;
      if (Math.hypot(marker.feetX - game.player.x, marker.feetY - game.player.y) > 3 * TILE) continue;
      if (marker.x < camX - 6 || marker.x > right + 6 || marker.y < camY - 10 || marker.y > bottom) continue;
      R(c, '#526d6a', marker.x - 5, marker.y, 10, 7);
      R(c, '#fff1db', marker.x - 4, marker.y + 1, 8, 5);
      R(c, '#526d6a', marker.x - 2, marker.y + 7, 3, 2);
      R(c, '#fff1db', marker.x - 1, marker.y + 6, 1, 2);
      for (const dx of [-2, 0, 2]) R(c, '#526d6a', marker.x + dx, marker.y + 3, 1, 1);
    }
    if (profiling) { const now = performance.now(); timing.markersMs = now - mark; mark = now; }
    c.restore();
    c.setTransform(1, 0, 0, 1, 0, 0);
    if (stationScene.isFadeSuppressed()) this.fadeStartedAt = null;
    const fade = this.fadeStartedAt === null ? 0 : Math.max(0, Math.min(1, 1 - (timeSec - this.fadeStartedAt) / 0.2));
    this.stats.fading = fade > 0;
    if (fade > 0) R(c, `rgba(0,0,0,${fade})`, 0, 0, this.canvas.width, this.canvas.height);
    else this.fadeStartedAt = null;
    if (profiling) { const now = performance.now(); timing.fadeMs = now - mark; timing.totalMs = now - started; }
    }
    } finally {
      this.zoom = overrides.previous.zoom;
      this.viewW = overrides.previous.viewW;
      this.viewH = overrides.previous.viewH;
    }
  }
}
