// 公園でハルに話しかけたときの「何をして遊ぶ？」を、老後（定年後の一週間を終えたところ）と子どものころで撮る。
// 使い方: game/ で開発サーバを起動し、REVIEW_URL=http://127.0.0.1:5173 SHOT_PREFIX=after node docs/review/pr-430/capture.mjs
// 作るのは代表的な保存状態で、新しく始めた通しのプレイではない。読み込んだ後の会話と選択は画面の操作で進める。
import { chromium } from '../../../game/node_modules/playwright/index.mjs';
import { fileURLToPath } from 'node:url';

const base = process.env.REVIEW_URL ?? 'http://127.0.0.1:5173';
const prefix = process.env.SHOT_PREFIX ?? 'after';
const reviewId = 'haru-park-play';
const slot = `slg-map-save-v1.review.${reviewId}`;
const shot = name => fileURLToPath(new URL(`${prefix}-${name}.png`, import.meta.url));
const browser = await chromium.launch({ headless: true });

async function laterSave() {
  const page = await browser.newPage();
  await page.goto(`${base}/?review=1&skipOpening=1`, { waitUntil: 'networkidle' });
  const save = await page.evaluate(async () => {
    const { Game } = await import('/src/session/game.ts');
    const { buildWorld } = await import('/src/world/index.ts');
    const { LifeState } = await import('/src/events/life-state.ts');
    const { meetsCondition } = await import('/src/story/director.ts');
    const { newStoryState, EXPERIENCE_STEP_LAYOUT } = await import('/src/story/state.ts');
    const { STORY_EXPERIENCES, experienceStepApplies } = await import('/src/story/experience/integration.ts');
    const { storyExperienceEvents } = await import('/src/story/events.ts');
    const life = new LifeState({ rollSeed: 15 });
    life.apply([{ kind: 'flag', flag: 'hs.route.employment' }]);
    const state = { ...newStoryState(EXPERIENCE_STEP_LAYOUT, STORY_EXPERIENCES.layout), phase: 'stage' };
    const definitions = storyExperienceEvents(life);
    const stages = STORY_EXPERIENCES.layout.stages;
    // 中学〜社会人を終え、老後は定年後の一週間まで済ませる。
    for (const stage of stages) {
      state.stageIndex = stages.indexOf(stage);
      state.stepsDone = [];
      const stop = stage.id === 'later' ? stage.steps.findIndex(step => step.eventId === 'story.later.refund-call') : stage.steps.length;
      for (const step of stage.steps.slice(0, stop)) {
        const applies = (!step.when || meetsCondition(step.when, state.choices)) &&
          experienceStepApplies(step.eventId, state, life, id => life.meets(definitions.find(item => item.id === id)?.when));
        if (!applies) continue;
        const choice = definitions.find(item => item.id === step.eventId)?.choices?.find(item => !item.defer)?.id ?? null;
        if (!life.experienced(step.eventId)) life.record(step.eventId, choice);
        if (choice) state.choices[step.eventId] = choice;
        state.stepsDone.push(step.eventId);
      }
      if (stage.id === 'later') break;
    }
    const game = new Game(buildWorld());
    game.player = { areaId: 'town-main', x: 101 * 16 + 8, y: 71 * 16 + 14, facing: 'left' };
    const data = game.serialize();
    data.story = state;
    data.life = life.toJSON();
    if (data.phone) data.phone.owned = true;
    return data;
  });
  await page.close();
  return save;
}

async function capture(label, url, save, choice) {
  for (const [device, viewport] of [['pc', { width: 1280, height: 800 }], ['mobile', { width: 390, height: 844 }]]) {
    const context = await browser.newContext({ viewport, hasTouch: device === 'mobile', deviceScaleFactor: 1, reducedMotion: 'reduce',
      ...(save ? { storageState: { cookies: [], origins: [{ origin: new URL(base).origin, localStorage: [{ name: slot, value: JSON.stringify(save) }] }] } } : {}) });
    const page = await context.newPage();
    page.on('pageerror', error => console.log('PAGEERROR', error.message));
    const press = async locator => device === 'mobile' ? locator.tap() : locator.click();
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => !!window.__slg?.game);
    await page.waitForTimeout(500);
    const talk = async () => {
      // 話しかける操作はキーボードで行う（スマホ幅でも同じ。会話中はタッチのボタンが隠れるため）。
      await page.locator('#view').focus(); await page.keyboard.press('KeyZ');
    };
    const panel = page.locator('#life-choice');
    // 初めて話しかけると連絡先の交換が先に出るので、会話を閉じてからもう一度話しかける。
    for (let attempt = 0; attempt < 3 && !await panel.isVisible(); attempt++) {
      await talk();
      for (let i = 0; i < 20 && !await panel.isVisible(); i++) {
        await page.waitForTimeout(150);
        if (!await page.evaluate(() => !!window.__slg.game.dialog)) break;
        const text = await page.evaluate(() => { const d = window.__slg.game.dialog; return d.lines[d.index]; });
        console.log(prefix, device, label, 'talk', text);
        await press(page.locator('#dialog'));
      }
    }
    await panel.waitFor({ timeout: 5000 });
    await page.screenshot({ path: shot(`${device}-${label}-choice`) });
    await press(panel.getByRole('button', { name: choice }));
    await panel.waitFor({ state: 'hidden' });
    const seen = [];
    for (let i = 0; i < 8; i++) {
      const line = await page.evaluate(async () => {
        const { dialogLineSource } = await import('/src/events/dialog.ts');
        const dialog = window.__slg.game.dialog;
        return dialog ? { index: dialog.index, text: dialog.lines[dialog.index], who: dialogLineSource(dialog).speaker } : null;
      });
      if (!line) break;
      seen.push(`${line.who}｜${line.text}`);
      await page.screenshot({ path: shot(`${device}-${label}-result-${line.index + 1}`) });
      await press(page.locator('#dialog'));
      await page.waitForTimeout(150);
    }
    console.log(prefix, device, label, seen.join(' / '));
    await context.close();
  }
}

try {
  const save = await laterSave();
  const later = process.env.LATER_CHOICE ?? (prefix === 'before' ? '鬼ごっこ' : 'パターゴルフ');
  await capture('later', `${base}/?skipOpening=1&localReview=${reviewId}`, save, later);
} finally { await browser.close(); }
