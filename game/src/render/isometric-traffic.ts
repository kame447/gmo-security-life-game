import { DOG_LEAD, CAR_WIDTH, CAR_HEIGHT, carTop, signalPosition, stopLine, type AmbientLife, type SignalPhase } from '../world/ambient-life';
import { makeIsoSprite, projectedCarSprite, projectedItem, type ProjectedItem } from './isometric-props';
import { characterSprite, type Sprite } from './sprites';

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

const DOG = [
  '..o.......o...', '.oto.....oto..', '.otoooooottto.', '..ottltlttceto', '..otttttttltto', '...ottttttlooo', '....oloollo...',
];
const DOG_COLORS: Record<string, string> = { o: '#59402e', t: '#bb8150', l: '#eed0a0', c: '#477e82', e: '#382d29' };
const dogs = new Map<string, Sprite>();
function dog(direction: 1 | -1, frame: 0 | 1 | 2): Sprite {
  const key = `${direction}:${frame}`, old = dogs.get(key); if (old) return old;
  const sprite = makeIsoSprite(14, 8, 11, p => {
    p.face([[2, 2, 0], [13, 2, 0], [13, 7, 0], [2, 7, 0]], '#34483330');
    DOG.forEach((row, y) => [...row].forEach((token, x) => {
      const color = DOG_COLORS[token];
      if (color) p.dot([direction === 1 ? x : 13 - x, 5, 10 - y], color);
    }));
    const stride = frame === 1 ? 1 : frame === 2 ? -1 : 0;
    for (const x of [3 + stride, 10 - stride]) p.line([x, 5, 3], [x, 5, 0], '#694b32', 2);
  });
  dogs.set(key, sprite); return sprite;
}

let leash: Sprite | undefined;

/** Paint data only: timings, routes, vehicle collision and stop behaviour stay in AmbientLife. */
export function projectedTraffic(life: AmbientLife): readonly ProjectedItem[] {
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
  for (const walker of life.walkers) {
    const x = Math.round(walker.x), y = Math.round(walker.y);
    const sprite = characterSprite(walker.route.sprite, walker.direction === 1 ? 'right' : 'left', walker.frame);
    items.push({ sprite, worldX: x, worldY: y, depth: x + y,
      footprint: { x: x - 5, y: y - 8, w: 10, h: 8 }, character: true });
    if (!walker.route.dog) continue;
    leash ??= makeIsoSprite(DOG_LEAD, 2, 13, p => p.line([0, 0, 10], [DOG_LEAD, 0, 7], '#655840'));
    items.push({ ...projectedItem(leash, x, y, DOG_LEAD, 1), depth: x + y + DOG_LEAD - 1 });
    items.push(projectedItem(dog(walker.direction, walker.frame), x + DOG_LEAD - 7, y - 4, 14, 8));
  }
  return items;
}
