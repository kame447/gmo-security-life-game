// PR #166 のスクリーンショット：高校・大学・会社の NPC の見た目の一覧と、各部屋の実画面（開発サーバーを起動してから実行）。
import path from 'node:path';
import { createRequire } from 'node:module';

const { chromium } = createRequire(new URL('../../../game/package.json', import.meta.url))('playwright');
const base = process.env.SLG_URL ?? 'http://127.0.0.1:5173/';
const out = import.meta.dirname;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1100, height: 520 } });
await page.goto(new URL('editor.html', base).href);
await page.evaluate(async () => {
  const { drawNpc, NPC_W, NPC_H } = await import('/src/render/npc-sprite.ts');
  const groups = [
    ['以前（使い回し）', ['teacher', 'classmate', 'friend', 'classmate-seated', 'friend-seated']],
    ['高校', ['hs-teacher', 'hs-student', 'hs-student-girl', 'hs-student-seated', 'hs-student-girl-seated']],
    ['大学', ['professor', 'univ-student', 'univ-student-girl']],
    ['会社', ['office-senior', 'office-worker', 'office-worker-2', 'office-junior']],
  ];
  const scale = 4, cell = NPC_W * scale + 28;
  document.body.innerHTML = '';
  document.body.style.cssText = 'margin:0;background:#e9e3d3;font:14px sans-serif;color:#2b2420';
  for (const [label, ids] of groups) {
    const row = document.createElement('div');
    row.style.cssText = 'display:flex;align-items:flex-end;gap:4px;padding:6px 12px';
    const title = document.createElement('div');
    title.textContent = label; title.style.cssText = 'width:130px;font-weight:bold';
    row.append(title);
    for (const id of ids) for (const facing of ['down', 'left']) {
      const canvas = document.createElement('canvas');
      canvas.width = NPC_W * scale; canvas.height = NPC_H * scale; canvas.style.margin = '0 6px';
      const c = canvas.getContext('2d');
      c.imageSmoothingEnabled = false; c.scale(scale, scale);
      drawNpc(c, id, facing, 0);
      canvas.title = id;
      row.append(canvas);
    }
    document.body.append(row);
  }
});
await page.screenshot({ path: path.join(out, 'npc-sheet.png'), fullPage: true });

// 各部屋の実画面。デバッグ用の __slg からその部屋の入口へ移動して撮る。
const game = await browser.newPage({ viewport: { width: 1100, height: 720 } });
await game.goto(new URL('?skipOpening=1', base).href);
await game.waitForFunction(() => !!window.__slg?.game);
for (const [name, areaId] of [['high-school', 'high-school-interior'], ['high-school-2-2', 'high-school-classroom-2-2'], ['university', 'university-interior'], ['office', 'office-interior']]) {
  await game.evaluate(id => {
    const g = window.__slg.game;
    const area = g.world.areas.get(id);
    g.warp({ areaId: id, x: Math.floor(area.width / 2), y: area.height - 2, facing: 'up' });
  }, areaId);
  await game.waitForTimeout(600);
  await game.screenshot({ path: path.join(out, `${name}.png`) });
}
await browser.close();
