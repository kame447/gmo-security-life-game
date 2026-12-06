import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';

const url = process.env.SLG_URL ?? 'http://127.0.0.1:5173';
const shots = process.env.SLG_SHOTS;
if (shots) await mkdir(shots, { recursive: true });
const browser = await chromium.launch({ headless: true });
try {
  for (const [name, options] of [
    ['desktop', { viewport: { width: 1280, height: 800 } }],
    ['portrait', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }],
  ]) {
    const context = await browser.newContext(options);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(url + '/?skipOpening=1&localReview=event-hs-trip-photo', { waitUntil: 'networkidle' });
    await page.waitForFunction(() => !!window.__slg?.game.dialog);
    const snapshot = () => page.evaluate(() => structuredClone(window.__slg.game.dialog));
    const history = page.locator('#dialog-log');
    const before = await snapshot();
    await page.locator('#btn-log').click();
    await history.waitFor({ state: 'visible' });
    assert.ok((await history.textContent()).includes(before.lines[before.index]));
    await page.keyboard.press('Space');
    assert.deepEqual(await snapshot(), before);
    if (shots) await page.screenshot({ path: shots + '/' + name + '-conversation.png' });
    await history.getByRole('button', { name: 'とじる' }).click();
    await history.waitFor({ state: 'hidden' });
    assert.deepEqual(await snapshot(), before);
    for (let i = 0; i < 12 && !(await page.locator('#life-choice').isVisible()); i++) {
      await page.keyboard.press('KeyZ');
      await page.waitForTimeout(60);
    }
    const choices = page.locator('#life-choice');
    await choices.waitFor({ state: 'visible' });
    await page.keyboard.press('ArrowDown');
    const selected = await choices.locator('[aria-current="true"]').getAttribute('data-choice-id');
    const question = await snapshot();
    const prior = await page.evaluate(() => structuredClone(window.__slgStory.choices));
    // A focused choice must not swallow the history shortcut.
    if (name === 'desktop') await page.keyboard.press('KeyL');
    else await page.locator('#btn-log').click();
    await history.waitFor({ state: 'visible' });
    assert.equal(await choices.isVisible(), false);
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('Space');
    assert.deepEqual(await snapshot(), question);
    assert.deepEqual(await page.evaluate(() => structuredClone(window.__slgStory.choices)), prior);
    if (shots) await page.screenshot({ path: shots + '/' + name + '-choice-history.png' });
    await history.getByRole('button', { name: 'とじる' }).click();
    await history.waitFor({ state: 'hidden' });
    await choices.waitFor({ state: 'visible' });
    assert.equal(await choices.locator('[aria-current="true"]').getAttribute('data-choice-id'), selected);
    assert.deepEqual(await snapshot(), question);
    assert.deepEqual(errors, []);
    if (shots) await page.screenshot({ path: shots + '/' + name + '-resumed-choice.png' });
    await context.close();
    console.log('PASS ' + name + ': dialogue and choice history / input isolation / resume');
  }
} finally {
  await browser.close();
}
