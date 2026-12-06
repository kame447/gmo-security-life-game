import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';

const base = process.env.SLG_URL ?? 'http://127.0.0.1:5173';
const shots = process.env.SLG_SHOTS;
if (shots) await mkdir(shots, { recursive: true });
const browser = await chromium.launch();

const cases = [
  { platform: 'desktop', viewport: { width: 1280, height: 800 }, school: 'jh', choice: 'ask', reason: '理科の観察を先生と振り返った' },
  { platform: 'touch', viewport: { width: 390, height: 844 }, school: 'hs', choice: 'group', reason: '文章題を友達と解き直した' },
];

async function verifyStudy({ platform, viewport, school, choice, reason }) {
  const touch = platform === 'touch';
  const context = await browser.newContext({ viewport, hasTouch: touch, isMobile: touch, reducedMotion: 'reduce' });
  try {
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const select = locator => touch ? locator.tap() : locator.click();
    const dialog = page.locator('#dialog');
    await page.goto(new URL(`/?skipOpening=1&localReview=event-optional-${school}-study`, base).href);
    await dialog.waitFor();
    await select(dialog);
    await select(page.locator(`#life-choice [data-choice-id="${choice}"]`));
    await dialog.waitFor();
    await select(dialog);
    await dialog.filter({ hasText: `学力 +1（${reason}）` }).waitFor();
    await select(dialog);

    await select(page.locator('#btn-life-profile'));
    const profile = page.locator('#life-profile');
    await profile.waitFor();
    const ability = profile.locator('.life-profile-abilities div').filter({ has: page.getByText('学力', { exact: true }) });
    assert.equal(await ability.locator('dd').innerText(), '1');
    assert.match(await profile.locator('.life-profile-recent').innerText(), new RegExp(reason));
    if (shots) await page.screenshot({ path: join(shots, platform + '-study.png') });
    await page.reload();
    await page.locator('#local-event-review').getByText('この場面は選択済みです。', { exact: false }).waitFor();
    await select(page.locator('#btn-life-profile'));
    assert.equal(await ability.locator('dd').innerText(), '1');
    assert.deepEqual(errors, []);
    console.log(`PASS ${platform}: ${school} study outcome and saved study ability`);
  } finally {
    await context.close();
  }
}

try {
  for (const scenario of cases) await verifyStudy(scenario);
} finally { await browser.close(); }
