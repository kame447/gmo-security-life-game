import { EVENT_EVIDENCE, qrPattern, type EventEvidence, type EvidenceScene } from './event-evidence';
import './event-evidence.css';

const W = 160, H = 100;
const make = <K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text?: string): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

/** 外部画像は使わず、canvas に簡単な絵を描く。 */
function drawScene(ctx: CanvasRenderingContext2D, scene: EvidenceScene): void {
  const rect = (c: string, x: number, y: number, w: number, h: number): void => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };
  const text = (s: string, x: number, y: number, size: number, color: string): void => {
    ctx.fillStyle = color; ctx.font = `bold ${size}px sans-serif`; ctx.textBaseline = 'middle'; ctx.fillText(s, x, y);
  };
  ctx.imageSmoothingEnabled = false;
  if (scene === 'inn-room') {
    rect('#3b3350', 0, 0, W, H); rect('#8a6a46', 0, 70, W, 30); rect('#a98457', 0, 74, W, 2);
    rect('#f0e2bd', 8, 8, 64, 24); rect('#7a4a2a', 8, 8, 64, 3); rect('#7a4a2a', 8, 29, 64, 3);
    text('旅館ひなた', 14, 20, 12, '#4a2a14');
    rect('#e8e4f2', 30, 58, 100, 30); rect('#c9c2e0', 30, 80, 100, 8);
    rect('#f2c9a0', 62, 54, 26, 24); rect('#3a2a22', 60, 50, 30, 10);
    rect('#3a2a22', 69, 66, 5, 2); rect('#3a2a22', 78, 66, 5, 2); rect('#d98b84', 72, 72, 8, 2);
  } else if (scene === 'school-gate') {
    rect('#9fd3f0', 0, 0, W, 62); rect('#7fae5a', 0, 62, W, 38); rect('#c9c3b0', 0, 74, W, 26);
    rect('#8a8f98', 84, 36, 8, 50); rect('#8a8f98', 146, 36, 8, 50);
    rect('#f4f1e6', 86, 10, 66, 24); rect('#4a5a78', 86, 10, 66, 3);
    text('みなと高校', 92, 24, 12, '#243050');
    rect('#2c3e66', 52, 60, 32, 34); rect('#f2c9a0', 60, 40, 16, 18); rect('#3a2a22', 58, 36, 20, 8);
    rect('#ffffff', 56, 64, 22, 9); text('2-B 青木', 57, 68.5, 6, '#243050');
    rect('#ffd36e', 6, 14, 28, 18); text('文化祭', 9, 23, 9, '#7a3a14');
  } else {
    rect('#f4f1e6', 0, 0, W, H); rect('#dfe6f2', 0, 0, W, 14);
    text('プロフィール', 6, 7, 8, '#243050');
    rect('#ffffff', 6, 34, 84, 12); rect('#ffffff', 6, 49, 84, 12); rect('#ffffff', 6, 64, 84, 12);
    ctx.strokeStyle = '#9aa7c4'; ctx.lineWidth = 1;
    for (const y of [34, 49, 64]) ctx.strokeRect(6.5, y + 0.5, 83, 11);
    rect('#ffffff', 6, 16, 84, 12); ctx.strokeRect(6.5, 16.5, 83, 11);
    text('ひかり', 9, 22, 8, '#243050');
    text('誕生日 ▾', 9, 40, 8, '#6a7690'); text('ペットの名前 ▾', 9, 55, 8, '#6a7690'); text('出身中学 ▾', 9, 70, 8, '#6a7690');
    text('忘れたときの質問：ペットの名前', 6, 88, 8, '#7a3a14');
    // 見た目だけのQR
    const grid = qrPattern(); const cell = 2.5, ox = 96, oy = 14;
    rect('#ffffff', ox - 3, oy - 3, cell * 21 + 6, cell * 21 + 6);
    grid.forEach((row, y) => row.forEach((on, x) => { if (on) rect('#1a1a1a', ox + x * cell, oy + y * cell, cell, cell); }));
  }
}

/** 見て確かめるための簡易SNS画面。イベント ID に対応する内容がなければ null。 */
export function renderEventEvidence(eventId: string): HTMLElement | null {
  const data: EventEvidence | undefined = EVENT_EVIDENCE[eventId];
  if (!data) return null;
  const root = make('section', 'evidence');
  root.id = 'event-evidence';
  root.setAttribute('aria-label', `${data.heading}（見た目だけの試作）`);
  root.append(make('div', 'evidence-heading', data.heading));
  root.append(make('div', 'evidence-author', `投稿者：${data.author}`));

  const frame = make('div', 'evidence-photo');
  const canvas = make('canvas');
  canvas.width = W; canvas.height = H;
  canvas.setAttribute('role', 'img'); canvas.setAttribute('aria-label', data.photoAlt);
  const ctx = canvas.getContext('2d');
  if (ctx) drawScene(ctx, data.scene);
  frame.append(canvas);
  data.clues.forEach((clue, i) => {
    const mark = make('span', 'evidence-mark');
    Object.assign(mark.style, { left: `${clue.box.x}%`, top: `${clue.box.y}%`, width: `${clue.box.w}%`, height: `${clue.box.h}%` });
    mark.dataset.clue = clue.id; mark.title = `${clue.label}：${clue.alt}`;
    mark.append(make('b', '', String(i + 1)));
    frame.append(mark);
  });
  root.append(frame);

  root.append(make('p', 'evidence-caption', data.caption));
  const meta = make('ul', 'evidence-meta');
  meta.append(make('li', 'evidence-visibility', `公開範囲：${data.visibility}`));
  if (data.tag) meta.append(make('li', '', data.tag));
  root.append(meta);

  const clues = make('ol', 'evidence-clues');
  clues.setAttribute('aria-label', '写真から分かること');
  data.clues.forEach(clue => {
    const item = make('li');
    item.dataset.clue = clue.id;
    item.append(make('strong', '', clue.label), make('span', '', `：${clue.alt}`));
    clues.append(item);
  });
  root.append(clues);
  root.append(make('p', 'evidence-note', '※ 架空のSNSの見た目だけの試作です。通信はしません。'));
  return root;
}
