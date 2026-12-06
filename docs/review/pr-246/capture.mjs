// 看板の文字のスクリーンショット：町の駅の構内（のりば・おりば）と隣町高校の正面（開発サーバーを起動してから実行。引数は保存先と名前の先頭）。
import { createRequire } from 'node:module';
const { chromium } = createRequire(new URL('../../../game/package.json', import.meta.url))('playwright');
const out = process.argv[2], prefix = process.argv[3] ?? '';
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 900, height: 560 } });
await p.goto('http://127.0.0.1:5245/?skipOpening=1'); await p.waitForFunction(() => !!window.__slg?.game);
const spots = await p.evaluate(() => {
  const w = window.__slg.game.world, res = [];
  const st = w.areas.get('station-main-interior'); const sign = st.def.objects.find(o => /board|alight|sign/.test(o.kind)) ;
  res.push(['station', 'station-main-interior', 17, 9]);
  const nb = w.areas.get('town-neighbor'); const hs = nb.def.objects.find(o => o.facilityId === 'high-school' && o.kind !== 'sign');
  if (hs) res.push(['highschool', 'town-neighbor', hs.x + Math.floor(hs.w / 2), hs.y + hs.h + 1]);
  return res;
});
for (const [name, areaId, x, y] of spots) {
  await p.evaluate(([a, x, y]) => window.__slg.game.warp({ areaId: a, x, y, facing: 'up' }), [areaId, x, y]);
  await p.waitForTimeout(600); await p.screenshot({ path: `${out}/${prefix}${name}.png` });
}
console.log(JSON.stringify(spots));
await b.close();
