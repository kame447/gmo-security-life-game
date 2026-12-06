// PR #197 の動画：歩きと走りを並べた拡大アニメーションと、実画面で走り回る様子を録画し、mp4 と GIF にする。
// 開発サーバーを起動してから実行する。ffmpeg が必要。
import { execFileSync } from 'node:child_process';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const { chromium } = createRequire(new URL('../../../game/package.json', import.meta.url))('playwright');
const base = process.env.SLG_URL ?? 'http://127.0.0.1:5173/';
const out = import.meta.dirname;
const temp = await mkdtemp(path.join(tmpdir(), 'pr197-video-'));
const browser = await chromium.launch();

async function record(name, size, play, gif) {
  const dir = path.join(temp, name);
  const context = await browser.newContext({ viewport: size, recordVideo: { dir, size } });
  const page = await context.newPage();
  await play(page);
  await context.close();
  const [file] = await readdir(dir);
  const webm = path.join(dir, file);
  const ffmpeg = (...args) => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...args]);
  ffmpeg('-i', webm, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', path.join(out, `${name}.mp4`));
  // PR 本文にそのまま表示する GIF。正確な速さは mp4 で確かめる。
  ffmpeg('-i', webm, '-vf', `fps=${gif.fps},scale=${gif.width}:-1:flags=neighbor,split[a][b];[a]palettegen=max_colors=64[p];[b][p]paletteuse=dither=none`, path.join(out, `${name}.gif`));
}

// 1. 拡大：上段は歩き（0.15 秒ごと）、中段は走り（0.09 秒ごと、ゲームと同じ速さ）、下段は走りをゆっくり（0.4 秒ごと）。
await record('run-closeup', { width: 720, height: 600 }, async page => {
  await page.goto(new URL('editor.html', base).href);
  await page.evaluate(async () => {
    const { playerSprite } = await import('/src/render/sprites.ts');
    const { RUN_CYCLE } = await import('/src/render/player-sprite.ts');
    const { DEFAULT_APPEARANCE } = await import('/src/core/appearance.ts');
    document.body.innerHTML = '<canvas id="v" width="720" height="600"></canvas>';
    document.body.style.cssText = 'margin:0;background:#e9e3d3';
    const c = document.getElementById('v').getContext('2d');
    c.imageSmoothingEnabled = false;
    const rows = [['歩き', 0.15, [1, 2]], ['走り', 0.09, RUN_CYCLE], ['走り（ゆっくり）', 0.4, RUN_CYCLE]];
    const start = performance.now();
    const draw = now => {
      const t = (now - start) / 1000;
      c.fillStyle = '#e9e3d3'; c.fillRect(0, 0, 720, 600);
      c.font = 'bold 22px sans-serif'; c.fillStyle = '#2b2420';
      rows.forEach(([label, step, cycle], row) => {
        const y = 20 + row * 195;
        c.fillText(label, 16, y + 100);
        const frame = cycle[Math.floor(t / step) % cycle.length];
        ['right', 'down', 'up'].forEach((facing, col) => {
          const sprite = playerSprite(DEFAULT_APPEARANCE, facing, frame);
          c.drawImage(sprite.canvas, 230 + col * 160, y, sprite.canvas.width * 6, sprite.canvas.height * 6);
        });
      });
      requestAnimationFrame(draw);
    };
    requestAnimationFrame(draw);
  });
  await page.waitForTimeout(5000);
}, { fps: 25, width: 480 });

// 2. 実画面：Shift を押しながら下・左・上・右へ走り、最後に少し歩く。
await record('run-ingame', { width: 640, height: 400 }, async page => {
  await page.goto(new URL('?skipOpening=1', base).href);
  await page.waitForFunction(() => !!window.__slg?.game);
  await page.waitForTimeout(500); await page.locator('#view').click();
  await page.keyboard.down('Shift');
  for (const [key, ms] of [['ArrowDown', 900], ['ArrowLeft', 900], ['ArrowUp', 900], ['ArrowRight', 500]]) {
    await page.keyboard.down(key); await page.waitForTimeout(ms); await page.keyboard.up(key);
  }
  await page.keyboard.up('Shift');
  await page.keyboard.down('ArrowLeft'); await page.waitForTimeout(1200); await page.keyboard.up('ArrowLeft');
  await page.waitForTimeout(400);
}, { fps: 20, width: 400 });

await browser.close();
await rm(temp, { recursive: true, force: true });
