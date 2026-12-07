import { describe, expect, it } from 'vitest';
import type { C2D } from '../src/render/draw';
import { drawSignText, readableSignGlyph } from '../src/render/sign-font';
import { drawProjectedSignText, registerProjectedSignText } from '../src/render/projected-sign-text';

class Context {
  fillStyle = '';
  readonly dots: [number, number][] = [];
  fillRect(x: number, y: number, w: number, h: number) {
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) this.dots.push([xx, yy]);
  }
}

describe('projected sign text', () => {
  it('keeps each letter upright while the line of text follows the wall angle', () => {
    const c = new Context();
    drawProjectedSignText(c as unknown as C2D, 'XX', 4, 0, (x, y) => ({ x, y: y + x / 2 }),
      { ink: '#123456', fontSize: 3, glyphs: { X: ['###', '#.#', '###'] } });
    const first = c.dots.slice(0, 8), second = c.dots.slice(8);
    const local = (dots: [number, number][]) => {
      const x = Math.min(...dots.map(p => p[0])), y = Math.min(...dots.map(p => p[1]));
      return dots.map(([xx, yy]) => [xx - x, yy - y]);
    };
    expect(local(first)).toEqual([[0,0],[1,0],[2,0],[0,1],[2,1],[0,2],[1,2],[2,2]]);
    expect(local(second)).toEqual(local(first));
    expect(second[0][0] - first[0][0]).toBe(5);
    expect(second[0][1] - first[0][1]).toBeGreaterThan(0);
  });

  it('routes text around the facade pixel shear without changing the geometry context', () => {
    const face = new Context(), canvas = new Context();
    registerProjectedSignText(face as unknown as C2D, canvas as unknown as C2D, (x, y) => ({ x: x + 10, y: y + x / 2 }));
    drawSignText(face as unknown as C2D, '高校', 32, 4, '#668844');
    expect(face.dots).toEqual([]);
    expect(canvas.dots.length).toBeGreaterThan(0);
    face.fillRect(0, 0, 2, 2);
    expect(face.dots).toHaveLength(4);
    expect(canvas.dots.every(dot => dot.every(Number.isInteger))).toBe(true);
  });

  it('preserves open counters in dense kanji and leaves voiced marks separated from the body', () => {
    const member = readableSignGlyph('員')!, body = new Set(member.body.map(([x, y]) => `${x},${y}`));
    expect(member.height).toBe(12);
    // The open interior of the top box must not become a solid bar when the grid grows.
    expect(body.has('4,1')).toBe(false);
    expect(body.has('4,2')).toBe(true);
    for (const ch of ['ば', 'ぎ', 'パ']) {
      const glyph = readableSignGlyph(ch)!, occupied = new Set(glyph.body.map(([x, y]) => `${x},${y}`));
      expect(glyph.marks.length).toBeGreaterThan(0);
      for (const [x, y] of glyph.marks) for (const [dx, dy] of [[0,0],[1,0],[-1,0],[0,1],[0,-1]])
        expect(occupied.has(`${x + dx},${y + dy}`), `${ch} mark`).toBe(false);
    }
  });

  it('retains distinct source glyphs for every school label and ceremony word', () => {
    for (const word of ['職員室', '体育館', '男トイレ', '女トイレ', '玄関', '入学式', '1-1', '3F']) {
      const glyphs = [...word].map(ch => readableSignGlyph(ch));
      expect(glyphs.every(glyph => glyph && glyph.body.length > 0), word).toBe(true);
    }
  });
});
