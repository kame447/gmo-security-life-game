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
    let previousFormation = new Map(), corridorFrames = 0, closestPupils = Infinity;
    const url = gameplayUrl(origin + '/?localReview=school-procession');
    const shot = name => page.screenshot({ path: `${output}/${label}-${name}.png` });
    page.on('pageerror', error => errors.push(error.message));

    async function snapshot() {
      const state = await page.evaluate(() => {
        const { game } = window.__slg;
        const saved = window.__slgStory.save();
        const dialog = game.dialog;
        const procession = window.__slgSchoolProcession;
        const view = procession?.segment === 'corridor' ? procession.view(game) : null;
        const principal = procession?.segment === 'gym' ? procession.view(game).scriptedActors?.find(actor => actor.id.endsWith('-principal')) : undefined;
        return { player: { ...game.player }, seated: game.seated,
          active: procession?.active ?? false,
          principalMoving: principal?.moving ?? false,
          formation: view && [...(view.scriptedActors ?? []), ...(!view.hidePlayer ? [{ ...game.player, id: 'player' }] : [])]
            .map(actor => ({ id: actor.id, x: actor.x, y: actor.y, facing: actor.facing })),
          phase: saved.entranceSequence?.phase,
          ceremony: saved.entranceCeremony, completed: saved.stepsDone,
          dialog: dialog && { speaker: dialog.speaker, text: dialog.lines[dialog.index] },
          cutscene: !!document.querySelector('#story-cutscene:not([hidden])'),
        };
      });
      if (school.facilityId === 'school') assert.equal(state.cutscene, false, 'Junior high uses the walkable ceremony');
      if (state.formation) {
        corridorFrames++;
        for (const actor of state.formation) {
          const before = previousFormation.get(actor.id);
          if (before) assert.ok(actor.x >= before.x - 0.01 && actor.y >= before.y - 0.01,
            `${actor.id} never doubles back in the corridor`);
          assert.ok(['down', 'right'].includes(actor.facing), `${actor.id} faces along the procession`);
        }
        const pupils = state.formation.filter(actor => !actor.id.includes('teacher'));
        for (let i = 0; i < pupils.length; i++) for (let j = i + 1; j < pupils.length; j++) {
          const distance = Math.hypot(pupils[i].x - pupils[j].x, pupils[i].y - pupils[j].y);
          closestPupils = Math.min(closestPupils, distance);
          assert.ok(distance >= 14.8, `${pupils[i].id} and ${pupils[j].id} keep separate positions at a corner (${distance}px)`);
        }
        previousFormation = new Map(state.formation.map(actor => [actor.id, actor]));
      } else previousFormation = new Map();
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
        } else if (state.cutscene) {
          // 映像は「つぎへ」でコマを進める（自動では先へ進まない）。
          const next = page.locator('[data-cutscene-next]').first();
          if (await next.isVisible()) { if (touch) await next.tap(); else await next.click(); }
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
      // The high-school film starts as soon as the saved entrance hall loads.
      // Freeze before navigation so fast-forwarding cannot skip the film.
      if (school.facilityId === 'high-school') await page.clock.pauseAt(new Date(+now + 60_000));
      await page.goto(url, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => !!window.__slgStory);
      if (school.facilityId === 'school') await page.clock.pauseAt(new Date(+now + 60_000));
      if (touch && !await page.locator('#touch').evaluate(node => node.classList.contains('on'))) await page.locator('#btn-touch').tap();
      if (school.facilityId === 'high-school') {
        await advanceUntil(state => state.cutscene, 'high-school entrance movie', 15_000);
        await shot('01-short-entrance-movie');
        await advanceUntil(state => state.player.areaId === school.classroom && state.dialog?.speaker === '森先生', 'classroom homeroom after the movie');
        await shot('02-homeroom');
        await advanceUntil(state => state.ceremony === id && !state.dialog && !state.cutscene, 'high-school homeroom completed');
        assert.equal((await snapshot()).player.areaId, school.classroom);
        assert.ok(!observedAreas.includes(school.gym), 'High school does not repeat the gym route');
        assert.ok(!observedPhases.includes('to-gym'), 'No second procession');
        assert.ok(!spoken.some(text => /二列|体育館へ/.test(text)), 'No old ceremony instructions');
        assert.equal((await snapshot()).completed.includes(id), false, 'Classmate conversation remains available');
        await shot('03-classroom');
        // Resume an older mid-ceremony save; it must also switch to the movie.
        await page.evaluate(({ key, id, gym }) => {
          const saved = window.__slg.game.serialize();
          saved.story = window.__slgStory.save();
          delete saved.story.entranceCeremony;
          saved.story.entranceSequence = { school: id, phase: 'ceremony' };
          saved.areaId = gym; saved.x = 21 * 16 + 8; saved.y = 16 * 16 + 14;
          localStorage.setItem(key, JSON.stringify(saved));
        }, { key: slot, id, gym: school.gym });
        await page.reload({ waitUntil: 'networkidle' });
        await page.waitForFunction(() => !!window.__slgStory);
        await advanceUntil(state => state.cutscene, 'movie from old gym save', 15_000);
        await advanceUntil(state => state.ceremony === id && !state.dialog && !state.cutscene, 'resumed high-school homeroom');
        assert.equal((await snapshot()).player.areaId, school.classroom);
        assert.deepEqual(errors, []);
        results.push({ label, observedAreas, observedPhases, shortMovie: true, oldSaveResumed: true });
        console.log(`PASS ${label}: short movie, automatic classroom, no procession, old save resumes`);
        continue;
      }
      await advanceUntil(state => !state.dialog && !state.active, 'initial exploration');
      const entrancePeople = await page.evaluate(() => window.__slg.game.area.interactions.filter(item => item.kind === 'npc').length);
      assert.ok(entrancePeople >= 3, 'The entrance hall has students and staff');
      await shot('01-entrance');
      await approach(school.classList); await act();
      await advanceUntil(state => !state.dialog && !state.active, 'class notice');
      const portal = await page.evaluate(classroom => window.__slg.game.area.def.portals.find(p => p.to.areaId === classroom), school.classroom);
      assert.ok(portal, 'The classroom is reached through its real corridor door');
      await walk(portal.from, school.classroom);
      const classmate = await page.evaluate(key => {
        const { game } = window.__slg;
        const actor = game.area.interactions.find(actor => actor.eventKey === key);
        const chair = game.area.objects.find(object => object.kind === 'chair-wood' && object.x === actor.x && object.y === actor.y);
        return { actor, chair };
      }, school.classmate);
      assert.match(classmate.actor.sprite, /-seated$/);
      assert.deepEqual([classmate.actor.x, classmate.actor.y, classmate.actor.facing], [11, 6, 'left']);
      assert.ok(classmate.chair, 'The familiar classmate begins seated on a real chair');
      await shot('01b-classroom-seated');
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
      for (let frame = 0; frame < 7; frame++) {
        await page.clock.runFor(frame ? 400 : 200);
        await snapshot();
        await shot(`04a-turn-${frame + 1}`);
      }
      assert.equal((await snapshot()).active, true, 'Several pairs walk together before the gym entrance');
      await shot('04-procession');
      if (device === 'mobile') await reloadDuring('to-gym');
      await advanceUntil(state => state.player.areaId === `${school.facilityId}-corridor-1f` && state.player.x >= 61 * 16,
        'the turn into the gym');
      for (let frame = 0; frame < 9; frame++) {
        if ((await snapshot()).player.areaId !== `${school.facilityId}-corridor-1f`) break;
        await shot(`04b-gym-turn-${frame + 1}`);
        await page.clock.runFor(100);
      }
      await advanceUntil(state => state.principalMoving && state.seated, 'principal walks onto the stage after seating');
      await shot('04c-principal-entry');
      const ceremony = await advanceUntil(state => state.player.areaId === school.gym && state.dialog?.speaker === '校長先生', 'gym ceremony');
      assert.equal(ceremony.seated, true, 'The procession seats the player without another interaction');
      assert.deepEqual([ceremony.player.x, ceremony.player.y], [21 * 16 + 8, 16 * 16 + 14]);
      assert.equal(ceremony.completed.includes(id), false, 'Classmate conversation remains available after the ceremony');
      const pupils = await page.evaluate(() => window.__slg.game.area.interactions.filter(item => item.id.includes('-pupil-')).length);
      assert.ok(pupils >= 36, `The whole grade is represented by at least 36 pupils; observed ${pupils}`);
      const teacherCopies = await page.evaluate(async teacherId => {
        const { characterProfile } = await import('/src/render/people/profiles.ts');
        const { game } = window.__slg, view = window.__slgSchoolProcession.view(game);
        const identity = characterProfile('teacher', { actorId: teacherId }).identity;
        return [...view.area.interactions.filter(actor => actor.kind === 'npc' && !view.hiddenActorIds?.has(actor.id)),
          ...(view.scriptedActors ?? [])].filter(actor => characterProfile(actor.sprite ?? 'friend', { actorId: actor.id }).identity === identity).length;
      }, `${school.facilityId}-teacher`);
      assert.equal(teacherCopies, 1, 'The same form teacher is present once, even when the seated copy has a different actor ID');
      await page.clock.runFor(32);
      const assemblyFrame = await page.evaluate(() => {
        const { game, renderer } = window.__slg, canvas = document.querySelector('#view'), size = canvas.getBoundingClientRect();
        const principal = game.area.interactions.find(actor => actor.id.endsWith('-principal'));
        return { width: size.width, height: size.height, player: renderer.areaToScreen(game.player.x, game.player.y),
          principal: renderer.areaToScreen(principal.x * 16 + 8, principal.y * 16 + 14) };
      });
      for (const person of ['player', 'principal']) {
        const point = assemblyFrame[person];
        assert.ok(point.x >= 8 && point.x <= assemblyFrame.width - 8 && point.y >= 30 && point.y <= assemblyFrame.height - 8,
          `${person} is visible in the assembly: ${JSON.stringify(assemblyFrame)}`);
      }
      await shot('05-ceremony');
      const dismissed = await advanceUntil(state => state.ceremony === id && !state.dialog, 'ceremony dismissal');
      assert.equal(dismissed.player.areaId, school.classroom, 'Automatically return to the classroom');
      assert.ok(dismissed.seated, 'Return to the original classroom seat');
      await shot('06-classroom-return');
      assert.equal(await page.evaluate(() => window.__slg.game.inputLocked), false, 'Normal input resumes after the ceremony');
      assert.equal(await page.locator('#btn-reset').isDisabled(), false, 'Returning home becomes available after the ceremony');
      assert.equal(await page.locator('#btn-phone').isDisabled(), false, 'The phone becomes available after the ceremony');
      assert.ok(observedAreas.includes(school.classroom));
      assert.ok(observedAreas.includes(`${school.facilityId}-corridor-1f`));
      assert.ok(observedAreas.includes(school.gym));
      assert.ok(spoken.some(text => /二列/.test(text)), 'The teacher explains the two-column formation');
      await page.evaluate(({ key, id, gym, oldY }) => {
        const saved = window.__slg.game.serialize();
        saved.story = window.__slgStory.save();
        delete saved.story.entranceCeremony;
        saved.story.entranceSequence = { school: id, phase: 'ceremony' };
        saved.areaId = gym; saved.x = 11 * 16 + 8; saved.y = oldY * 16 + 14;
        localStorage.setItem(key, JSON.stringify(saved));
      }, { key: slot, id, gym: school.gym, oldY: device === 'pc' ? 10 : 9 });
      await page.reload({ waitUntil: 'networkidle' });
      await page.waitForFunction(() => !!window.__slgStory);
      const resumed = await advanceUntil(state => state.dialog?.speaker === '校長先生', 'ceremony from the former saved seat');
      assert.equal(resumed.seated, true);
      assert.deepEqual([resumed.player.x, resumed.player.y], [21 * 16 + 8, 16 * 16 + 14]);
      const resumedDismissal = await advanceUntil(state => state.ceremony === id && !state.dialog, 'resumed ceremony dismissal');
      assert.equal(resumedDismissal.player.areaId, school.classroom, 'Old save also automatically returns to the classroom');
      assert.equal((await snapshot()).completed.includes(id), false, 'Restoring the old seat does not complete the classmate event');
      assert.deepEqual(errors, []);
      results.push({ label, pupils, entrancePeople, observedAreas, observedPhases, corridorFrames, closestPupils,
        reloadPhase: device === 'pc' ? 'teacher-entry' : 'to-gym', legacySavedSeat: [11, device === 'pc' ? 10 : 9] });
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
