import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

// From the repository root:
// SLG_BROWSER_PATH=/tmp/chromium SLG_SHOTS=/tmp/role-scenes node docs/review/isometric-detail-polish-20261207/people/role-fixes/capture-scenes.mjs
// This creates two isolated review saves, then uses the normal game and Z input.
// It is a conditional-scene check, not a substitute for the separate full play-through.
const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../../../..');
const gameRoot = join(root, 'game');
const out = resolve(process.env.SLG_SHOTS ?? '/tmp/isometric-role-scenes');
await mkdir(out, { recursive: true });
try { await access(join(out, 'scene-capture.json')); throw new Error(`Capture already exists: ${out}. Use a fresh SLG_SHOTS directory.`); }
catch (error) { if (error.code !== 'ENOENT') throw error; }
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
const sourceCommit = git('rev-parse', 'HEAD');
const changedSource = git('diff', '--name-only', 'HEAD', '--', 'game/src');
assert.equal(changedSource, '', 'Capture requires committed production sources.');
const sourceHashes = {};
for (const file of ['game/src/render/people/profiles.ts', 'game/src/render/people/human.ts',
  'game/src/story/experience/life-changes.ts', 'game/src/story/experience/later-game.ts']) {
  sourceHashes[file] = createHash('sha256').update(await readFile(join(root, file))).digest('hex');
}
const { chromium } = await import(pathToFileURL(join(gameRoot, 'node_modules/playwright/index.mjs')));
const { createServer } = await import(pathToFileURL(join(gameRoot, 'node_modules/vite/dist/node/index.js')));
const server = process.env.SLG_URL ? undefined : await createServer({ root: gameRoot, configFile: join(gameRoot, 'vite.config.ts'),
  server: { host: '127.0.0.1', port: 0, strictPort: false }, logLevel: 'warn' });
if (server) await server.listen();
const base = process.env.SLG_URL ?? server.resolvedUrls.local[0];
const browser = await chromium.launch({ headless: true, executablePath: process.env.SLG_BROWSER_PATH, args: ['--no-sandbox'] });
const cases = [
  { id: 'new-office-colleague', actorId: 'office-colleague', sprite: 'friend', name: '新しい職場の同僚',
    areaId: 'office-interior', stage: 'work', phase: 'milestone',
    choices: { 'story.univ.living': 'home', 'story.work.job-offer': 'move' },
    identity: 'new-office-colleague', garment: 'blazer', eventKey: 'office.colleague',
    dialogueName: '同僚', choiceTitle: '同僚との休憩', eventId: 'story.optional.work.break' },
  { id: 'later-game-sister', actorId: 'later-game-family', sprite: 'mother', name: '姉',
    areaId: 'home-family-interior', stage: 'later', phase: 'stage', stepId: 'story.later.nephew-game',
    choices: { 'story.univ.living': 'home', 'story.univ.confession': 'date', 'story.work.partner': 'career' },
    identity: 'later-game-sister', garment: 'cardigan', eventKey: 'story.later.game-family',
    dialogueName: '姉', choiceTitle: '甥のゲーム課金', eventId: 'story.later.nephew-game' },
];
const errors = [], records = [];
const saveImage = async (file, bytes) => {
  await writeFile(join(out, file), bytes);
  return { file, sha256: createHash('sha256').update(bytes).digest('hex') };
};
try {
  for (const spec of cases) {
    console.log(JSON.stringify({ case: spec.id, status: 'starting' }));
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, serviceWorkers: 'block' });
    const page = await context.newPage();
    page.on('pageerror', error => errors.push({ case: spec.id, error: error.message }));
    await page.route('**/__role-scene-seed.html', route => route.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset="utf-8"><title>Role scene seed</title>' }));
    await page.goto(new URL('/__role-scene-seed.html', base).href);
    const fixture = await page.evaluate(async spec => {
      const [{ buildWorld }, { createSave }, { DEFAULT_APPEARANCE }, { LifeState },
        { newStoryState, EXPERIENCE_STEP_LAYOUT }, { STORY_EXPERIENCES },
        { activeExperiencePlacements, installExperiencePlacements }, { STORY_ERRANDS },
        { positionAt, canStand, MapExplorer }, { SAVE_KEY }] = await Promise.all([
        import('/src/world/index.ts'), import('/src/state/save.ts'), import('/src/core/appearance.ts'),
        import('/src/events/life-state.ts'), import('/src/story/state.ts'), import('/src/story/experience/integration.ts'),
        import('/src/story/experience/registry.ts'), import('/src/story/config.ts'), import('/src/map/explorer.ts'), import('/src/app/local-save.ts'),
      ]);
      const world = buildWorld(), life = new LifeState();
      for (const [event, choice] of Object.entries(spec.choices)) life.record(event, choice);
      const stageIndex = STORY_EXPERIENCES.layout.stages.findIndex(stage => stage.id === spec.stage);
      const steps = STORY_EXPERIENCES.layout.stages[stageIndex].steps;
      const index = spec.stepId ? steps.findIndex(step => step.eventId === spec.stepId) : steps.length;
      if (index < 0) throw new Error('Missing requested story step');
      const story = { ...newStoryState(EXPERIENCE_STEP_LAYOUT, STORY_EXPERIENCES.layout), phase: spec.phase,
        stageIndex, bikeChoice: 'site-a', bikeOrderReady: true, playerName: 'アキ',
        errandsDone: STORY_ERRANDS.map(item => item.id), stepsDone: steps.slice(0, index).map(item => item.eventId),
        choices: { ...spec.choices } };
      const active = activeExperiencePlacements(STORY_EXPERIENCES.placements, { stageId: spec.stage, stepId: spec.stepId }, life);
      installExperiencePlacements(world, active);
      const area = world.areas.get(spec.areaId), actor = area.interactions.find(item => item.id === spec.actorId);
      if (!actor || actor.sprite !== spec.sprite || actor.name !== spec.name) throw new Error('Conditional role was not installed');
      const candidates = [{ x: actor.x, y: actor.y + 1, facing: 'up' }, { x: actor.x + 1, y: actor.y, facing: 'left' },
        { x: actor.x - 1, y: actor.y, facing: 'right' }, { x: actor.x, y: actor.y - 1, facing: 'down' }];
      const approach = candidates.find(candidate => {
        const player = positionAt({ ...candidate, areaId: spec.areaId });
        return canStand(area, player.x, player.y) && new MapExplorer(world, player, () => {}).facingInteraction()?.id === actor.id;
      });
      if (!approach) throw new Error('No legal adjacent conversation position');
      const data = createSave(world, positionAt({ ...approach, areaId: spec.areaId }), DEFAULT_APPEARANCE, { moneyYen: 120000, items: [] });
      data.story = story; data.life = life.toJSON(); data.phone.owned = true;
      const slot = `role-fix-${spec.id}`;
      localStorage.setItem(SAVE_KEY, 'untouched-normal-save-sentinel');
      localStorage.setItem(`${SAVE_KEY}.review.${slot}`, JSON.stringify(data));
      return { slot, actor, approach, stageIndex, phase: story.phase, stepsDone: story.stepsDone, choices: story.choices,
        matchingPlacementCount: active.filter(item => item.areaId === spec.areaId && item.interaction?.id === spec.actorId).length };
    }, spec);
    await page.goto(new URL(`/?skipOpening=1&localReview=${fixture.slot}&ambientSeed=123`, base).href, { waitUntil: 'networkidle' });
    await page.waitForFunction(id => window.__slg?.game && window.__slgStory && window.__slg.game.area.interactions.some(actor => actor.id === id), spec.actorId);
    await page.locator('#view').focus();
    // Any standard milestone notice is dismissed through the normal dialog key.
    const initialDialogs = [];
    for (let index = 0; index < 20; index++) {
      const dialog = await page.evaluate(() => window.__slg.game.dialog);
      if (!dialog) break;
      initialDialogs.push(dialog); await page.keyboard.press('KeyZ'); await page.waitForTimeout(60);
    }
    const state = await page.evaluate(async spec => {
      const { characterProfile } = await import('/src/render/people/profiles.ts');
      const { canStand } = await import('/src/map/explorer.ts');
      const { objectGroundFootprint } = await import('/src/core/object-geometry.ts');
      const game = window.__slg.game, story = window.__slgStory, actor = game.area.interactions.find(item => item.id === spec.actorId);
      window.__roleSceneEvents = [];
      game.on(event => window.__roleSceneEvents.push({ ...event }));
      return { actor, player: game.player, phase: story.phase, stage: story.stage.id, stepId: story.currentStep?.eventId,
        lookStage: window.__slg.renderer.lifeStage, profile: characterProfile(actor.sprite, { actorId: actor.id, areaId: game.area.def.id, stage: window.__slg.renderer.lifeStage }),
        facingTarget: game.facingInteraction(), canStandAtApproach: canStand(game.area, game.player.x, game.player.y),
        furnitureFootprintAtActor: game.area.objects.filter(object => {
          const footprint = objectGroundFootprint(object);
          return object.solid && actor.x >= footprint.x && actor.x < footprint.x + footprint.w && actor.y >= footprint.y && actor.y < footprint.y + footprint.h;
        }).map(object => ({ id: object.id, kind: object.kind, x: object.x, y: object.y, w: object.w, h: object.h })),
      };
    }, spec);
    assert.equal(state.actor.name, spec.name); assert.equal(state.actor.sprite, spec.sprite);
    assert.equal(state.profile.identity, spec.identity); assert.equal(state.profile.age, 'adult');
    assert.equal(state.profile.garment, spec.garment); assert.equal(state.facingTarget.id, spec.actorId);
    assert.equal(state.canStandAtApproach, true); assert.deepEqual(state.furnitureFootprintAtActor, []);
    assert.equal(fixture.matchingPlacementCount, 1);
    if (spec.stepId) assert.equal(state.stepId, spec.stepId);
    const images = [];
    images.push(await saveImage(`${spec.id}-game.png`, await page.screenshot()));
    const detail = await page.evaluate(async spec => {
      const [{ Renderer }, { feetAtTile }] = await Promise.all([import('/src/render/renderer.ts'), import('/src/core/coords.ts')]);
      const game = window.__slg.game, actor = game.area.interactions.find(item => item.id === spec.actorId), feet = feetAtTile(actor.x, actor.y);
      const canvas = document.createElement('canvas'), renderer = new Renderer(canvas);
      renderer.resize(1000, 720, 1); renderer.lifeStage = window.__slg.renderer.lifeStage;
      renderer.draw({ area: game.area, player: game.player, appearance: game.appearance, moving: game.moving,
        walkTime: game.walkTime, ambientLife: game.ambientLife, dialog: {}, instant: true, projection: 'isometric',
        facingVector: game.facingVector, visualFacingVector: game.visualFacingVector,
        camera: { centerX: feet.x, centerY: feet.y - 12, zoom: 6 } }, 0);
      return canvas.toDataURL();
    }, spec);
    images.push(await saveImage(`${spec.id}-detail.png`, Buffer.from(detail.split(',')[1], 'base64')));
    await page.locator('#view').focus();
    await page.keyboard.press('KeyZ');
    await page.waitForFunction(() => !!window.__slg.game.dialog);
    const dialogue = await page.evaluate(() => ({ dialog: window.__slg.game.dialog, events: window.__roleSceneEvents }));
    console.log(JSON.stringify({ case: spec.id, dialogue }));
    assert.equal(dialogue.dialog.speaker, spec.dialogueName);
    assert.equal(dialogue.events.filter(event => event.type === 'interact' && event.interactionId === spec.actorId && event.eventKey === spec.eventKey).length, 1);
    assert.equal(await page.locator('#dialog .who').innerText(), spec.dialogueName);
    images.push(await saveImage(`${spec.id}-dialogue.png`, await page.screenshot()));
    let choicePanel;
    if (spec.choiceTitle) {
      for (let i = 0; i < 12; i++) {
        if (await page.locator('#life-choice').isVisible()) break;
        if (await page.evaluate(() => !!window.__slg.game.dialog)) await page.keyboard.press('KeyZ');
        await page.waitForTimeout(80);
      }
      await page.locator('#life-choice').waitFor({ state: 'visible' });
      choicePanel = await page.evaluate(() => {
        const pending = window.__slgStory.lifeEvents.pending;
        return { text: document.querySelector('#life-choice').innerText, dialog: window.__slg.game.dialog,
          eventId: pending.event.id, title: pending.event.title, areaId: pending.areaId, interactionId: pending.interactionId };
      });
      assert.equal(choicePanel.dialog.speaker, spec.dialogueName);
      assert.equal(choicePanel.title, spec.choiceTitle); assert.equal(choicePanel.eventId, spec.eventId);
      assert.equal(choicePanel.interactionId, spec.actorId); assert.equal(choicePanel.areaId, spec.areaId);
      images.push(await saveImage(`${spec.id}-choices.png`, await page.screenshot()));
    }
    assert.equal(await page.evaluate(() => localStorage.getItem('slg-map-save-v1')), 'untouched-normal-save-sentinel');
    records.push({ case: spec.id, fixture, state, initialDialogs, dialogue, choicePanel, images,
      normalSavePreserved: true, interactionInput: 'Focused #view and pressed keyboard KeyZ.' });
    await context.close();
  }
  assert.deepEqual(errors, []);
  await writeFile(join(out, 'scene-capture.json'), JSON.stringify({ sourceCommit, sourceHashes,
    method: 'Isolated review save selects authored branch conditions. Normal main.ts installs the conditional actor. Production Renderer draws the live room and normal keyboard Z starts the interaction. Detail capture changes only camera magnification.',
    scope: 'Two branch scenes, not a new start-to-end play-through. Scene images require separate human visual review.',
    pageErrors: errors, records }, null, 2) + '\n');
  console.log(JSON.stringify({ sourceCommit, cases: records.length, imageCount: records.reduce((n, item) => n + item.images.length, 0), out, errors }));
} finally { await browser.close(); await server?.close(); }
