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
}

const fallback = new Map<string, ReadableSignGlyph>();
function glyph(ch: string, height: number, rows?: readonly string[]): ReadableSignGlyph {
  const authored = readableSignGlyph(ch, height, rows);
  if (authored) return authored;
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
  let chars = letters.map(ch => glyph(ch, height, style.glyphs?.[ch]));
  const textWidth = () => chars.reduce((sum, ch) => sum + ch.width, 0) + (chars.length - 1) * gap;
  while (style.maxWidth !== undefined && textWidth() > style.maxWidth && height > 7) {
    height--; chars = letters.map(ch => glyph(ch, height, style.glyphs?.[ch]));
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
  registerSignTextRenderer(face, (text, center, y, ink, style) =>
    drawProjectedSignText(canvas, text, center, y, project, { ink, fontSize: style.fontSize ?? 12 }));
}
