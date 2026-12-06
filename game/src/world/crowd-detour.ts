import { TILE } from '../core/coords';
import type { Point } from './runtime';

export type CrowdDetour = { points: Point[]; resume: number; roadside: boolean };
const GRID = 4;
const RADIUS = 3 * TILE;
const EPS = 1e-8;
const DIRECTIONS = [[1, 0], [0, 1], [-1, 0], [0, -1]] as const;
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

function clearSegment(a: Point, b: Point, allowed: (p: Point) => boolean): boolean {
  const count = Math.max(1, Math.ceil(distance(a, b) / 2));
  for (let i = 1; i <= count; i++) {
    const t = i / count;
    if (!allowed({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })) return false;
  }
  return true;
}

/** A bounded local search that rejoins the existing itinerary beyond the blocker.
 * First try the sidewalk only; use the road edge only as a last resort.
 * No cache: dynamic obstacles may move between attempts.
 */
export function findCrowdDetour(
  start: Point, route: readonly Point[], segment: number,
  sidewalk: (p: Point) => boolean, roadEdge: (p: Point) => boolean,
  blocked: (p: Point) => boolean,
): CrowdDetour | undefined {
  const goals = route.slice(segment + 1, segment + 5)
    .map((point, i) => ({ point, resume: segment + i + 2 }))
    .filter(({ point }) => distance(start, point) <= RADIUS && sidewalk(point) && !blocked(point));
  if (!goals.length) return;
  for (const allowRoad of [false, true]) {
    const allowed = (p: Point) => !blocked(p) && (sidewalk(p) || allowRoad && roadEdge(p));
    type Node = { point: Point; x: number; y: number; parent: number; roadSteps: number };
    const queue: Node[] = [{ point: start, x: 0, y: 0, parent: -1, roadSteps: 0 }];
    const visited = new Set<string>(['0:0:0']);
    for (let i = 0; i < queue.length; i++) {
      const node = queue[i];
      const goal = goals.find(({ point }) => distance(node.point, point) <= GRID + EPS &&
        clearSegment(node.point, point, allowed));
      if (goal) {
        const points = [goal.point];
        let at = i;
        while (queue[at].parent !== -1) {
          if (distance(points[0], queue[at].point) > EPS) points.unshift(queue[at].point);
          at = queue[at].parent;
        }
        return { points, resume: goal.resume, roadside: node.roadSteps > 0 };
      }
      for (const [dx, dy] of DIRECTIONS) {
        const x = node.x + dx, y = node.y + dy;
        if (Math.abs(x * GRID) > RADIUS || Math.abs(y * GRID) > RADIUS) continue;
        const point = { x: start.x + x * GRID, y: start.y + y * GRID };
        if (!clearSegment(node.point, point, allowed)) continue;
        // Bound total roadside travel to three tiles. Prefer a return to the sidewalk.
        const roadSteps = node.roadSteps + Number(!sidewalk(point) || !sidewalk(node.point));
        if (roadSteps > 3 * TILE / GRID) continue;
        const key = `${x}:${y}:${roadSteps}`;
        if (visited.has(key)) continue;
        visited.add(key);
        queue.push({ point, x, y, parent: i, roadSteps });
      }
    }
  }
}
