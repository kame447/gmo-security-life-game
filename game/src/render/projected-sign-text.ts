import { makeCanvas, R, type C2D } from './draw';
import { readableSignGlyph, registerSignTextRenderer, type ReadableSignGlyph } from './sign-font';

export type SignTextProjection = (x: number, y: number) => { x: number; y: number };
export interface ProjectedSignStyle {
  ink: string;
  fontSize?: number;
  gap?: number;
  maxWidth?: number;
  reverse?: boolean;
  glyphs?: Readonly<Record<string, readonly string[]>>;
  /**
   * 手描きの字（10×10 の点を拡大した字）を太くする。点を右に 1 つ足し、線を 2 ドット幅にする。
   * 端末のフォントで描く字はもともと太字なので変えない。小さな字（11 ドット以下）はつぶれるので太くしない。
   */
  bold?: boolean;
}

const fallback = new Map<string, ReadableSignGlyph>();
/**
 * 点を右に 1 つずつ足した太字。幅は 1 ドット広がる。右隣の 1 ドットのすき間を埋めると画数の多い漢字（職など）が
 * つぶれるので、その先（2 つ右）に点がある所には足さない。
 */
function embolden(g: ReadableSignGlyph): ReadableSignGlyph {
  const thicken = (dots: readonly [number, number][]) => {
    const original = new Set(dots.map(([x, y]) => `${x},${y}`)), seen = new Set(original);
    const out = [...dots];
    for (const [x, y] of dots) {
      const key = `${x + 1},${y}`;
      if (seen.has(key) || original.has(`${x + 2},${y}`)) continue;
      seen.add(key); out.push([x + 1, y]);
    }
    return out;
  };
  return { ...g, width: g.width + 1, body: thicken(g.body), marks: thicken(g.marks) };
}
function glyph(ch: string, height: number, rows?: readonly string[], bold = false): ReadableSignGlyph {
  const authored = readableSignGlyph(ch, height, rows);
  if (authored) return bold && height >= 12 ? embolden(authored) : authored;
  const key = `${height}:${ch}`, cached = fallback.get(key);
  if (cached) return cached;
  const [canvas, c] = makeCanvas(height + 4, height + 5);
  c.font = `700 ${height}px "Hiragino Sans", "Yu Gothic", sans-serif`;
  c.textBaseline = 'top'; c.fillStyle = '#fff'; c.fillText(ch, 1, 0);
  const pixels = c.getImageData(0, 0, canvas.width, canvas.height).data, body: [number, number][] = [];
  for (let y = 0; y < canvas.height; y++) for (let x = 0; x < canvas.width; x++)
    if (pixels[(y * canvas.width + x) * 4 + 3] >= 100) body.push([x, y]);
  const left = body.length ? Math.min(...body.map(([x]) => x)) : 0;
  const top = body.length ? Math.min(...body.map(([, y]) => y)) : 0;
  const result = { width: body.length ? Math.max(...body.map(([x]) => x)) - left + 1 : height,
    height: body.length ? Math.max(...body.map(([, y]) => y)) - top + 1 : height,
    body: body.map(([x, y]) => [x - left, y - top] as [number, number]), marks: [] };
  fallback.set(key, result);
  return result;
}

/** Glyph centres follow the wall. Individual strokes remain upright, with no face-wide flattening. */
export function drawProjectedSignText(c: C2D, text: string, center: number, top: number,
  project: SignTextProjection, style: ProjectedSignStyle): void {
  if (!text) return;
  const gap = style.gap ?? 2;
  const letters = [...text];
  if (style.reverse) letters.reverse();
  let height = style.fontSize ?? 12;
  let chars = letters.map(ch => glyph(ch, height, style.glyphs?.[ch], style.bold));
  const textWidth = () => chars.reduce((sum, ch) => sum + ch.width, 0) + (chars.length - 1) * gap;
  while (style.maxWidth !== undefined && textWidth() > style.maxWidth && height > 7) {
    height--; chars = letters.map(ch => glyph(ch, height, style.glyphs?.[ch], style.bold));
  }
  let left = center - textWidth() / 2;
  for (const ch of chars) {
    const at = project(left + ch.width / 2, top + ch.height / 2);
    const x = Math.round(at.x - ch.width / 2), y = Math.round(at.y - ch.height / 2);
    for (const [dx, dy] of [...ch.body, ...ch.marks]) R(c, style.ink, x + dx, y + dy, 1, 1);
    left += ch.width + gap;
  }
}

/** Attach only the text path; rectangles, windows and boards retain their normal wall projection. */
export function registerProjectedSignText(face: C2D, canvas: C2D, project: SignTextProjection): void {
  // 建物の看板は、ほかの太い字に合わせて手描きの字も太字にする（2026-12-08 のテストプレイの指摘）。
  registerSignTextRenderer(face, (text, center, y, ink, style) =>
    drawProjectedSignText(canvas, text, center, y, project, { ink, fontSize: style.fontSize ?? 12, bold: style.bold ?? true, maxWidth: style.maxWidth }));
}
