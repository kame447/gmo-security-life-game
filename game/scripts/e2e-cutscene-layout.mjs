import assert from 'node:assert/strict';
import { readFile, mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';

const base = process.env.SLG_URL || 'http://127.0.0.1:5173';
const shots = process.env.SLG_SHOTS;
const styles = (await readFile(new URL('../index.html', import.meta.url), 'utf8')).match(/<style>[\s\S]*?<\/style>/)[0];
const fixture = new URL('/cutscene-layout-fixture.html', base).href;
const selected = process.argv.slice(2);
const cases = [
  ['entrance-ceremony', 'junior-high'], ['entrance-ceremony', 'high-school'],
  ['class-lesson', 'junior-high'], ['high-school-lesson', 'high-school'],
  ['university-lecture', 'university'], ['vocational-lesson', 'vocational'],
  ['junior-high-graduation', 'junior-high'], ['high-school-graduation', 'high-school'],
  ['university-graduation', 'university'], ['vocational-graduation', 'vocational'],
  ['first-workday', 'work'], ['soccer', 'junior-high'], ['basketball', 'junior-high'],
  ['drawing', 'junior-high'], ['music', 'junior-high'], ['trip-plan'], ['trip-follow'],
  ['high-school-badminton', 'high-school'], ['high-school-table-tennis', 'high-school'],
  ['high-school-photography', 'high-school'], ['high-school-light-music', 'high-school'],
].filter(([id]) => !selected.length || selected.includes(id));
for (const id of selected) assert.ok(cases.some(([candidate]) => candidate === id), 'Unknown scene: ' + id);
const sizes = [[1280, 800], [390, 844], [320, 568], [844, 390]];
const browser = await chromium.launch({ headless: true,
  ...(process.env.SLG_BROWSER_PATH ? { executablePath: process.env.SLG_BROWSER_PATH } : {}),
});
const art = [];
if (shots) await mkdir(shots, { recursive: true });
try {
  for (const [width, height] of sizes) {
    const hasTouch = width <= 620 || height <= 500;
    const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce', hasTouch });
    const errors = [];
    let frameTotal = 0;
    page.on('pageerror', e => errors.push(String(e)));
    await page.route(fixture, route => route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">' + styles +
        '<div id="stage" class="life-choosing"><section id="life-choice" class="panel has-custom-choice" hidden><div role="group"></div></section></div></html>',
    }));
    await page.goto(fixture);
    await page.evaluate(async () => {
      const { CutscenePanel } = await import('/src/scenes/cutscene.ts');
      const { storyCutscene } = await import('/src/scenes/library.ts');
      const { DEFAULT_APPEARANCE } = await import('/src/core/appearance.ts');
      const { renderClubChoiceContent } = await import('/src/story/experience/jh-club-controls.ts');
      const { JH_CLUB_VISIT } = await import('/src/story/experience/jh-club.ts');
      const { renderHighSchoolTrip } = await import('/src/story/experience/hs-trip-controls.ts');
      await import('/src/ui/life-event.css');
      await import('/src/ui/life-check-preview.css');
      const root = document.querySelector('#life-choice');
      const list = root.querySelector('[role=group]');
      const panel = new CutscenePanel(document.querySelector('#stage'), () => {});
      window.clubCommits = [];
      window.startTestScene = (id, stage) => {
        root.hidden = true;
        if (id.startsWith('trip-')) {
          const view = renderHighSchoolTrip({ event: { choices: [{ id: 'plan' }, { id: 'follow' }] } }, () => { root.hidden = true; });
          list.replaceChildren(view);
          root.hidden = false;
          view.querySelector('[data-choice-id="' + id.slice(5) + '"]').click();
          return { ms: 1600, shots: 1 }; // the departure cutscene is one 1600ms shot; the rest of the trip is interactive
        }
        const scene = storyCutscene(id, DEFAULT_APPEARANCE, stage);
        if (['soccer', 'basketball', 'drawing', 'music'].includes(id)) {
          renderClubChoiceContent(list, { event: JH_CLUB_VISIT }, id => window.clubCommits.push(id), DEFAULT_APPEARANCE);
          root.hidden = false;
          list.querySelector('[data-club-trial="' + id + '"]').click();
        } else panel.open(id, scene);
        return { ms: scene.shotMs, shots: scene.shots.length };
      };
    });
    await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') });
    await page.clock.pauseAt(new Date('2026-01-01T00:00:01Z'));
    for (const [id, stage] of cases) {
      const { ms, shots: shotCount } = await page.evaluate(([id, stage]) => window.startTestScene(id, stage), [id, stage]);
      const frames = [];
      frameTotal += shotCount;
      let initial;
      const name = id + (id === 'entrance-ceremony' ? '-' + stage : '');
      for (let shot = 0; shot < shotCount; shot++) {
        if (shot > 0) await page.locator('[data-cutscene-next]').click();
        // A finished shot stays on screen until the player explicitly moves on.
        await page.clock.fastForward(ms * 2);
        const measurement = await page.evaluate(() => {
          const view = document.querySelector('.pixel-cutscene');
          const canvas = view.querySelector('canvas');
          const outer = view.closest('#life-choice') || view;
          const rect = element => {
            const { x, y, width, height } = element.getBoundingClientRect();
            return [x, y, width, height];
          };
          return { shot: Number(view.dataset.shot), outer: rect(outer), view: rect(view), canvas: rect(canvas),
            caption: rect(view.querySelector('.pixel-cutscene-caption')),
            buttons: [...view.querySelectorAll('button')].map(rect),
            ratio: canvas.width / canvas.height, image: canvas.toDataURL(),
            visibleCaptions: [...view.querySelectorAll('p')].filter(p => getComputedStyle(p).visibility === 'visible').length };
        });
        assert.equal(measurement.shot, shot, name);
        assert.equal(measurement.visibleCaptions, 1);
        const { outer, view, canvas, caption, buttons, ratio } = measurement;
        assert.ok(Math.abs(canvas[2] / canvas[3] - ratio) < 0.015, name + ' aspect ratio');
        for (const rect of [outer, view, canvas, caption, ...buttons]) {
          assert.ok(rect[0] >= -1 && rect[1] >= -1 && rect[0] + rect[2] <= width + 1 && rect[1] + rect[3] <= height + 1,
            name + ' outside viewport: ' + JSON.stringify(rect));
        }
        assert.equal(buttons.length, 2, name + ' has skip and next controls');
        for (const button of buttons) assert.ok(button[3] >= 44);
        const geometry = { outer, view, canvas, caption, buttons };
        if (shot === 0) initial = geometry;
        else assert.deepEqual(geometry, initial, name + ' changed layout');
        frames.push(measurement.image);
        if (shots && id.endsWith('-graduation') && [1280, 390].includes(width)) {
          await page.screenshot({ path: shots + '/' + name + '-' + width + 'x' + height + '-shot-' + shot + '.png', clip: { x: view[0], y: view[1], width: view[2], height: view[3] } });
        }
        if (shots && ['drawing', 'music'].includes(id) && shot === 2 && width !== 320) {
          await mkdir(shots, { recursive: true });
          await page.screenshot({ path: shots + '/' + name + '-' + width + 'x' + height + '.png', clip: { x: view[0], y: view[1], width: view[2], height: view[3] } });
        }
      }
      if (width === 1280) art.push({ name, frames });
      if (['soccer', 'basketball', 'drawing', 'music'].includes(id)) {
        const skip = page.locator('[data-cutscene-skip]');
        const rect = await skip.boundingBox();
        assert.ok(rect, name + ' skip is visible');
        const x = rect.x + rect.width / 2;
        const y = rect.y + rect.height / 2;
        const press = (x, y) => hasTouch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y);
        await press(x, y);
        const overview = page.locator('.club-overview');
        assert.ok(await overview.isVisible(), name + ' returned to club list');
        // Check the entire previous skip hitbox, not just the centre or a timed debounce.
        const hit = await page.evaluate(({ x, y, width, height }) => {
          for (const dx of [2, width / 2, width - 2]) {
            for (const dy of [2, height / 2, height - 2]) {
              const target = document.elementFromPoint(x + dx, y + dy);
              if (target?.closest('button')) return target.closest('button').textContent;
              if (!target?.closest('.club-status')) return 'outside the neutral status strip';
            }
          }
          return null;
        }, rect);
        assert.equal(hit, null, name + ' previous skip overlaps another control');
        for (let i = 0; i < 6; i++) await press(x, y);
        await page.clock.fastForward(1000);
        await press(x, y);
        assert.ok(await overview.isVisible(), name + ' repeated skip opened another screen');
        assert.ok(!await page.locator('.club-confirmation').isVisible());
        assert.deepEqual(await page.evaluate(() => window.clubCommits), []);
        if (shots && id === 'soccer') {
          await page.screenshot({ path: shots + '/club-return-' + width + 'x' + height + '.png' });
        }
        const none = overview.locator('[data-club-choice="none"]');
        await none.click();
        assert.ok(await page.locator('.club-confirmation').isVisible());
        assert.deepEqual(await page.evaluate(() => window.clubCommits), []);
        await page.locator('[data-club-cancel]').click();
        assert.ok(await overview.isVisible());
      } else {
        const next = page.locator('[data-cutscene-next]');
        assert.equal(await next.textContent(), 'とじる');
        await next.click();
        assert.equal(await page.locator('.pixel-cutscene').count(), 0, name + ' closes after the last shot');
      }
    }
    assert.deepEqual(errors, []);
    console.log('PASS ' + width + 'x' + height + ': ' + frameTotal + ' frames; stable layout and repeated club skip input');
    await page.close();
  }
  if (shots) {
    const page = await browser.newPage({ viewport: { width: 1020, height: 900 } });
    for (const [name, rows] of [['school-and-work', art.slice(0, 7)], ['clubs-and-trip', art.slice(7)]]) {
      await page.setContent('<style>body{margin:12px;background:#242a31;color:white;font:16px sans-serif} section{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:4px 0 12px} img{width:100%;image-rendering:pixelated} h2{font-size:14px;margin:4px}</style>');
      await page.evaluate(rows => {
        for (const row of rows) {
          const title = document.createElement('h2'); title.textContent = row.name;
          const grid = document.createElement('section');
          for (const src of row.frames) { const image = new Image(); image.src = src; grid.append(image); }
          document.body.append(title, grid);
        }
      }, rows);
      await page.evaluate(() => Promise.all([...document.images].map(i => i.decode())));
      await page.screenshot({ path: shots + '/' + name + '.png', fullPage: true });
    }
    await page.close();
  }
} finally {
  await browser.close();
}
