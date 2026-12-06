// PR #243 のスクリーンショット：高校受験の日の高校の入口（受付係）と教室（受験番号の席）。開発サーバーを起動してから実行する。
// 受験の当日の配置（ストーリーの体験の placements）を入れてから、教室の入口から入った位置で撮る。
import path from 'node:path';
import { createRequire } from 'node:module';

const { chromium } = createRequire(new URL('../../../game/package.json', import.meta.url))('playwright');
const base = process.env.SLG_URL ?? 'http://127.0.0.1:5173/';
const prefix = process.env.CAPTURE_PREFIX ?? '';
const out = import.meta.dirname;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 900, height: 600 } });
await page.goto(new URL('?skipOpening=1', base).href);
await page.waitForFunction(() => !!window.__slg?.game);
await page.evaluate(async () => {
  const { STORY_PLACES } = await import('/src/story/config.ts');
  const { JH_ADMISSIONS } = await import('/src/story/experience/jh-admissions.ts');
  const { jhAdmissionsRegistration } = await import('/src/story/experience/jh-registration.ts');
  const { activeExperiencePlacements, installExperiencePlacements } = await import('/src/story/experience/registry.ts');
  const { LifeState } = await import('/src/events/life-state.ts');
  const module = jhAdmissionsRegistration({ juniorHigh: STORY_PLACES.juniorHigh, highSchool: STORY_PLACES.highSchool });
  const placements = activeExperiencePlacements(module.placements, { stageId: 'junior-high', stepId: JH_ADMISSIONS.exam }, new LifeState());
  installExperiencePlacements(window.__slg.game.world, placements);
  window.__slg.game.warp({ areaId: 'high-school-corridor-1f', x: 12, y: 6, facing: 'up' });
});
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(out, `${prefix}entrance.png`) });
await page.evaluate(() => window.__slg.game.warp({ areaId: 'high-school-interior', x: 9, y: 12, facing: 'up' }));
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(out, `${prefix}exam-room.png`) });
await browser.close();
