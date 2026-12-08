/**
 * パソコン画面の横に出すスマホ（会社指定の認証アプリ）と、画面に出す二次元コード。
 * 確認コードはゲーム内で作った乱数で、実在の認証方式・サービスとはつながらない。
 */
import { deskButton, h } from './desktop';

/** 見た目だけの二次元コード（決まった模様）。読み取りはゲーム内のスマホだけが行う。 */
export function fakeQr(seed: string, size = 148): HTMLCanvasElement {
  const cells = 25;
  const canvas = h('canvas');
  canvas.width = cells;
  canvas.height = cells;
  canvas.style.width = `${size}px`;
  canvas.style.height = `${size}px`;
  canvas.style.imageRendering = 'pixelated';
  canvas.style.background = '#fff';
  canvas.style.padding = '6px';
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', '認証アプリで読み取る二次元コード');
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  let hash = 0;
  for (const char of seed) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  const random = () => { hash = (hash * 1103515245 + 12345) >>> 0; return hash / 2 ** 32; };
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, cells, cells);
  ctx.fillStyle = '#111';
  for (let y = 0; y < cells; y++) for (let x = 0; x < cells; x++) if (random() < 0.47) ctx.fillRect(x, y, 1, 1);
  for (const [fx, fy] of [[0, 0], [cells - 7, 0], [0, cells - 7]]) {
    ctx.fillStyle = '#fff'; ctx.fillRect(fx - (fx ? 1 : 0), fy - (fy ? 1 : 0), 8, 8);
    ctx.fillStyle = '#111'; ctx.fillRect(fx, fy, 7, 7);
    ctx.fillStyle = '#fff'; ctx.fillRect(fx + 1, fy + 1, 5, 5);
    ctx.fillStyle = '#111'; ctx.fillRect(fx + 2, fy + 2, 3, 3);
  }
  return canvas;
}

export interface AuthPhone {
  root: HTMLElement;
  /** 今表示している確認コード（1つ前のコードもしばらく受け付ける）。 */
  accepts(code: string): boolean;
  readonly registered: boolean;
  destroy(): void;
}

/** 認証アプリ入りのスマホ。「二次元コードを読み取る」でアカウントが追加され、30秒ごとにコードが変わる。 */
export function authPhone(options: { app: string; account: string; canScan(): boolean; onScanned?(): void }): AuthPhone {
  const root = h('aside', 'desk-phone');
  root.setAttribute('aria-label', `スマホ：${options.app}`);
  const screen = h('div', 'desk-phone-screen');
  root.append(h('div', 'desk-phone-title', '自分のスマホ'), screen);
  let registered = false;
  let codes: string[] = [];
  let timer = 0;
  let started = 0;
  const newCode = () => String(Math.floor(Math.random() * 1_000_000)).padStart(6, '0');
  const draw = () => {
    if (!registered) {
      const status = h('p', 'web-muted', 'アカウントはまだありません。');
      status.setAttribute('role', 'status');
      const scan = deskButton('＋ 二次元コードを読み取る', () => {
        if (!options.canScan()) { status.textContent = 'カメラに読み取れる二次元コードが映っていません。パソコンの画面に表示してから読み取ろう。'; return; }
        registered = true;
        codes = [newCode()];
        started = Date.now();
        options.onScanned?.();
        draw();
        timer = window.setInterval(tick, 1000);
      }, 'desk-btn is-primary');
      scan.dataset.authScan = '';
      screen.replaceChildren(h('h3', '', options.app), status, scan);
      return;
    }
    const code = h('p', 'desk-phone-code', `${codes[0].slice(0, 3)} ${codes[0].slice(3)}`);
    code.dataset.authCode = codes[0];
    const bar = h('div', 'desk-phone-bar');
    const fill = h('span');
    const left = 30 - Math.floor((Date.now() - started) / 1000) % 30;
    fill.style.width = `${(left / 30) * 100}%`;
    bar.append(fill);
    screen.replaceChildren(h('h3', '', options.app), h('p', 'web-muted', options.account), code, bar,
      h('p', 'web-muted', `あと ${left} 秒で新しいコードに変わります。`));
  };
  const tick = () => {
    if (!root.isConnected) { window.clearInterval(timer); return; }
    if ((Date.now() - started) / 1000 >= 30) { started = Date.now(); codes = [newCode(), codes[0]]; }
    draw();
  };
  draw();
  return {
    root,
    get registered() { return registered; },
    accepts: code => registered && codes.includes(code.replace(/\s/g, '')),
    destroy: () => { window.clearInterval(timer); root.remove(); },
  };
}
