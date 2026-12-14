import { describe, expect, it } from 'vitest';
import { sortIsometricItems, type IsometricItem } from '../src/render/isometric';

// Previous implementation, retained as a behavioral oracle for exact draw ordering.
function reference(items: readonly IsometricItem[]): IsometricItem[] {
  const overlaps = (a: IsometricItem, b: IsometricItem) => a.x < b.x+b.sprite.canvas.width &&
    a.x+a.sprite.canvas.width > b.x && a.y < b.y+b.sprite.canvas.height && a.y+a.sprite.canvas.height > b.y;
  const sorted = [...items].sort((a,b) => a.depth-b.depth || a.x-b.x);
  const edges: number[][] = sorted.map(() => []), indegree = new Uint16Array(sorted.length);
  for (let i=0;i<sorted.length;i++) for (let j=i+1;j<sorted.length;j++) {
    if (!overlaps(sorted[i],sorted[j])) continue;
    const a=sorted[i].footprint, b=sorted[j].footprint;
    const before = a.x+a.w <= b.x+0.01 || a.y+a.h <= b.y+0.01;
    const after = b.x+b.w <= a.x+0.01 || b.y+b.h <= a.y+0.01;
    if (before === after) continue;
    const from=before?i:j, to=before?j:i;
    edges[from].push(to); indegree[to]++;
  }
  const out: IsometricItem[] = [], done = new Set<number>();
  while (out.length < sorted.length) {
    let index = sorted.findIndex((_,i) => !done.has(i) && indegree[i]===0);
    // Overlapping irregular authored scenery can form a cycle; preserve stable ground depth there.
    if (index<0) index=sorted.findIndex((_,i)=>!done.has(i));
    done.add(index); out.push(sorted[index]);
    for (const next of edges[index]) if (indegree[next]) indegree[next]--;
  }
  return out;
}

function item(x: number, y: number, width: number, height: number, gx: number, gy: number,
  w: number, h: number, depth: number): IsometricItem {
  return { x, y, depth, sprite: { canvas: { width, height } as HTMLCanvasElement, ox: 0, oy: 0 },
    footprint: { x: gx, y: gy, w, h } };
}

function compare(items: IsometricItem[]): void {
  const original = [...items];
  const actual = sortIsometricItems(items);
  const expected = reference(items);
  expect(actual).toHaveLength(expected.length);
  expect(actual.every((entry, i) => entry === expected[i])).toBe(true);
  expect(items.every((entry, i) => entry === original[i])).toBe(true);
}

describe('isometric sorting optimization preserves exact draw order', () => {
  it('preserves empty, singleton, ties, touching edges and a cyclic footprint relation', () => {
    compare([]);
    compare([item(0,0,32,32,0,0,4,4,0)]);
    compare([
      item(0,0,32,32,0,0,10,10,4),
      item(0,0,32,32,0,0,10,10,4),
      item(32,0,32,32,10,0,10,10,4),
      item(0,32,32,32,0,10,10,10,4),
    ]);
    // All screen rectangles overlap. A → B → C → D → A has no initial zero-indegree entry.
    compare([
      item(0,0,100,100,11,6,3,3,1),
      item(0,0,100,100,5,9,10,1,2),
      item(0,0,100,100,1,11,7,10,3),
      item(0,0,100,100,8,5,2,10,4),
    ]);
  });
  it('matches the prior sorter on deterministic mixed-size fractional, dense and sparse scenes', () => {
    let state = 0x12345678;
    const random = (n: number) => { state = (Math.imul(state,1664525)+1013904223)>>>0; return state % n; };
    for (let trial=0; trial<240; trial++) {
      const n = random(100), span = trial % 2 ? 100 : 900;
      const items = Array.from({ length: n }, () => item(random(span)-span/2+0.25,
        random(span)-span/2+0.5, 1+random(150), 1+random(150), random(80)/4,
        random(80)/4, (1+random(80))/4, (1+random(80))/4, random(30)));
      compare(items);
    }
  });
});
