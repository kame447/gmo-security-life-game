import assert from 'node:assert/strict';

/** Exercise the same NPC interaction as regular play, starting at the review's home fixture. */
export async function beginBicycleReview(page, onAdvice = async () => {}) {
  await page.waitForFunction(() => !!window.__slg?.game && !window.__slg.renderer.stats.fading);
  const initial = await page.evaluate(() => ({ area: window.__slg.game.player.areaId, ready: window.__slgStory.canOrderBicycle,
    phone: window.__slg.game.phone.isOpen, target: window.__slg.game.facingInteraction()?.eventKey }));
  assert.deepEqual(initial, { area: 'home-family-interior', ready: false, phone: false, target: 'home.mother' });
  await page.locator('#view').focus();
  await page.keyboard.press('KeyZ');
  await page.waitForFunction(() => window.__slg.game.dialog?.lines.some(line => line.includes('口コミや評判')));
  assert.equal(await page.evaluate(() => window.__slg.game.phone.chatThreads.some(t => t.id === 'mother')), false);
  for (let n = 0; n < 10; n++) {
    const before = await page.evaluate(() => window.__slg.game.dialog);
    if (!before) break;
    if (before.lines[before.index]?.includes('口コミや評判')) await onAdvice();
    await page.keyboard.press('KeyZ');
    await page.waitForFunction(index => !window.__slg.game.dialog || window.__slg.game.dialog.index !== index, before.index);
  }
  assert.equal(await page.evaluate(() => window.__slgStory.canOrderBicycle && !window.__slg.game.dialog), true);
  await page.locator('#btn-phone').click();
  await page.locator('[data-app="web"]').click();
}
