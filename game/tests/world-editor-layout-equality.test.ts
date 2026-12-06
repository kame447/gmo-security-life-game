import { describe, expect, it } from 'vitest';
import { equal } from '../src/world/layouts/codec';
import { canonicalJSON } from '../src/editor/schema';

describe('editor layout equality', () => {
  it('matches canonical JSON for equal and unequal ordered arrays and unordered object keys', () => {
    const cases: unknown[] = [
      null, undefined, 0, -0, 1, true, false, '1', NaN, Infinity,
      [], [null], [undefined], [NaN], Array(1), [1, 2], [2, 1],
      {}, { x: undefined }, { x: 1 }, { x: 1, y: 2 }, { y: 2, x: 1 },
      { x: null }, { x: NaN }, { x: [1, 2], y: { z: 'a' } },
      { y: { z: 'a' }, x: [1, 2] },
      JSON.parse('{"__proto__":{"x":1}}'), Object.assign(Object.create(null), { x: 1 }),
    ];
    for (const a of cases) for (const b of cases) {
      expect(equal(a, b)).toBe(canonicalJSON(a) === canonicalJSON(b));
    }
  });
  it('detects edits to nested mutable terrain, objects and dialogue without stale equality', () => {
    const base = { ground: Array(65536).fill(1), items: [{ x: 1, lines: ['こんにちは'] }] };
    const candidate = structuredClone(base);
    expect(equal(base, candidate)).toBe(true);
    candidate.ground[65535] = 2;
    expect(equal(base, candidate)).toBe(false);
    candidate.ground[65535] = 1;
    candidate.items[0].lines[0] = 'またね';
    expect(equal(base, candidate)).toBe(false);
  });
});
