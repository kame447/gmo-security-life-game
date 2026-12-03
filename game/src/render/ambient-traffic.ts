import { TILE } from '../core/coords';
import {
  AmbientLife, CAR_HEIGHT, CAR_WIDTH, DOG_LEAD, carOpacity, carTop, stopLine,
  type SignalPhase, type Walker,
} from '../world/ambient-life';
import type { AreaRuntime } from '../world/runtime';
import { RIDER_H } from './bicycle-sprite';
import { makeCanvas, R, type C2D } from './draw';
import { NPC_H } from './npc-sprite';
import type { Renderer, RenderView } from './renderer';
import { characterSprite, objectSprite, playerSprite, type Sprite } from './sprites';

// A compact car fits within one travel lane, even on the bridge. The window
// exposes the driver's hair, face, sleeve and steering wheel in either direction.
function carArt(direction: 1 | -1, braking: boolean): HTMLCanvasElement {
  const [canvas, c] = makeCanvas(CAR_WIDTH, CAR_HEIGHT);
  if (direction === -1) { c.translate(CAR_WIDTH, 0); c.scale(-1, 1); }
  const body = direction === 1 ? '#678f9c' : '#bd846a';
  const light = direction === 1 ? '#9bc0bf' : '#e7b299';
  R(c, '#343d47', 0, 5, 28, 5);
  R(c, '#343d47', 4, 9, 6, 3);
  R(c, '#343d47', 20, 9, 6, 3);
  R(c, '#343d47', 4, 3, 20, 5);
  R(c, '#343d47', 7, 0, 13, 4);
  R(c, light, 7, 1, 13, 3);
  R(c, body, 1, 5, 26, 4);
  R(c, '#355968', 6, 3, 15, 4);
  R(c, '#88aeba', 7, 3, 5, 2);
  R(c, '#b5d3d2', 19, 3, 2, 1);
  R(c, '#42404a', 14, 3, 4, 2);
  R(c, '#f4c496', 15, 4, 3, 2);
  R(c, '#ddd3a6', 14, 6, 4, 1);
  R(c, '#2c3843', 18, 5, 1, 2);
  R(c, '#819793', 12, 3, 1, 4);
  R(c, light, 1, 7, 26, 1);
  R(c, '#f8e6a7', 25, 5, 2, 2);
  R(c, braking ? '#ff744f' : '#a74a46', 1, 6, braking ? 3 : 2, 2);
  R(c, '#89979a', 6, 10, 2, 1);
  R(c, '#89979a', 22, 10, 2, 1);
  return canvas;
}

const LAMP_COLORS = { green: '#72e3b1', amber: '#ffe17f', red: '#ff856d' };
const SIGNAL_WIDTH = 17;
const SIGNAL_HEIGHT = 25;
const signalBase = (row: number) => (row + 1) * TILE - 3;
const SIGNALS = ['green', 'amber', 'red'] as const;
function signalArt(direction: 1 | -1, phase: SignalPhase): HTMLCanvasElement {
  const [canvas, c] = makeCanvas(SIGNAL_WIDTH, SIGNAL_HEIGHT);
  const pole = direction === 1 ? 3 : 11;
  R(c, '#767d78', pole - 1, 22, 6, 2);
  R(c, '#4e615f', pole, 6, 3, 17);
  R(c, '#9ba9a0', pole, 8, 1, 14);
  R(c, '#364747', 0, 1, 17, 7);
  R(c, '#889494', 1, 0, 15, 1);
  for (const [index, lamp] of SIGNALS.entries()) {
    const x = 2 + index * 5;
    R(c, '#222f36', x, 2, 3, 4);
    R(c, lamp === phase ? LAMP_COLORS[lamp] : '#61706c', x, 3, 3, 2);
  }
  return canvas;
}

const DOG = [
  '..o.......o...',
  '.oto.....oto..',
  '.otoooooottto.',
  '..ottltlttceto',
  '..otttttttltto',
  '...ottttttlooo',
  '....oloollo...',
];
const DOG_COLORS: Record<string, string> = { o: '#59402e', t: '#bb8150', l: '#eed0a0', c: '#477e82', e: '#382d29' };

function walkerArt(walker: Walker, direction: 1 | -1, frame: 0 | 1 | 2): Sprite {
  const person = characterSprite(walker.route.sprite, direction === 1 ? 'right' : 'left', frame);
  if (!walker.route.dog) return person;
  const [canvas, c] = makeCanvas(DOG_LEAD + 7 - person.ox, person.canvas.height);
  const foot = canvas.height;
  const dogX = DOG_LEAD - person.ox, dogY = foot - 9;
  const collar = dogX + direction * 3;
  // The clerk side sprite grips the leash at row 18. The collar is on the
  // fourth row of the dog's sprite, mirrored together with its head.
  const hand = direction === 1 ? 9 : 8;
  const handY = foot - 8, collarY = dogY + 3;
  for (let x = hand; x <= collar; x++) {
    R(c, '#52493c', x, handY + Math.round((collarY - handY) * (x - hand) / (collar - hand)), 1, 1);
  }
  c.drawImage(person.canvas, 0, 0);
  DOG.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const color = DOG_COLORS[row[x]];
      if (color) R(c, color, dogX + direction * (x - 7), dogY + y, 1, 1);
    }
  });
  const stride = frame === 1 ? 1 : frame === 2 ? -1 : 0;
  R(c, '#59402e', dogX + direction * (-4 + stride), foot - 2, 2, 2);
  R(c, '#eed0a0', dogX + direction * (2 - stride), foot - 2, 2, 2);
  return { canvas, ox: person.ox, oy: person.oy };
}

interface Stamp {
  image: HTMLCanvasElement;
  x: number;
  y: number;
  depth: number;
}

/** Lightweight world-space paint pass for the main playfield. */
export class AmbientTraffic {
  private readonly c: C2D;
  private area?: AreaRuntime;
  private life?: AmbientLife;
  private scratch?: [HTMLCanvasElement, C2D];
  private lineArt?: HTMLCanvasElement;
  private readonly foreground: Stamp[] = [];
  private player?: Stamp;
  private readonly roadArt = new Map<1 | -1, {
    driving: HTMLCanvasElement; braking: HTMLCanvasElement; signals: Record<SignalPhase, HTMLCanvasElement>;
  }>();
  private readonly walkArt = new Map<Walker, { left: Sprite[]; right: Sprite[] }>();
  private streetTop = 0;
  private streetBottom = 0;
  private left = 0;
  private top = 0;
  private right = 0;
  private bottom = 0;

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.c = canvas.getContext('2d')!;
  }

  private load(area: AreaRuntime): void {
    this.area = area;
    this.foreground.length = 0;
    this.walkArt.clear();
    this.life = new AmbientLife(area);
    const { cars, walkers } = this.life;
    if (!cars.length && !walkers.length) return;
    if (cars.length && !this.lineArt) {
      const [line, c] = makeCanvas(2, CAR_HEIGHT);
      R(c, '#f3ead1', 0, 0, 2, CAR_HEIGHT);
      this.lineArt = line;
    }
    for (const { lane } of cars) {
      const { direction } = lane;
      if (this.roadArt.has(direction)) continue;
      this.roadArt.set(direction, {
        driving: carArt(direction, false), braking: carArt(direction, true), signals: {
          green: signalArt(direction, 'green'), amber: signalArt(direction, 'amber'), red: signalArt(direction, 'red'),
        },
      });
    }
    for (const walker of walkers) this.walkArt.set(walker, {
      left: ([0, 1, 2] as const).map(frame => walkerArt(walker, -1, frame)),
      right: ([0, 1, 2] as const).map(frame => walkerArt(walker, 1, frame)),
    });
    // Match the base renderer's depth ordering where scenery projects into the
    // avenue (e.g. the crowns of trees rooted on the opposite side).
    const depths = [
      ...cars.flatMap(car => [carTop(car.lane) + CAR_HEIGHT, signalBase(car.lane.signal.tileY)]),
      ...walkers.map(walker => walker.y),
    ];
    const first = Math.min(...depths), last = Math.max(...depths);
    this.streetTop = first - Math.max(NPC_H, SIGNAL_HEIGHT, CAR_HEIGHT);
    this.streetBottom = last;
    for (const o of area.objects) {
      const depth = (o.y + o.h) * TILE;
      if (o.layer === 'decal' || depth < first || o.y * TILE >= last + 32) continue;
      const sprite = objectSprite(o), y = o.y * TILE + sprite.oy;
      if (y >= last) continue;
      this.foreground.push({ image: sprite.canvas, x: o.x * TILE + sprite.ox, y, depth });
    }
    for (const npc of area.interactions) {
      const depth = npc.y * TILE + 14;
      if (npc.kind !== 'npc' || depth < first || depth - NPC_H >= last) continue;
      const sprite = characterSprite(npc.sprite ?? 'friend', npc.facing ?? 'down', 0);
      this.foreground.push({ image: sprite.canvas, x: npc.x * TILE + TILE / 2 + sprite.ox, y: depth + sprite.oy, depth });
    }
  }

  private visible(x: number, y: number, w: number, h: number): boolean {
    return x < this.right && x + w > this.left && y < this.bottom && y + h > this.top;
  }

  private stamp(image: HTMLCanvasElement, x: number, y: number, depth: number, opacity = 1): void {
    const { width, height } = image;
    if (opacity <= 0 || !this.visible(x, y, width, height)) return;
    let mask: C2D | undefined;
    const counts = this.foreground.length + Number(this.player !== undefined);
    for (let index = 0; index < counts; index++) {
      const item = index < this.foreground.length ? this.foreground[index] : this.player!;
      if (item.depth < depth || item.x >= x + width || item.x + item.image.width <= x ||
        item.y >= y + height || item.y + item.image.height <= y) continue;
      if (!mask) {
        this.scratch ??= makeCanvas(40, 32);
        mask = this.scratch[1];
        mask.clearRect(0, 0, 40, 32);
        mask.globalCompositeOperation = 'source-over';
        mask.drawImage(image, 0, 0);
        mask.globalCompositeOperation = 'destination-out';
      }
      mask.drawImage(item.image, item.x - x, item.y - y);
    }
    const c = this.c;
    c.globalAlpha = opacity;
    if (mask) c.drawImage(mask.canvas, 0, 0, width, height, x, y, width, height);
    else c.drawImage(image, x, y);
  }

  draw(view: RenderView, timeSec: number, camera: Renderer['stats']): void {
    if (view.area.def.id !== 'town-main' || view.area.def.kind !== 'outdoor') return;
    if (this.area !== view.area) this.load(view.area);
    const life = this.life!;
    if (!life.cars.length && !life.walkers.length) return;
    life.advance(timeSec, view.player);
    if (camera.fading) return;

    this.left = camera.camX; this.top = camera.camY;
    this.right = this.left + camera.viewW; this.bottom = this.top + camera.viewH;
    if (this.top >= this.streetBottom || this.bottom <= this.streetTop) return;

    const { player } = view;
    const px = Math.round(player.x), py = Math.round(player.y);
    if (py >= this.streetTop && py < this.streetBottom + Math.max(NPC_H, RIDER_H)) {
      const frame = view.moving ? (Math.floor(view.walkTime / 0.15) % 2 + 1) as 1 | 2 : 0;
      const sprite = playerSprite(view.appearance, player.facing, frame, view.riding);
      if (!this.player) this.player = { image: sprite.canvas, x: 0, y: 0, depth: 0 };
      this.player.image = sprite.canvas;
      this.player.x = px + sprite.ox;
      this.player.y = py + sprite.oy;
      this.player.depth = player.y;
    } else this.player = undefined;

    const c = this.c, zoom = camera.zoom;
    c.save();
    c.setTransform(zoom, 0, 0, zoom, -this.left * zoom, -this.top * zoom);
    if (this.canvas.width / zoom > view.area.width * TILE) {
      c.beginPath();
      c.rect(0, 0, view.area.width * TILE, view.area.height * TILE);
      c.clip();
    }
    for (const car of life.cars) {
      const { direction, signal } = car.lane;
      const art = this.roadArt.get(direction)!;
      const y = carTop(car.lane), line = stopLine(car.lane);
      this.stamp(this.lineArt!, line, y, -Infinity);
      this.stamp(car.braking ? art.braking : art.driving, Math.round(car.x - CAR_WIDTH / 2),
        y, y + CAR_HEIGHT, carOpacity(car, player));
      const sx = signal.tileX * TILE + direction * 2;
      const sy = signalBase(signal.tileY);
      this.stamp(art.signals[life.phase], sx, sy - SIGNAL_HEIGHT, sy);
    }
    for (const walker of life.walkers) {
      const art = this.walkArt.get(walker)!;
      const sprite = (walker.direction === 1 ? art.right : art.left)[walker.frame];
      this.stamp(sprite.canvas, Math.round(walker.x) + sprite.ox, walker.y + sprite.oy, walker.y);
    }
    c.restore();
  }
}
