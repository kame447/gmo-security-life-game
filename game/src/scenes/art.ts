import { DEFAULT_APPEARANCE, type PlayerAppearance } from '../core/appearance';
import { TILE, type Facing } from '../core/coords';
import { makeCanvas, R, type C2D } from '../render/draw';
import { drawGroundTile } from '../render/ground';
import { characterSprite, objectSprite, playerSprite } from '../render/sprites';
import { T, type TileId } from '../world/tiles';
import { CUTSCENE_HEIGHT as H, CUTSCENE_WIDTH as W } from './cutscene';

export interface SceneFrame {
  shot: number;
  progress: number;
  appearance: PlayerAppearance;
  stage?: string;
}

const floors = new Map<TileId, HTMLCanvasElement>();
const ink = '#37414b';
const cream = '#f4efdc';

function ground(c: C2D, tile: TileId): void {
  let canvas = floors.get(tile);
  if (!canvas) {
    const [image, context] = makeCanvas(W, H);
    for (let y = 0; y < H / TILE; y++) {
      for (let x = 0; x < W / TILE; x++) drawGroundTile(context, tile, x * TILE, y * TILE, x, y, () => tile);
    }
    canvas = image;
    floors.set(tile, canvas);
  }
  c.drawImage(canvas, 0, 0);
}

function furnishing(c: C2D, kind: string, x: number, y: number, w = 1): void {
  const sprite = objectSprite({ kind, w, h: 1, x: 0, y: 0, solid: false });
  c.drawImage(sprite.canvas, x + sprite.ox, y + sprite.oy);
}

function npc(c: C2D, id: string, x: number, y: number, facing: Facing, step: 0 | 1 | 2 = 0): void {
  const sprite = characterSprite(id, facing, step);
  c.drawImage(sprite.canvas, Math.round(x) + sprite.ox, Math.round(y) + sprite.oy);
}

function player(c: C2D, f: SceneFrame, x: number, y: number, facing: Facing, walking = false, seated = false): void {
  const steps = [0, 1, 0, 2] as const;
  const step = walking ? steps[Math.floor(f.progress * 12) % steps.length] : 0;
  const sprite = playerSprite(f.appearance, facing, step, false, f.stage, seated);
  c.drawImage(sprite.canvas, Math.round(x) + sprite.ox, Math.round(y) + sprite.oy);
}

function student(c: C2D, x: number, y: number, i: number, stage?: string): void {
  const appearance: PlayerAppearance = { ...DEFAULT_APPEARANCE,
    hairStyle: ['short', 'bob', 'tied'][i % 3], hairColor: i % 2 ? 'black' : 'dark-brown',
    outfitColor: ['green', 'blue', 'red'][i % 3] };
  const sprite = playerSprite(appearance, 'up', 0, false, stage, true);
  c.drawImage(sprite.canvas, x + sprite.ox, y + sprite.oy);
}

function wall(c: C2D, color: string): void {
  R(c, color, 0, 0, W, 30);
  R(c, '#84746a', 0, 27, W, 3);
  for (const x of [11, 154]) furnishing(c, 'window', x, 7, 2);
}

function paper(c: C2D, x: number, y: number, lines: number): void {
  R(c, '#a39175', x, y, 15, 11);
  R(c, cream, x + 1, y + 1, 13, 9);
  for (let i = 0; i < lines; i++) R(c, '#718b9d', x + 3, y + 3 + 2 * i, 8 - i, 1);
}

function chair(c: C2D, x: number, y: number): void {
  const sprite = objectSprite({ kind: 'chair-wood', style: 'school-seat', facing: 'up', x: 0, y: 0, w: 1, h: 1, solid: false });
  c.drawImage(sprite.canvas, x - 8 + sprite.ox, y - 14 + sprite.oy);
}

export function ceremony(c: C2D, f: SceneFrame): void {
  const high = f.stage === 'high-school';
  const curtain = high ? '#594478' : '#843f55';
  ground(c, T.FLOOR_WOOD);
  R(c, '#decbae', 0, 0, W, 45);
  R(c, '#987058', 0, 39, W, 6);
  R(c, '#684a48', 0, 45, W, 3);
  for (const x of [0, 166]) {
    R(c, curtain, x, 0, 26, 39);
    for (let i = 3; i < 26; i += 6) R(c, '#a86878', x + i, 0, 2, 36);
  }
  R(c, cream, 62, 5, 68, 11);
  R(c, '#ba706a', 65, 7, 2, 7);
  R(c, '#ba706a', 125, 7, 2, 7);
  c.fillStyle = ink;
  c.font = 'bold 8px sans-serif';
  c.textAlign = 'center';
  c.fillText('入学式', 96, 13);
  c.textAlign = 'start';
  npc(c, 'teacher', 96 + (f.shot === 0 ? Math.round(34 * (1 - f.progress)) : 0), 36, f.shot === 0 ? 'left' : 'down', f.shot === 0 ? 1 : 0);
  furnishing(c, 'tdesk', 84, 30);
  for (const y of [74, 104]) {
    [40, 64, 127, 151].forEach((x, i) => {
      if (i === 2 && y === 104) player(c, f, x, y, 'up', false, true);
      else student(c, x, y, i + y, f.stage);
      chair(c, x, y);
    });
  }
}

export function lesson(c: C2D, f: SceneFrame): void {
  const university = f.stage === 'university';
  ground(c, T.FLOOR_CLASS);
  wall(c, '#ddd1bc');
  furnishing(c, university ? 'screen' : 'blackboard', 56, 6, 5);
  furnishing(c, 'bookshelf', 10, 34, 2);
  npc(c, 'teacher', 91 + (f.shot === 0 ? f.progress * 15 : 15), 48, f.shot === 0 ? 'up' : 'down', f.shot === 0 ? 1 : 0);
  furnishing(c, 'tdesk', 82, 39, 2);
  for (const y of [74, 106]) {
    [36, 75, 116, 155].forEach((x, i) => {
      furnishing(c, university ? 'lecture-desk' : 'sdesk', x - 8, y - 26);
      if (x === 116 && y === 106) player(c, f, x, y, 'up', false, true);
      else student(c, x, y, i + y, f.stage);
      chair(c, x, y);
    });
  }
  paper(c, 114, 91, f.shot);
  if (f.shot === 1) R(c, '#bf8d51', 124 + Math.floor(f.progress * 4), 98, 5, 2);
  if (f.shot === 2) paper(c, 83, 90, 3);
}

export function office(c: C2D, f: SceneFrame): void {
  ground(c, T.FLOOR_CLASS);
  wall(c, '#c8d4d4');
  furnishing(c, 'whiteboard', 55, 7, 5);
  furnishing(c, 'plant', 8, 32);
  furnishing(c, 'plant', 166, 33);
  furnishing(c, 'office-desk', 25, 52, 3);
  furnishing(c, 'office-desk', 120, 52, 3);
  furnishing(c, 'office-desk', 25, 90, 3);
  npc(c, 'teacher', 128, 100, 'left');
  player(c, { ...f, stage: 'work' }, f.shot === 0 ? 76 + 25 * f.progress : 101, 104, 'right', f.shot === 0);
  if (f.shot >= 1) {
    const x = f.shot === 1 ? 128 - 28 * f.progress : 100;
    furnishing(c, 'desk', 100, 83, 2);
    paper(c, Math.round(x), 80, 3);
  }
  if (f.shot === 2) {
    R(c, '#327d62', 106, 81, 4, 4);
    R(c, cream, 106, 83, 2, 1);
  }
}

function ball(c: C2D, x: number, y: number, color: string): void {
  x = Math.round(x);
  y = Math.round(y);
  R(c, ink, x - 3, y - 2, 7, 5);
  R(c, ink, x - 2, y - 3, 5, 7);
  R(c, color, x - 2, y - 2, 5, 5);
  R(c, ink, x - 1, y - 1, 2, 2);
}

function goal(c: C2D): void {
  R(c, cream, 163, 34, 22, 2);
  R(c, cream, 163, 34, 2, 44);
  R(c, cream, 183, 34, 2, 44);
  for (let y = 39; y < 78; y += 5) R(c, '#c3d5ba', 166, y, 17, 1);
  for (let x = 168; x < 183; x += 5) R(c, '#c3d5ba', x, 36, 1, 43);
}

export function soccer(c: C2D, f: SceneFrame): void {
  ground(c, T.GRASS);
  R(c, cream, 10, 15, 170, 1);
  R(c, cream, 10, 96, 170, 1);
  R(c, cream, 10, 15, 1, 81);
  R(c, cream, 83, 15, 1, 81);
  R(c, cream, 144, 29, 1, 54);
  R(c, cream, 144, 29, 28, 1);
  R(c, cream, 144, 82, 28, 1);
  goal(c);
  const x = 43 + (f.shot === 0 ? 14 * f.progress : 14);
  player(c, { ...f, stage: undefined }, x, 78, 'right', f.shot === 0);
  const teammateX = 104 + (f.shot === 1 ? 23 * f.progress : f.shot > 1 ? 23 : 0);
  npc(c, 'classmate', teammateX, 62, f.shot === 0 ? 'left' : 'right', f.shot === 1 ? 1 : 0);
  npc(c, 'friend', 109, 96, 'up');
  if (f.shot === 0) ball(c, x + 9, 78, cream);
  else if (f.shot === 1) ball(c, 66 + 64 * f.progress, 77 - 15 * f.progress, cream);
  else ball(c, 132 + 43 * Math.min(1, f.progress * 1.8), 62, cream);
}

function hoop(c: C2D, made: boolean): void {
  R(c, '#708596', 158, 17, 3, 26);
  R(c, ink, 143, 18, 33, 17);
  R(c, cream, 144, 19, 31, 15);
  R(c, '#bd6b57', 153, 23, 14, 1);
  R(c, '#bd6b57', 153, 24, 1, 7);
  R(c, '#bd6b57', 166, 24, 1, 7);
  R(c, '#be6846', 151, 33, 18, 2);
  R(c, cream, 152, 36, 1, 7);
  R(c, cream, 167, 36, 1, 7);
  R(c, cream, 154, 41, 12, made ? 4 : 2);
}

export function basketball(c: C2D, f: SceneFrame): void {
  ground(c, T.FLOOR_WOOD);
  R(c, '#d1b298', 0, 0, W, 23);
  R(c, '#8d7466', 0, 21, W, 3);
  R(c, cream, 107, 27, 1, 55);
  R(c, cream, 107, 81, 72, 1);
  R(c, cream, 178, 27, 1, 55);
  R(c, cream, 17, 95, 162, 1);
  hoop(c, f.shot === 2);
  npc(c, 'classmate', 43, 92, 'right');
  const x = 76 + (f.shot === 0 ? 22 * f.progress : 22);
  player(c, { ...f, stage: undefined }, x, 81 - (f.shot === 1 ? 5 * Math.sin(Math.PI * f.progress) : 0), 'right', f.shot === 0);
  if (f.shot === 0) ball(c, x + 9, 76 - 9 * Math.abs(Math.sin(4 * Math.PI * f.progress)), '#df8c4d');
  else if (f.shot === 1) ball(c, 108 + 52 * f.progress, 56 - 22 * f.progress - 19 * Math.sin(Math.PI * f.progress), '#df8c4d');
  else ball(c, 160 + 12 * f.progress, 34 + 45 * Math.min(1, f.progress * 1.7), '#df8c4d');
}

export function drawing(c: C2D, f: SceneFrame): void {
  ground(c, T.FLOOR_CLASS);
  wall(c, '#d6bdad');
  furnishing(c, 'bookshelf', 9, 36, 3);
  furnishing(c, 'plant', 162, 40);
  player(c, f, 50, 91, 'right');
  npc(c, 'classmate', 144, 87, 'left');
  R(c, ink, 62, 48, 68, 44);
  R(c, '#c79560', 63, 49, 66, 39);
  R(c, cream, 77, 52, 39, 31);
  const detail = f.shot + f.progress;
  if (detail >= 0.5) R(c, '#86b9d4', 79, 54, 35, 17);
  if (detail >= 1.25) {
    R(c, '#86a870', 79, 69, 35, 12);
    R(c, '#4c7778', 93, 65, 9, 5);
    R(c, '#d9b668', 104, 57, 5, 4);
  }
  if (detail >= 1.8) {
    R(c, '#77574c', 88, 68, 2, 12);
    R(c, '#c57169', 84, 63, 10, 6);
    R(c, '#65a6bf', 96, 71, 6, 10);
  }
  if (f.shot < 2) R(c, '#c07356', 79 + Math.floor(f.progress * 29), 80 - Math.floor(f.progress * 9), 5, 2);
}

function note(c: C2D, x: number, y: number, color: string): void {
  R(c, color, x, y, 2, 10);
  R(c, color, x, y, 5, 2);
  R(c, color, x - 4, y + 7, 6, 4);
}

export function music(c: C2D, f: SceneFrame): void {
  ground(c, T.FLOOR_WOOD);
  wall(c, '#c7cadc');
  furnishing(c, 'bookshelf', 8, 38, 2);
  npc(c, 'classmate', 130, 77, 'left');
  player(c, f, 83, 99, 'up');
  R(c, ink, 51, 60, 69, 24);
  R(c, '#48535a', 53, 61, 65, 7);
  const key = Math.floor(f.progress * 7);
  for (let i = 0; i < 11; i++) {
    const active = f.shot === 1 && key === i || f.shot === 2 && [2, 4, 6].includes(i);
    R(c, active ? '#e6bb69' : cream, 54 + i * 6, 69, 5, 12);
    if (i % 3 !== 2) R(c, ink, 57 + i * 6, 68, 3, 6);
  }
  paper(c, 81, 56, 2);
  if (f.shot >= 1) note(c, 70 + key * 5, 46 - key, '#725697');
  if (f.shot === 2) {
    note(c, 105, 39 - key, '#365b88');
    note(c, 123, 43 - key, '#725697');
  }
}
