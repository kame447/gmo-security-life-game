import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';

const url = new URL(process.env.SLG_URL || 'http://127.0.0.1:5173');
url.search = '';
const shots = process.env.SLG_SHOTS;
if (shots) await mkdir(shots, { recursive: true });
const browser = await chromium.launch({ headless: true });
const saveKey = 'slg-map-save-v1';
const openingButton = (page, mode) => page.locator(`#opening-menu [data-id="${mode}"]`);
const dialog = page => page.locator('#character-create');
const next = page => dialog(page).getByRole('button', { name: 'つぎへ' });
const start = page => dialog(page).getByRole('button', { name: 'この主人公ではじめる' });

async function title(page) {
  await page.goto(url.href);
  await openingButton(page, 'new').waitFor({ state: 'visible' });
}

async function storage(page) {
  return page.evaluate(key => ({ active: localStorage.getItem(key), recovery: localStorage.getItem(`${key}.recovery-v1`) }), saveKey);
}

async function newSave(page, gender) {
  await page.waitForFunction(({ key, gender }) => {
    const raw = localStorage.getItem(key);
    return !!window.__slg?.game && raw && JSON.parse(raw).life?.profile?.gender === gender;
  }, { key: saveKey, gender });
  return JSON.parse((await storage(page)).active);
}

async function choose(page, group, label, touch = false) {
  const option = dialog(page).getByRole('group', { name: group }).locator('label', { hasText: label });
  await (touch ? option.tap() : option.click());
  assert.equal(await option.locator('input').isChecked(), true);
}

async function confirmReplacement(page, decision) {
  const pending = page.waitForEvent('dialog');
  const click = start(page).click();
  const prompt = await pending;
  assert.match(prompt.message(), /今の保存を復元ポイントに残して/);
  await prompt[decision]();
  await click;
}

let legacyRecord;
try {
  const desktop = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
  try {
    const page = await desktop.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await title(page);
    assert.equal(await openingButton(page, 'continue').isDisabled(), true);
    await page.keyboard.press('Enter');
    // The name comes first; Enter in the field moves on to the gender.
    await dialog(page).getByRole('heading', { name: '名前を決める' }).waitFor();
    await page.keyboard.type('ミカ<b>');
    await page.keyboard.press('Enter');
    await dialog(page).getByRole('heading', { name: '性別を選ぶ' }).waitFor();

    const canvas = dialog(page).locator('canvas');
    const boyPreview = await canvas.evaluate(node => node.toDataURL());
    await page.keyboard.press('Tab');
    await page.keyboard.press('ArrowDown');
    assert.equal(await dialog(page).getByRole('radio', { name: '女の子' }).isChecked(), true);
    const girlPreview = await canvas.evaluate(node => node.toDataURL());
    assert.notEqual(girlPreview, boyPreview);
    // タイトルへ戻る → もどる（名前へ）→ つぎへ
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    await dialog(page).getByRole('heading', { name: '性格を選ぶ' }).waitFor();
    await choose(page, '性格', '好奇心旺盛');
    assert.match(await dialog(page).getByRole('row', { name: /創造力/ }).innerText(), /2 \(\+1\).*125%/s);
    assert.match(await dialog(page).getByRole('row', { name: /生活力/ }).innerText(), /0 \(-1\).*75%/s);
    if (shots) await page.screenshot({ path: join(shots, 'create-desktop.png') });
    await page.keyboard.press('Escape');
    await dialog(page).getByRole('heading', { name: '性別を選ぶ' }).waitFor();
    assert.equal(await dialog(page).getByRole('radio', { name: '女の子' }).isChecked(), true);
    await next(page).click();
    assert.equal(await dialog(page).getByRole('radio', { name: '好奇心旺盛' }).isChecked(), true);
    await next(page).click();
    await dialog(page).getByRole('heading', { name: '主人公を確認する' }).waitFor();
    await start(page).focus();
    await page.keyboard.press('Enter');
    const girl = await newSave(page, 'female');
    assert.deepEqual(girl.life.profile, { gender: 'female', personality: 'curious' });
    assert.equal(girl.life.progress.abilities.creativity, 2);
    assert.equal(girl.appearance.silhouette, 'type-b');
    assert.equal(girl.appearance.hairStyle, 'bob');
    assert.equal(girl.areaId, 'home-family-2f');
    assert.equal(girl.story.playerName, 'ミカb');
    assert.equal(girlPreview, await page.evaluate(async () => {
      const { projectedPlayerSprite } = await import('/src/render/people/isometric.ts');
      const sprite = projectedPlayerSprite(window.__slg.game.appearance,
        { heading: 'sw', action: 'idle', frame: 0, stage: 'childhood' });
      const preview = document.createElement('canvas');
      preview.width = 36; preview.height = 40;
      const context = preview.getContext('2d');
      context.imageSmoothingEnabled = false;
      context.drawImage(sprite.canvas, 18 + sprite.ox, 36 + sprite.oy);
      return preview.toDataURL();
    }));
    legacyRecord = { ...girl };
    delete legacyRecord.life;
    console.log('PASS keyboard selection, back, personality effects, and preview pixels');

    await title(page);
    const before = await storage(page);
    await openingButton(page, 'new').click();
    await next(page).click();
    await next(page).click();
    await choose(page, '性格', '行動派');
    await dialog(page).getByRole('button', { name: 'タイトルへ戻る' }).click();
    await dialog(page).waitFor({ state: 'hidden' });
    assert.deepEqual(await storage(page), before);
    assert.equal(await page.evaluate(() => Boolean(window.__slg?.game)), false);

    await openingButton(page, 'new').click();
    assert.equal(await dialog(page).locator('#character-name').inputValue(), '');
    await next(page).click();
    assert.equal(await dialog(page).getByRole('radio', { name: '男の子' }).isChecked(), true);
    await next(page).click();
    assert.equal(await dialog(page).getByRole('radio', { name: 'バランス型' }).isChecked(), true);
    await choose(page, '性格', '好奇心旺盛');
    await next(page).click();
    await confirmReplacement(page, 'dismiss');
    assert.equal(await dialog(page).isVisible(), true);
    assert.deepEqual(await storage(page), before);
    await confirmReplacement(page, 'accept');
    const boy = await newSave(page, 'male');
    assert.deepEqual(boy.life.profile, { gender: 'male', personality: 'curious' });
    assert.equal(boy.appearance.silhouette, 'type-a');
    assert.deepEqual(boy.life.progress.abilities, girl.life.progress.abilities);
    assert.ok(JSON.parse((await storage(page)).recovery).points.some(point => point.raw === before.active));
    console.log('PASS cancellation preserves saves, replacement keeps recovery, and ability values match by gender');

    await title(page);
    await openingButton(page, 'continue').click();
    const resumed = await newSave(page, 'male');
    assert.equal(await dialog(page).isHidden(), true);
    assert.deepEqual(resumed.life.profile, boy.life.profile);
    assert.deepEqual(resumed.life.progress.abilities, boy.life.progress.abilities);
    assert.deepEqual(await page.evaluate(() => window.__slg.game.appearance), boy.appearance);
    await page.locator('#btn-avatar').click();
    // 体の形は性別で決まるので「かたち」の行はなく、ほかの項目を変えても男の子はタイプAのまま。
    assert.equal(await page.locator('#avatar-panel [data-field="silhouette"]').count(), 0);
    await page.locator('#avatar-panel [data-field="hairColor"] [data-step="1"]').click();
    await page.locator('#avatar-ok').click();
    const changedLook = await newSave(page, 'male');
    assert.equal(changedLook.appearance.silhouette, 'type-a');
    assert.notEqual(changedLook.appearance.hairColor, boy.appearance.hairColor);
    assert.deepEqual(changedLook.life.profile, boy.life.profile);
    assert.deepEqual(changedLook.life.progress.abilities, boy.life.progress.abilities);
    assert.deepEqual(errors, []);
    console.log('PASS continue restores the character and appearance can still be edited');
  } finally {
    await desktop.close();
  }

  const legacy = await browser.newContext({ reducedMotion: 'reduce' });
  try {
    await legacy.addInitScript(({ key, record }) => localStorage.setItem(key, JSON.stringify(record)),
      { key: saveKey, record: legacyRecord });
    const page = await legacy.newPage();
    await title(page);
    await openingButton(page, 'continue').click();
    await page.waitForFunction(() => !!window.__slg?.game);
    assert.equal(await dialog(page).isHidden(), true);
    assert.deepEqual(await page.evaluate(() => window.__slg.game.appearance), legacyRecord.appearance);
    assert.equal(JSON.parse((await storage(page)).active).life?.profile, undefined);
    console.log('PASS legacy continue skips creation and keeps the saved appearance');
  } finally {
    await legacy.close();
  }

  for (const { name, width, height } of [
    { name: 'mobile', width: 390, height: 844 },
    { name: 'narrow', width: 320, height: 568 },
  ]) {
    const mobile = await browser.newContext({ viewport: { width, height }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
    try {
      const page = await mobile.newPage();
      await title(page);
      await openingButton(page, 'new').tap();
      await next(page).tap();
      await choose(page, '性別', '女の子', true);
      await next(page).tap();
      await choose(page, '性格', 'コツコツ型', true);
      const contained = await dialog(page).evaluate(root => {
        const rect = root.getBoundingClientRect();
        const content = root.querySelector('.character-create__body');
        const buttons = [...root.querySelectorAll('button')].map(button => button.getBoundingClientRect());
        return rect.left >= 0 && rect.right <= innerWidth && rect.top >= 0 && rect.bottom <= innerHeight &&
          content.scrollWidth <= content.clientWidth && content.scrollHeight <= content.clientHeight &&
          buttons.every(button => button.height >= 44 && button.bottom <= innerHeight);
      });
      assert.equal(contained, true);
      if (shots) await page.screenshot({ path: join(shots, `create-${name}.png`) });
      await next(page).tap();
      await dialog(page).getByRole('button', { name: 'もどる' }).tap();
      assert.equal(await dialog(page).getByRole('radio', { name: 'コツコツ型' }).isChecked(), true);
      await next(page).tap();
      await start(page).tap();
      const save = await newSave(page, 'female');
      assert.equal(save.life.profile.personality, 'steady');
      console.log(`PASS touch at ${width}×${height}: visible controls, back, and game start`);
    } finally {
      await mobile.close();
    }
  }
} finally {
  await browser.close();
}
