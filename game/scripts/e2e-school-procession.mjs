import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { browserOutputDirectory } from './browser-output.mjs';
import { gameplayUrl } from './lib/gameplay-url.mjs';
import { withWorldDirection } from './lib/world-input.mjs';

const origin = process.env.SLG_URL ?? 'http://127.0.0.1:5173';
const output = browserOutputDirectory('e2e-school-procession');
const slot = 'slg-map-save-v1.review.school-procession';
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ headless: true,
  ...(process.env.SLG_BROWSER_PATH ? { executablePath: process.env.SLG_BROWSER_PATH } : {}),
  args: process.env.SLG_BROWSER_ARGS?.split(' ').filter(Boolean) ?? [],
});

// Prepare an ordinary persisted first-day state in a separate review slot.
// Once loaded, all progress comes from real keyboard/touch input and the game loop.
async function fixtures() {
  const page = await browser.newPage();
  try {
    await page.goto(gameplayUrl(origin + '/?review=1'), { waitUntil: 'networkidle' });
    return await page.evaluate(async () => {
      const { buildWorld } = await import('/src/world/index.ts');
      const { positionAt } = await import('/src/map/explorer.ts');
      const { DEFAULT_APPEARANCE } = await import('/src/core/appearance.ts');
      const { createSave } = await import('/src/state/save.ts');
      const { newStoryState, EXPERIENCE_STEP_LAYOUT } = await import('/src/story/state.ts');
      const { STORY_EXPERIENCES } = await import('/src/story/experience/integration.ts');
      const { STORY_ERRANDS } = await import('/src/story/config.ts');
      const { SCHOOL_HALL } = await import('/src/world/school-layout.ts');
      const { SCHOOL_ENTRANCES } = await import('/src/story/experience/school-entrance.ts');
      const { LifeState } = await import('/src/events/life-state.ts');
      const { jhEnrollmentFlag } = await import('/src/story/experience/jh-admissions.ts');
      const world = buildWorld();
      return Object.entries(SCHOOL_ENTRANCES).map(([id, school], stageIndex) => {
        const areaId = `${school.facilityId}-corridor-1f`;
        const data = createSave(world, positionAt({ areaId, x: SCHOOL_HALL.entryDoor.x,
          y: SCHOOL_HALL.entryDoor.y - 2, facing: 'up' }), DEFAULT_APPEARANCE,
        { moneyYen: 12_000, items: [] });
        data.story = { ...newStoryState(EXPERIENCE_STEP_LAYOUT, STORY_EXPERIENCES.layout),
          phase: 'stage', stageIndex, schoolOnboarding: true, bikeChoice: 'site-a',
          errandsDone: STORY_ERRANDS.map(item => item.id),
          stepsDone: stageIndex ? ['story.hs.arrival.academic.meet'] : [],
        };
        const life = new LifeState();
        if (stageIndex) life.apply([{ kind: 'flag', flag: jhEnrollmentFlag('academic') }]);
        data.life = life.toJSON();
        return { id, school, data };
      });
    });
  } finally { await page.close(); }
}

const scenarios = await fixtures();
const results = [];

for (const [device, viewport] of [['pc', { width: 1280, height: 800 }], ['mobile', { width: 390, height: 844 }]]) {
  if (process.env.SLG_DEVICE && process.env.SLG_DEVICE !== device) continue;
  for (const { id, school, data } of scenarios) {
    if (process.env.SLG_SCHOOL && process.env.SLG_SCHOOL !== school.facilityId) continue;
    const label = `${device}-${school.facilityId}`;
    const context = await browser.newContext({ viewport, hasTouch: device === 'mobile', isMobile: device === 'mobile',
      storageState: { cookies: [], origins: [{ origin: new URL(origin).origin,
        localStorage: [{ name: slot, value: JSON.stringify(data) }] }] } });
    const page = await context.newPage();
    const touch = device === 'mobile' ? await context.newCDPSession(page) : null;
    const errors = [], observedAreas = [], observedPhases = [], spoken = [];
    const url = gameplayUrl(origin + '/?localReview=school-procession');
    const shot = name => page.screenshot({ path: `${output}/${label}-${name}.png` });
    page.on('pageerror', error => errors.push(error.message));

    async function snapshot() {
      const state = await page.evaluate(() => {
        const { game } = window.__slg;
        const saved = window.__slgStory.save();
        const dialog = game.dialog;
        return { player: { ...game.player }, seated: game.seated,
          active: window.__slgSchoolProcession?.active ?? false,
          phase: saved.entranceSequence?.phase,
          ceremony: saved.entranceCeremony, completed: saved.stepsDone,
          dialog: dialog && { speaker: dialog.speaker, text: dialog.lines[dialog.index] },
          cutscene: !!document.querySelector('#story-cutscene:not([hidden])'),
        };
      });
      assert.equal(state.cutscene, false, 'The entrance day never opens the old film');
      if (observedAreas.at(-1) !== state.player.areaId) observedAreas.push(state.player.areaId);
      if (state.phase && observedPhases.at(-1) !== state.phase) observedPhases.push(state.phase);
      if (state.dialog && spoken.at(-1) !== state.dialog.text) spoken.push(state.dialog.text);
      return state;
    }

    async function act() {
      if (touch) await page.locator('#touch [data-act]').tap();
      else await page.keyboard.press('KeyZ');
      await page.clock.runFor(32);
    }

    async function advanceUntil(predicate, description, limit = 180_000) {
      for (let elapsed = 0; elapsed <= limit; elapsed += 100) {
        const state = await snapshot();
        if (predicate(state)) return state;
        if (await page.locator('#story-guide').isVisible()) {
          const button = page.locator('#story-guide .story-guide-primary');
          if (touch) await button.tap(); else await button.click();
        } else if (state.dialog) {
          if (touch) await page.locator('#dialog').tap(); else await page.keyboard.press('KeyZ');
        }
        await page.clock.runFor(100);
      }
      throw new Error(`Timed out ${description}: ${JSON.stringify(await snapshot())}`);
    }

    async function walk(target, destination) {
      const start = (await snapshot()).player;
      const route = await page.evaluate(async target => {
        const { findPath } = await import('/src/world/index.ts');
        const { game } = window.__slg, area = game.area, solid = area.solid.slice();
        for (const cell of area.portalAt.keys()) if (cell !== target.y * area.width + target.x) solid[cell] = 1;
        return findPath({ ...area, solid },
          { x: Math.floor(game.player.x / 16), y: Math.floor((game.player.y - 4) / 16) }, target);
      }, target);
      assert.ok(route, `A walkable route in ${start.areaId} to ${JSON.stringify(target)}`);
      await page.locator('#view').focus();
      for (let i = 1; i < route.length; i++) {
        const previous = route[i - 1], point = route[i], next = route[i + 1];
        if (next && (previous.x === next.x || previous.y === next.y)) continue;
        const player = (await snapshot()).player;
        if (player.areaId !== start.areaId) break;
        const axis = previous.x === point.x ? 'y' : 'x';
        const end = point[axis] * 16 + (axis === 'x' ? 8 : 14), sign = Math.sign(end - player[axis]);
        const direction = axis === 'x' ? sign > 0 ? 'right' : 'left' : sign > 0 ? 'down' : 'up';
        await withWorldDirection(page, direction, async () => {
          for (let elapsed = 0; elapsed < 45_000; elapsed += 50) {
            const state = await snapshot();
            if (state.player.areaId !== start.areaId || (end - state.player[axis]) * sign <= 1.5) return;
            assert.equal(state.dialog, null, 'Ordinary corridor navigation does not trigger a ceremony');
            await page.clock.runFor(50);
          }
          throw new Error(`Blocked walking ${direction} to ${JSON.stringify(point)}`);
        }, { touch: !!touch, cdp: touch || undefined });
      }
      assert.equal((await snapshot()).player.areaId, destination ?? start.areaId);
      await page.clock.runFor(350);
    }

    async function approach(key) {
      const target = await page.evaluate(async key => {
        const { canStand } = await import('/src/map/explorer.ts');
        const { findPath } = await import('/src/world/index.ts');
        const { game } = window.__slg, area = game.area;
        const item = area.interactions.find(item => item.eventKey === key);
        if (!item) return;
        const source = { x: Math.floor(game.player.x / 16), y: Math.floor((game.player.y - 4) / 16) };
        for (let y = item.y - 1; y <= item.y + (item.h ?? 1); y++) {
          for (let x = item.x - 1; x <= item.x + (item.w ?? 1); x++) {
            if (!canStand(area, x * 16 + 8, y * 16 + 14) || !findPath(area, source, { x, y })) continue;
            const dx = x < item.x ? 1 : x >= item.x + (item.w ?? 1) ? -1 : 0;
            const dy = y < item.y ? 1 : y >= item.y + (item.h ?? 1) ? -1 : 0;
            if (!!dx === !!dy) continue;
            return { x, y, facing: dx ? dx > 0 ? 'right' : 'left' : dy > 0 ? 'down' : 'up' };
          }
        }
      }, key);
      assert.ok(target, `An accessible approach to ${key}`);
      await walk(target);
      await withWorldDirection(page, target.facing, () => page.clock.runFor(32), { touch: !!touch, cdp: touch || undefined });
      assert.equal(await page.evaluate(() => window.__slg.game.facingInteraction()?.eventKey), key);
    }

    async function reloadDuring(phase) {
      const saveButton = page.locator('#btn-save');
      if (touch) await saveButton.tap(); else await saveButton.click();
      assert.equal(await page.locator('#save-panel').isVisible(), true, 'The save panel remains available during the sequence');
      const paused = (await snapshot()).player;
      await page.clock.runFor(1000);
      assert.deepEqual((await snapshot()).player, paused, 'The world sequence pauses while a panel is open');
      const saveAction = page.locator('#save-panel [data-save-action="save"]');
      if (touch) await saveAction.tap(); else await saveAction.click();
      assert.match(await page.locator('#save-panel [role="status"]').textContent(), /保存しました/);
      const savedPhase = await page.evaluate(key => JSON.parse(localStorage.getItem(key)).story.entranceSequence?.phase, slot);
      assert.equal(savedPhase, phase, 'Automatic progress is saved before reloading');
      await page.reload({ waitUntil: 'networkidle' });
      await page.waitForFunction(() => !!window.__slgStory);
      await page.clock.runFor(100);
      if (touch && !await page.locator('#touch').evaluate(node => node.classList.contains('on'))) await page.locator('#btn-touch').tap();
      assert.equal((await snapshot()).completed.includes(id), false, 'A reload never completes the entrance event early');
    }

    try {
      const now = new Date('2026-12-07T12:00:00Z');
      await page.clock.install({ time: now });
      await page.goto(url, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => !!window.__slgStory);
      await page.clock.pauseAt(new Date(+now + 60_000));
      if (touch && !await page.locator('#touch').evaluate(node => node.classList.contains('on'))) await page.locator('#btn-touch').tap();
      await advanceUntil(state => !state.dialog && !state.active, 'initial exploration');
      const entrancePeople = await page.evaluate(() => window.__slg.game.area.interactions.filter(item => item.kind === 'npc').length);
      assert.ok(entrancePeople >= 3, 'The entrance hall has students and staff');
      await shot('01-entrance');
      await approach(school.classList); await act();
      await advanceUntil(state => !state.dialog && !state.active, 'class notice');
      const portal = await page.evaluate(classroom => window.__slg.game.area.def.portals.find(p => p.to.areaId === classroom), school.classroom);
      assert.ok(portal, 'The classroom is reached through its real corridor door');
      await walk(portal.from, school.classroom);
      await approach(school.classroomSeat); await act();
      assert.equal((await snapshot()).seated, true, 'The classroom event begins from the real chair');
      await advanceUntil(state => state.active && state.phase === 'teacher-entry', 'teacher entering');
      await page.clock.runFor(64);
      const classroomFrame = await page.evaluate(() => {
        const { game, renderer } = window.__slg, canvas = document.querySelector('#view');
        const view = window.__slgSchoolProcession.view(game, { width: canvas.width, height: canvas.height });
        const teacher = view.scriptedActors?.find(actor => actor.id.includes('teacher'));
        const size = canvas.getBoundingClientRect();
        return { width: size.width, height: size.height,
          teacher: teacher && renderer.areaToScreen(teacher.x, teacher.y),
          player: renderer.areaToScreen(game.player.x, game.player.y) };
      });
      for (const person of ['teacher', 'player']) {
        const point = classroomFrame[person];
        assert.ok(point && point.x >= 10 && point.x <= classroomFrame.width - 10 &&
          point.y >= 30 && point.y <= classroomFrame.height - 10,
        `${person} is visibly framed during the teacher entrance: ${JSON.stringify(classroomFrame)}`);
      }
      await shot('02-teacher-entry');
      const before = (await snapshot()).player;
      await page.keyboard.down('ArrowLeft'); await act(); await page.clock.runFor(200); await page.keyboard.up('ArrowLeft');
      const whileEntering = await snapshot();
      assert.deepEqual(whileEntering.player, before, 'Movement input cannot interrupt the teacher entrance');
      assert.equal(whileEntering.dialog, null, 'Repeated action does not open an unrelated interaction during entrance');
      assert.equal(await page.locator('#btn-reset').isDisabled(), true, 'Returning home is blocked during the procession');
      if (device === 'pc') await reloadDuring('teacher-entry');
      await advanceUntil(state => state.phase === 'homeroom' && !!state.dialog, 'teacher introduction');
      await shot('03-homeroom');
      await advanceUntil(state => state.phase === 'to-gym' && state.active, 'leaving classroom in two columns');
      await advanceUntil(state => state.player.areaId === `${school.facilityId}-corridor-1f` && state.active,
        'the class walking along the corridor');
      await page.clock.runFor(2500);
      assert.equal((await snapshot()).active, true, 'Several pairs walk together before the gym entrance');
      await shot('04-procession');
      if (device === 'mobile') await reloadDuring('to-gym');
      const ceremony = await advanceUntil(state => state.player.areaId === school.gym && state.dialog?.speaker === '校長先生', 'gym ceremony');
      assert.equal(ceremony.seated, true, 'The procession seats the player without another interaction');
      assert.equal(ceremony.completed.includes(id), false, 'Classmate conversation remains available after the ceremony');
      const pupils = await page.evaluate(() => window.__slg.game.area.interactions.filter(item => item.id.includes('-pupil-')).length);
      assert.ok(pupils >= 36, `The whole grade is represented by at least 36 pupils; observed ${pupils}`);
      await shot('05-ceremony');
      await advanceUntil(state => state.ceremony === id && !state.dialog, 'ceremony dismissal');
      assert.equal(await page.evaluate(() => window.__slg.game.inputLocked), false, 'Normal input resumes after the ceremony');
      assert.equal(await page.locator('#btn-reset').isDisabled(), false, 'Returning home becomes available after the ceremony');
      assert.equal(await page.locator('#btn-phone').isDisabled(), false, 'The phone becomes available after the ceremony');
      assert.ok(observedAreas.includes(school.classroom));
      assert.ok(observedAreas.includes(`${school.facilityId}-corridor-1f`));
      assert.ok(observedAreas.includes(school.gym));
      assert.ok(spoken.some(text => /二列/.test(text)), 'The teacher explains the two-column formation');
      assert.deepEqual(errors, []);
      results.push({ label, pupils, entrancePeople, observedAreas, observedPhases, reloadPhase: device === 'pc' ? 'teacher-entry' : 'to-gym' });
      console.log(`PASS ${label}: entry, real seat, teacher entrance, automatic procession, gym, reload, no film`);
    } catch (error) {
      await shot('failure');
      throw error;
    } finally { await context.close(); }
  }
}
assert.ok(results.length, 'At least one requested school/device scenario was run');
await writeFile(`${output}/result.json`, JSON.stringify(results, null, 2) + '\n');
await browser.close();
