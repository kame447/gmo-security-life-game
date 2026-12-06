import { DOG_LEAD, CAR_WIDTH, CAR_HEIGHT, carTop, signalPosition, stopLine, type AmbientLife, type SignalPhase } from '../world/ambient-life';
import { projectWorld, worldVectorToHeading } from '../core/projection';
import { makeIsoSprite, projectedCarSprite, projectedItem, type ProjectedItem } from './isometric-props';
import type { Sprite } from './sprites';
import { makeCanvas } from './draw';
import { projectedCharacterSprite, projectedDogSprite, type PersonSprite } from './people/isometric';
import { PixelArt } from './people/pixels';

const signals = new Map<SignalPhase, Sprite>();
function signal(phase: SignalPhase): Sprite {
  const old = signals.get(phase); if (old) return old;
  const lamps = ['green', 'amber', 'red'] as const;
  const colors = { green: '#72e3b1', amber: '#ffe17f', red: '#ff856d' };
  const sprite = makeIsoSprite(18, 5, 27, p => {
    p.box(7, 1, 4, 3, 0, 2, '#82958c'); p.box(8, 2, 2, 2, 2, 19, '#7b8c85');
    p.box(1, 1, 16, 4, 20, 7, '#667d79');
    lamps.forEach((lamp, i) => {
      p.front(3 + i * 5, 5, 22, 3, 3, lamp === phase ? colors[lamp] : '#334c4b');
      if (lamp === phase) p.dot([3 + i * 5, 5, 24], '#d7f2d7');
    });
  });
  signals.set(phase, sprite); return sprite;
}

const stop = makeLazyStop();
function makeLazyStop(): () => Sprite {
  let sprite: Sprite | undefined;
  return () => sprite ??= makeIsoSprite(2, CAR_HEIGHT, 0, p => p.face([[0, 0, 0], [2, 0, 0], [2, CAR_HEIGHT, 0], [0, CAR_HEIGHT, 0]], '#f3ead1'));
}

const leashes = new Map<string, Sprite>();
function leashSprite(person: PersonSprite, dog: PersonSprite): Sprite {
  // AmbientLife's dog is always x + DOG_LEAD in world coordinates, including turns.
  const offset = projectWorld(DOG_LEAD, 0), collar = dog.anchors.collar!;
  const end = { x: offset.x + collar.x, y: offset.y + collar.y };
  const hands = [person.anchors.leftHand, person.anchors.rightHand];
  const hand = hands.sort((a, b) => Math.hypot(end.x - a.x, end.y - a.y) - Math.hypot(end.x - b.x, end.y - b.y))[0];
  const key = JSON.stringify([hand, end]), old = leashes.get(key); if (old) return old;
  const art = new PixelArt(), middle = { x: (hand.x + end.x) / 2, y: (hand.y + end.y) / 2 + 2 };
  art.line(hand, middle, '#655840'); art.line(middle, end, '#655840');
  const pixels = art.all(), ox = Math.min(...pixels.map(p => p.x)) - 1, oy = Math.min(...pixels.map(p => p.y)) - 1;
  const [canvas, c] = makeCanvas(Math.max(...pixels.map(p => p.x)) - ox + 2, Math.max(...pixels.map(p => p.y)) - oy + 2);
  for (const pixel of pixels) { c.fillStyle = pixel.color; c.fillRect(pixel.x - ox, pixel.y - oy, 1, 1); }
  const sprite = { canvas, ox, oy }; leashes.set(key, sprite); return sprite;
}

/** Paint data only: timings, routes, vehicle collision and stop behaviour stay in AmbientLife. */
export function projectedTraffic(life: AmbientLife, options: { areaId?: string; stage?: string } = {}): readonly ProjectedItem[] {
  const items: ProjectedItem[] = [];
  for (const lane of life.signalLanes) {
    const point = signalPosition(lane);
    // The old pole stands nine pixels from its art's left edge; keep that ground address.
    items.push(projectedItem(signal(life.phase), point.x, point.baseY - 3, 18, 5));
    items.push({ ...projectedItem(stop(), stopLine(lane), carTop(lane), 2, CAR_HEIGHT), decal: true });
  }
  for (const car of life.cars) {
    items.push(projectedItem(projectedCarSprite(car.color, car.body, car.lane.direction, car.braking),
      Math.round(car.x - CAR_WIDTH / 2), carTop(car.lane), CAR_WIDTH, CAR_HEIGHT));
  }
  for (const [index, walker] of life.walkers.entries()) {
    const x = Math.round(walker.x), y = Math.round(walker.y);
    const heading = worldVectorToHeading(walker.facingVector?.x ?? walker.direction, walker.facingVector?.y ?? 0);
    const moving = walker.frame !== 0, frame = moving ? Math.floor((walker.walkTime ?? 0) / .12) % 4 : 0;
    const areaId = options.areaId ?? 'town-main';
    const pose = { heading, action: moving ? walker.route.dog ? 'dog-walk' as const : 'walk' as const : 'idle' as const,
      frame, stage: options.stage, actorId: `ambient-${areaId}-${index}`, areaId };
    const sprite = projectedCharacterSprite(walker.route.sprite, pose);
    items.push({ sprite, worldX: x, worldY: y, depth: x + y,
      footprint: { x: x - 5, y: y - 8, w: 10, h: 8 }, character: true });
    if (!walker.route.dog) continue;
    const dog = projectedDogSprite(pose);
    items.push({ sprite: leashSprite(sprite, dog), worldX: x, worldY: y, depth: x + y + DOG_LEAD - 1,
      footprint: { x, y: y - 1, w: DOG_LEAD, h: 2 } });
    items.push({ sprite: dog, worldX: x + DOG_LEAD, worldY: y, depth: x + y + DOG_LEAD,
      footprint: { x: x + DOG_LEAD - 6, y: y - 4, w: 12, h: 8 }, character: true });
  }
  return items;
}
