// PR のスクリーンショット：総合実務科に進んだ高校の初日。駅前広場で同級生（ミオ）に会う前・会った後と、教室に着いたところ。
// ストーリーの体験の配置（placements）を各段階で入れて撮る。開発サーバーを起動してから実行する。
// 使い方: SLG_URL=http://127.0.0.1:5173/ CAPTURE_PREFIX=before- node capture.mjs
import path from 'node:path';
import { createRequire } from 'node:module';

const { chromium } = createRequire(new URL('../../../game/package.json', import.meta.url))('playwright');
const base = process.env.SLG_URL ?? 'http://127.0.0.1:5173/';
const prefix = process.env.CAPTURE_PREFIX ?? '';
const out = import.meta.dirname;
const browser = await chromium.launch();
const shots = [
  ['plaza-meet', 'meet', null],
  ['plaza-after', 'classroom', null],
  ['classroom', 'classroom', { areaId: 'high-school-interior', x: 9, y: 12, facing: 'up' }],
];
for (const [name, step, warp] of shots) {
  const page = await browser.newPage({ viewport: { width: 900, height: 600 } });
  await page.goto(new URL('?skipOpening=1', base).href);
  await page.waitForFunction(() => !!window.__slg?.game);
  await page.evaluate(async ({ step, warp }) => {
    const { STORY_PLACES } = await import('/src/story/config.ts');
    const { jhEnrollmentFlag } = await import('/src/story/experience/jh-admissions.ts');
    const { jhAdmissionsRegistration } = await import('/src/story/experience/jh-registration.ts');
    const { activeExperiencePlacements, installExperiencePlacements } = await import('/src/story/experience/registry.ts');
    const { LifeState } = await import('/src/events/life-state.ts');
    const life = new LifeState();
    life.apply([{ kind: 'flag', flag: jhEnrollmentFlag('applied') }]);
    const module = jhAdmissionsRegistration(STORY_PLACES);
    const placements = activeExperiencePlacements(module.placements, { stageId: 'high-school', stepId: `story.hs.arrival.applied.${step}` }, life);
    installExperiencePlacements(window.__slg.game.world, placements);
    const plaza = module.placements.find(p => p.interaction.id === 'story.hs.arrival.applied.meet');
    window.__slg.game.warp(warp ?? { areaId: plaza.areaId, x: plaza.interaction.x, y: plaza.interaction.y + 2, facing: 'up' });
  }, { step, warp });
  await page.waitForTimeout(800);
  await page.screenshot({ path: path.join(out, `${prefix}${name}.png`) });
  await page.close();
}
await browser.close();
