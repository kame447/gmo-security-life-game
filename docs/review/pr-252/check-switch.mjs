// 振り返り画面を開く・閉じるときの BGM の切り替えを、AudioContext の状態で確かめる（開発サーバーを 5252 番で起動してから実行。引数は画像の保存先）。
import { createRequire } from 'node:module';
const { chromium } = createRequire(new URL('../../../game/package.json', import.meta.url))('playwright');
const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const p = await b.newPage({ viewport: { width: 900, height: 600 } });
await p.addInitScript(() => {
  const Orig = window.AudioContext; window.__ctxs = [];
  window.AudioContext = class extends Orig { constructor(...a) { super(...a); window.__ctxs.push(this); } };
});
await p.goto('http://127.0.0.1:5252/?localReview=ending&skipOpening=1');
await p.waitForFunction(() => window.__slg?.game);
await p.waitForTimeout(800);
const states = () => p.evaluate(() => window.__ctxs.map(c => c.state).join(','));
await p.mouse.click(450, 300); await p.waitForTimeout(600);
console.log('after first click:', await states());
await p.keyboard.press('KeyR'); await p.waitForTimeout(800);
console.log('result open:', await states(), await p.evaluate(() => !document.querySelector('.story-result, #story-result')?.hidden));
await p.screenshot({ path: process.argv[2] });
await p.click('#story-result-close'); await p.waitForTimeout(800);
console.log('result closed:', await states());
await b.close();
