import { facingToHeading, unprojectWorld, type ViewHeading } from '../core/projection';
import { R, type C2D } from '../render/draw';
import { IsoPainter } from '../render/isometric-props';
import { projectedCharacterSprite, projectedPlayerSprite } from '../render/people/isometric';
import type { PersonAction, PersonPose, PersonSprite, PixelPoint } from '../render/people/types';
import { Scene, type SceneFrame } from './isometric-art';

const INK = '#39464a', CREAM = '#f4eddb';
type HeldArt = (c: C2D, x: number, y: number, sprite: PersonSprite) => void;
type Point3 = { x: number; y: number; z: number };
type RacketKind = 'badminton' | 'table-tennis';
const clamp = (value: number) => Math.max(0, Math.min(1, value));
const ease = (value: number) => { const t = clamp(value); return t * t * (3 - 2 * t); };
const mix = (from: number, to: number, t: number) => from + (to - from) * t;
const highFrame = (frame: SceneFrame): SceneFrame => ({ ...frame, progress: clamp(frame.progress), stage: 'high-school' });

/** Native-pixel strokes keep held equipment as crisp as the shared people and furniture. */
function stroke(c: C2D, from: PixelPoint, to: PixelPoint, color: string, width = 1): void {
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(to.x - from.x), Math.abs(to.y - from.y))));
  for (let step = 0; step <= steps; step++) {
    const t = step / steps;
    R(c, color, Math.round(mix(from.x, to.x, t)), Math.round(mix(from.y, to.y, t)), width, width);
  }
}

function oval(c: C2D, x: number, y: number, rx: number, ry: number, color: string): void {
  for (let row = -ry; row <= ry; row++) {
    const half = Math.floor(rx * Math.sqrt(Math.max(0, 1 - row * row / (ry * ry))));
    R(c, color, Math.round(x) - half, Math.round(y) + row, half * 2 + 1, 1);
  }
}

/** Put the original fingers back over the grip instead of painting an unrelated skin colour. */
function fingers(c: C2D, x: number, y: number, sprite: PersonSprite, hand: PixelPoint): void {
  c.drawImage(sprite.canvas, hand.x - sprite.ox - 1, hand.y - sprite.oy - 1, 3, 3,
    x + hand.x - 1, y + hand.y - 1, 3, 3);
}

function actor(f: SceneFrame, heading: ViewHeading, id?: string,
  action: PersonAction = 'idle', gesture: PersonPose['gesture'] = 'paint'): PersonSprite {
  const pose: PersonPose = { heading, action, gesture, frame: Math.floor(f.progress * 8) % 4,
    stage: 'high-school', actorId: id ?? 'player', areaId: 'high-school-interior' };
  const spriteId = id === 'haru' ? 'hs-student' : id === 'aoi' ? 'hs-student-girl' : id;
  return spriteId ? projectedCharacterSprite(spriteId, pose) : projectedPlayerSprite(f.appearance, pose);
}

function handPoint(sprite: PersonSprite, x: number, y: number, offset: PixelPoint, z: number): Point3 {
  const hand = sprite.anchors.rightHand;
  const ground = unprojectWorld(hand.x + offset.x, hand.y + offset.y + z);
  return { x: x + ground.x, y: y + ground.y, z };
}

function racketHead(kind: RacketKind, side: number, swing: number): PixelPoint {
  const angle = -1.1 + swing * .95, length = kind === 'badminton' ? 13 : 7;
  return { x: side * Math.cos(angle) * length, y: Math.sin(angle) * length };
}

function racket(kind: RacketKind, side: number, swing: number): HeldArt {
  return (c, x, y, sprite) => {
    const hand = sprite.anchors.rightHand, grip = { x: x + hand.x, y: y + hand.y };
    const head = racketHead(kind, side, swing), centre = { x: grip.x + head.x, y: grip.y + head.y };
    stroke(c, grip, centre, '#9aa6ad', 2);
    if (kind === 'table-tennis') {
      oval(c, centre.x, centre.y, 4, 5, INK);
      oval(c, centre.x, centre.y, 3, 4, side > 0 ? '#c75450' : '#4a5867');
      stroke(c, grip, { x: mix(grip.x, centre.x, .45), y: mix(grip.y, centre.y, .45) }, '#bc8d5f', 2);
    } else {
      const angle = -1.1 + swing * .95;
      const at = (u: number, v: number) => ({
        x: centre.x + side * (u * Math.cos(angle) - v * Math.sin(angle)),
        y: centre.y + u * Math.sin(angle) + v * Math.cos(angle),
      });
      for (const u of [-2, 0, 2]) stroke(c, at(u, -3), at(u, 3), '#bbc9bd');
      for (const v of [-2, 0, 2]) stroke(c, at(-3, v), at(3, v), '#bbc9bd');
      for (let part = 0; part < 12; part++) {
        const a = part * Math.PI / 6, b = (part + 1) * Math.PI / 6;
        stroke(c, at(Math.cos(a) * 5, Math.sin(a) * 4), at(Math.cos(b) * 5, Math.sin(b) * 4), '#496c8c');
      }
      stroke(c, grip, { x: mix(grip.x, centre.x, .28), y: mix(grip.y, centre.y, .28) }, '#bc8d5f', 2);
    }
    fingers(c, x, y, sprite, hand);
  };
}

function gym(f: SceneFrame, c: C2D): Scene {
  const s = new Scene(c, f, 'wood', '#d6c9ad');
  s.furniture('window', 8, 0, 28, 4);
  s.furniture('bench', 7, 9, 28, 12);
  s.npc('hs-student', 'high-school-interior-pupil-9', 20, 24, 'down', 'seated');
  s.art('hs-club-gym-scoreboard', 82, -2, 34, 2, 26, p => {
    p.front(0, 2, 9, 34, 15, '#35474c', INK);
    for (const x of [5, 21]) {
      p.front(x, 2, 13, 8, 7, '#e3bf6d');
      p.front(x + 2, 2, 15, 4, 3, '#35474c');
    }
    p.line([16, 2, 16], [18, 2, 16], CREAM);
  }, -200);
  return s;
}

function badmintonNet(s: Scene): void {
  s.art('hs-badminton-net', 63, 24, 2, 65, 24, p => {
    for (const y of [0, 63]) {
      p.box(-2, y - 2, 6, 5, 0, 2, '#6e8084');
      p.box(0, y, 2, 2, 0, 23, '#8b9ba0');
    }
    for (let y = 2; y < 63; y += 4) p.line([1, y, 9], [1, y, 22], '#b2beb1');
    for (const z of [10, 14, 18]) p.line([1, 1, z], [1, 64, z], '#b2beb1');
    p.line([1, 0, 22], [1, 65, 22], CREAM, 2);
  });
}

function shuttle(s: Scene, point: Point3): void {
  const z = Math.round(point.z);
  s.art('hs-shuttle-' + z, point.x - 2, point.y - 2, 5, 5, z + 7, p => {
    p.face([[0, 0, 0], [4, 0, 0], [4, 4, 0], [0, 4, 0]], '#897f6235');
    for (const x of [0, 2, 4]) p.line([2, 2, z], [x, 2, z + 5], CREAM);
    p.line([0, 2, z + 5], [4, 2, z + 5], '#ffffff');
    p.dot([2, 2, z], '#b88d62', 2, 2);
  }, point.x + point.y + 3);
}

function strokePhase(t: number, contact: number): number {
  return Math.max(0, 1 - Math.abs(t - contact) / .18);
}

export function badminton(c: C2D, frame: SceneFrame): void {
  const f = highFrame(frame), s = gym(f, c), p = s.plane, t = f.progress;
  for (const y of [30, 86]) p.line([8, y, 0], [120, y, 0], CREAM);
  for (const x of [8, 45, 83, 120]) p.line([x, 30, 0], [x, 86, 0], CREAM);
  p.line([8, 58, 0], [45, 58, 0], CREAM);
  p.line([83, 58, 0], [120, 58, 0], CREAM);
  badmintonNet(s);

  const returning = f.shot === 1, startAt = .18, endAt = .82;
  const leftSwing = strokePhase(t, returning ? endAt : startAt);
  const rightSwing = strokePhase(t, returning ? startAt : endAt);
  const player = actor(f, facingToHeading('right'));
  const opponent = projectedCharacterSprite('hs-student', { heading: facingToHeading('left'), action: 'idle',
    gesture: 'paint', frame: 0, stage: 'high-school', actorId: 'high-school-interior-pupil-4', areaId: 'high-school-interior' });
  const left = { x: 29, y: 67 }, right = { x: 99, y: 48 };
  s.person(player, left.x, left.y, 0, racket('badminton', 1, leftSwing));
  s.person(opponent, right.x, right.y, 0, racket('badminton', -1, rightSwing));
  s.npc('hs-student', 'high-school-interior-pupil-6', 26, 37, 'right', 'idle', 0, racket('badminton', 1, .15), 'paint');
  s.npc('hs-student', 'haru', 32, 22, 'right', 'seated');
  s.npc('hs-student-girl', 'high-school-interior-pupil-5', 105, 80, 'left', 'idle', 0, racket('badminton', -1, .15), 'paint');
  const contactLeft = handPoint(player, left.x, left.y, racketHead('badminton', 1, 1), 25);
  const contactRight = handPoint(opponent, right.x, right.y, racketHead('badminton', -1, 1), 25);
  const from = returning ? contactRight : contactLeft, to = returning ? contactLeft : contactRight;
  const travel = clamp((t - startAt) / (endAt - startAt));
  if (t < startAt || t > endAt) {
    const receiving = t > endAt, onRight = returning !== receiving;
    shuttle(s, onRight
      ? handPoint(opponent, right.x, right.y, racketHead('badminton', -1, rightSwing), 25)
      : handPoint(player, left.x, left.y, racketHead('badminton', 1, leftSwing), 25));
  } else shuttle(s, { x: mix(from.x, to.x, travel), y: mix(from.y, to.y, travel),
    z: mix(from.z, to.z, travel) + (f.shot === 2 ? 11 : 18) * Math.sin(Math.PI * travel) });
  s.finish();
}

function table(s: Scene): void {
  s.art('hs-table-tennis-table', 43, 30, 42, 46, 16, p => {
    for (const x of [4, 35]) for (const y of [4, 39]) p.box(x, y, 3, 3, 0, 14, '#71868a');
    p.line([5, 5, 6], [36, 40, 6], '#8a9b9b', 2);
    p.box(0, 0, 42, 46, 13, 2, '#397f77');
    for (const y of [1, 45]) p.line([1, y, 15], [41, y, 15], CREAM);
    for (const x of [1, 41]) p.line([x, 1, 15], [x, 45, 15], CREAM);
    p.line([1, 23, 15], [41, 23, 15], '#d2e0cd');
  });
  s.art('hs-table-tennis-net', 63, 29, 2, 48, 22, p => {
    for (const y of [0, 47]) p.box(0, y, 2, 1, 14, 7, '#4d626a');
    for (let y = 2; y < 47; y += 3) p.line([1, y, 15], [1, y, 20], '#ced9c9');
    for (const z of [16, 18, 20]) p.line([1, 0, z], [1, 48, z], '#ced9c9');
  });
}

function tennisBall(s: Scene, point: Point3): void {
  const z = Math.round(point.z);
  s.art('hs-table-tennis-ball-' + z, point.x - 1, point.y - 1, 3, 3, z + 3, p => {
    p.dot([1, 1, z], '#db9256', 3, 3);
    p.dot([1, 1, z + 1], '#fff3c8', 2, 2);
  }, point.x + point.y + 3);
}

function bounceHeight(t: number, serving: boolean, start: number, end: number): number {
  const points = serving ? [[0, start], [.22, 16], [.5, 26], [.78, 16], [1, end]]
    : [[0, start], [.68, 16], [1, end]];
  const index = points.findIndex((point, i) => i > 0 && t <= point[0]);
  const at = index < 0 ? points.length - 1 : index, a = points[at - 1], b = points[at];
  const progress = (t - a[0]) / (b[0] - a[0]);
  return mix(a[1], b[1], progress) + (serving ? 2 : 10) * Math.sin(Math.PI * progress);
}

export function tableTennis(c: C2D, frame: SceneFrame): void {
  const f = highFrame(frame), s = gym(f, c), t = f.progress;
  table(s);
  s.art('hs-table-tennis-ball-box', 8, 58, 12, 12, 9, p => {
    p.box(0, 0, 12, 12, 0, 8, '#6b8d9c');
    p.face([[1, 1, 8], [11, 1, 8], [11, 11, 8], [1, 11, 8]], '#e0bb7c');
    for (const [x, y] of [[3, 3], [8, 4], [5, 8]]) p.dot([x, y, 9], '#fff3c8', 2, 2);
  });
  const returning = f.shot === 1, startAt = .14, endAt = .88;
  const leftSwing = strokePhase(t, returning ? endAt : startAt);
  const rightSwing = strokePhase(t, returning ? startAt : endAt);
  const player = actor(f, facingToHeading('right'));
  const opponent = projectedCharacterSprite('hs-student', { heading: facingToHeading('left'), action: 'idle',
    gesture: 'paint', frame: 0, stage: 'high-school', actorId: 'high-school-interior-pupil-6', areaId: 'high-school-interior' });
  const left = { x: 30, y: 58 }, right = { x: 100, y: 48 };
  s.person(player, left.x, left.y, 0, racket('table-tennis', 1, leftSwing));
  s.person(opponent, right.x, right.y, 0, racket('table-tennis', -1, rightSwing));
  s.npc('hs-student', 'haru', 32, 22, 'right', 'seated');
  const contactLeft = handPoint(player, left.x, left.y, racketHead('table-tennis', 1, 1), 22);
  const contactRight = handPoint(opponent, right.x, right.y, racketHead('table-tennis', -1, 1), 22);
  const from = returning ? contactRight : contactLeft, to = returning ? contactLeft : contactRight;
  const travel = clamp((t - startAt) / (endAt - startAt));
  tennisBall(s, { x: mix(from.x, to.x, travel), y: mix(from.y, to.y, travel),
    z: bounceHeight(travel, f.shot === 0, from.z, to.z) });
  s.finish();
}

function photoFace(p: IsoPainter, x: number, y: number, z: number, version: number): void {
  p.front(x, y, z, 12, 10, CREAM, '#bbb9a9');
  p.front(x + 1, y, z + 4, 10, 5, version === 1 ? '#e3bb81' : '#8db6c7');
  p.front(x + 1, y, z + 2, 10, 2, '#7f9a72');
  if (version === 1) p.front(x + 4, y, z + 2, 4, 5, '#956e57');
  else {
    p.front(x + 3, y, z + 2, 1, 4, '#7b674f');
    p.front(x + 2, y, z + 5, 4, 2, '#5e856d');
  }
}

function heldPhoto(version: number): HeldArt {
  return (c, x, y, sprite) => {
    const hand = sprite.anchors.rightHand;
    photoFace(new IsoPainter(c, -x - hand.x, -y - hand.y), -6, 0, -3, version);
    fingers(c, x, y, sprite, hand);
  };
}

function photoBoard(s: Scene, mounted: boolean): void {
  s.art('hs-photography-board-' + mounted, 34, 12, 66, 3, 38, p => {
    for (const x of [4, 59]) p.box(x, 0, 3, 3, 0, 15, '#82765f');
    p.front(0, 3, 10, 66, 26, '#a9ac9a', INK);
    p.front(2, 3, 12, 62, 22, '#e4ddc8');
    photoFace(p, 6, 3, 21, 0); photoFace(p, 26, 3, 21, 1);
    if (mounted) photoFace(p, 46, 3, 21, 0);
    else p.front(46, 3, 21, 12, 10, '#d4cebb');
    for (const x of [8, 28, 48]) p.front(x, 3, 16, 8, 2, CREAM);
  });
}

export function photography(c: C2D, frame: SceneFrame): void {
  const f = highFrame(frame), t = f.progress, mounted = f.shot === 2 || (f.shot === 1 && t >= .72);
  const s = new Scene(c, f, 'class', '#dbd3bf');
  s.furniture('window', 4, 0, 24, 4); s.furniture('bookshelf', 106, 5, 16, 26);
  s.furniture('plant', 4, 77, 16, 16);
  photoBoard(s, mounted);
  s.furniture('desk', 34, 47, 50, 20);
  s.art('hs-photography-contact-sheets', 38, 50, 40, 12, 15, p => {
    for (const [x, y] of [[0, 0], [12, 1], [24, 0], [7, 7]]) {
      p.box(x, y, 9, 6, 13, 1, CREAM);
      p.box(x + 1, y + 1, 7, 3, 14, 1, '#8db6c7');
      p.box(x + 1, y + 4, 7, 1, 14, 1, '#7f9a72');
    }
    p.box(32, 6, 7, 5, 13, 3, '#4a555d');
    p.dot([35, 10, 16], '#90aeb7', 2, 2);
  });
  if (f.shot === 0) {
    s.player(42, 75, 'up', 'idle', 0, heldPhoto(0), 'paint');
    s.npc('hs-student-girl', 'aoi', 87, 74, 'up', 'idle', 0, heldPhoto(1), 'paint');
  } else if (f.shot === 1) {
    const moving = t < .65, sprite = actor(f, facingToHeading('up'), undefined, moving ? 'walk' : 'idle');
    const hand = sprite.anchors.rightHand, offset = unprojectWorld(hand.x, hand.y + 24);
    // The print meets the exact empty board position before it leaves the hand.
    const to = { x: 86 - offset.x, y: 15 - offset.y }, travel = ease(t / .65);
    s.person(sprite, to.x + 10 * (1 - travel), to.y + 15 * (1 - travel), 0, mounted ? undefined : heldPhoto(0));
    s.npc('hs-student-girl', 'aoi', 44, 43, 'up');
  } else {
    s.player(58, 83, 'up');
    s.npc('hs-student-girl', 'aoi', 88, 78, 'up');
  }
  s.finish();
}

function guitar(color: string, strum: number): HeldArt {
  return (c, x, y, sprite) => {
    const low = sprite.anchors.leftHand, high = sprite.anchors.rightHand;
    const body = { x: x + low.x, y: y + low.y + 2 }, fret = { x: x + high.x, y: y + high.y };
    const end = { x: fret.x + (fret.x - body.x) * .55, y: fret.y + (fret.y - body.y) * .55 };
    stroke(c, { x: x + sprite.anchors.head.x, y: y + sprite.anchors.head.y + 7 }, body, '#665755', 2);
    oval(c, body.x, body.y + 2, 5, 6, INK); oval(c, body.x, body.y + 2, 4, 5, color);
    oval(c, body.x + 1, body.y - 3, 4, 4, INK); oval(c, body.x + 1, body.y - 3, 3, 3, color);
    stroke(c, body, end, '#8d6d4c', 3);
    stroke(c, { x: body.x + 1, y: body.y }, { x: end.x + 1, y: end.y }, '#e2ccb0');
    R(c, CREAM, Math.round(body.x) - 2, Math.round(body.y) + 2, 4, 1);
    R(c, '#38434a', Math.round(body.x) - 1, Math.round(body.y) - 1, 3, 2);
    for (const q of [.3, .6, .85]) {
      const at = { x: mix(body.x, end.x, q), y: mix(body.y, end.y, q) };
      stroke(c, { x: at.x - 1, y: at.y }, { x: at.x + 2, y: at.y + 1 }, '#c7bfa6');
    }
    if (strum) stroke(c, { x: body.x - 2, y: body.y - 2 }, { x: body.x + 2, y: body.y + Math.round(strum * 2) }, CREAM);
    fingers(c, x, y, sprite, low); fingers(c, x, y, sprite, high);
  };
}

function amplifier(s: Scene, x: number): void {
  s.art('hs-band-amplifier', x, 7, 18, 12, 21, p => {
    p.box(0, 0, 18, 12, 0, 20, '#38464d');
    p.front(2, 12, 2, 14, 13, '#667777');
    for (let z = 4; z < 15; z += 3) p.line([3, 12, z], [15, 12, z], '#84918a');
    p.front(2, 12, 16, 14, 2, '#b7b09a');
    for (const dx of [4, 8, 12]) p.dot([dx, 12, 17], '#e5d1a6', 1, 1);
    p.line([5, 5, 21], [13, 5, 21], INK, 2);
  });
}

function drumKit(s: Scene): void {
  s.art('hs-band-drums', 61, 36, 37, 22, 24, p => {
    p.front(5, 18, 0, 18, 15, '#84645b', INK);
    p.front(7, 18, 2, 14, 11, '#e4ddc8', INK);
    p.front(12, 18, 5, 5, 5, '#5a656b');
    for (const x of [1, 23]) {
      p.box(x, 2, 10, 9, 9, 5, '#986d61');
      p.face([[x, 2, 14], [x + 10, 2, 14], [x + 10, 11, 14], [x, 11, 14]], CREAM, '#869294');
    }
    p.box(32, 12, 1, 1, 0, 22, '#819399');
    p.face([[27, 8, 22], [36, 8, 22], [37, 13, 22], [27, 16, 22]], '#d2b36b', '#9d895c');
    p.line([28, 15, 0], [36, 10, 0], '#819399');
  });
}

function drumsticks(beat: number): HeldArt {
  return (c, x, y, sprite) => {
    for (const [i, hand] of [sprite.anchors.leftHand, sprite.anchors.rightHand].entries()) {
      const point = { x: x + hand.x, y: y + hand.y };
      const lift = Math.max(0, Math.sin(beat + i * Math.PI));
      stroke(c, point, { x: point.x + (i ? 4 : -4), y: point.y + 4 - lift * 8 }, '#cba576', 1);
      fingers(c, x, y, sprite, hand);
    }
  };
}

export function lightMusic(c: C2D, frame: SceneFrame): void {
  const f = highFrame(frame), s = new Scene(c, f, 'wood', '#cbd0d9'), t = f.progress;
  s.furniture('window', 8, 0, 24, 4); s.furniture('bookshelf', 107, 28, 16, 25);
  amplifier(s, 8); amplifier(s, 101);
  s.art('hs-band-acoustic-panels', 44, -2, 48, 2, 26, p => {
    for (const x of [0, 17, 34]) {
      p.front(x, 2, 6, 13, 19, '#8b98a4', INK);
      for (let z = 9; z < 24; z += 3) p.line([x + 2, 2, z], [x + 11, 2, z], '#a7b2b9');
    }
  }, -200);
  s.plane.line([17, 19, 0], [25, 66, 0], '#61727a');
  s.plane.line([25, 66, 0], [38, 72, 0], '#61727a');
  s.plane.line([109, 19, 0], [105, 69, 0], '#61727a');
  s.plane.line([105, 69, 0], [91, 77, 0], '#61727a');
  const playing = f.shot === 1 || (f.shot === 2 && t < .72);
  const beat = (f.shot + t) * Math.PI * 4, strum = playing ? Math.sin(beat) : 0;
  s.furniture('chair-wood', 69, 14, 16, 16, 'down');
  s.npc('hs-student', 'high-school-interior-pupil-8', 77, 28, 'down', 'seated', 0, drumsticks(playing ? beat : 0), 'write');
  drumKit(s);
  s.player(40, 77, 'se', 'idle', 0, guitar('#b96958', strum), 'paint');
  s.npc('hs-student-girl', 'high-school-interior-pupil-5', 93, 79, 'sw', 'idle', 0, guitar('#5d819b', -strum), 'paint');
  s.furniture('chair-wood', 8, 52, 16, 16, 'right');
  s.npc('hs-student-girl', 'aoi', 16, 66, 'right', 'seated');
  s.finish();
  if (playing) {
    for (const [x, y, phase] of [[47, 70, 0], [91, 72, .4]]) {
      const rise = ((t + phase) % 1) * 4;
      s.plane.line([x, y, 38 + rise], [x, y, 44 + rise], '#857394');
      s.plane.dot([x - 2, y, 38 + rise], '#857394', 3, 2);
    }
  }
}
