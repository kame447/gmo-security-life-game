/** Real-time school procession benchmark. The draw sample includes background preparation. */
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

const repo = resolve(process.argv[2] ?? fileURLToPath(new URL('../..', import.meta.url)));
const output = resolve(process.argv[3] ?? `${repo}/docs/review/school-motion-20261207/measurement`);
const require = createRequire(`${repo}/game/package.json`);
const { chromium } = require('playwright');
const vitePackage = require.resolve('vite/package.json');
const { createServer } = await import(pathToFileURL(resolve(vitePackage, '../dist/node/index.js')));
const runtime = { executablePath: process.env.SLG_BROWSER_PATH || undefined, args: JSON.parse(process.env.SLG_BROWSER_ARGS || '[]') };
const server = await createServer({ root: `${repo}/game`, server: { host: '127.0.0.1', port: 0, hmr: false, watch: null } });
await server.listen();
const origin = server.resolvedUrls.local[0].replace(/\/$/, '');
const browser = await chromium.launch({ headless: true, ...runtime });
const slot = 'slg-map-save-v1.review.procession-perf';
await mkdir(output, { recursive: true });
try {
  const seed = await browser.newPage();
  await seed.goto(`${origin}/?review=1&skipOpening=1`, { waitUntil: 'networkidle' });
  const save = await seed.evaluate(async () => {
    const { buildWorld } = await import('/src/world/index.ts');
    const { positionAt } = await import('/src/map/explorer.ts');
    const { DEFAULT_APPEARANCE } = await import('/src/core/appearance.ts');
    const { createSave } = await import('/src/state/save.ts');
    const { newStoryState, EXPERIENCE_STEP_LAYOUT } = await import('/src/story/state.ts');
    const { STORY_EXPERIENCES } = await import('/src/story/experience/integration.ts');
    const { STORY_ERRANDS } = await import('/src/story/config.ts');
    const data = createSave(buildWorld(), positionAt({ areaId: 'school-classroom-interior', x: 12, y: 9, facing: 'left' }),
      DEFAULT_APPEARANCE, { moneyYen: 12_000, items: [] });
    data.story = { ...newStoryState(EXPERIENCE_STEP_LAYOUT, STORY_EXPERIENCES.layout), phase: 'stage', stageIndex: 0,
      schoolOnboarding: true, classConfirmed: true, bikeChoice: 'site-a', errandsDone: STORY_ERRANDS.map(item => item.id),
      entranceHomeroom: 'story.jh.entrance', entranceSequence: { school: 'story.jh.entrance', phase: 'to-gym' } };
    return data;
  });
  await seed.close();
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 },
    storageState: { cookies: [], origins: [{ origin, localStorage: [{ name: slot, value: JSON.stringify(save) }] }] } });
  const page = await context.newPage();
  await page.addInitScript(() => {
    const next = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = callback => next(time => {
      if (!window.__processionProfile && window.__slg && window.__slgSchoolProcession) {
        const { renderer, frames } = window.__slg, procession = window.__slgSchoolProcession;
        const raw = window.__processionProfile = { render: [], update: [] };
        renderer.measureTimings = true; frames.start();
        const draw = renderer.draw.bind(renderer), update = procession.update.bind(procession);
        renderer.draw = (view, seconds) => {
          const start = performance.now();
          const result = draw(view, seconds);
          raw.render.push({ time: performance.now(), segment: procession.segment ?? 'initial', ms: performance.now() - start,
            actors: view.scriptedActors?.length ?? 0, areaId: view.area.def.id,
            baked: renderer.stats.chunksBakedThisFrame, timings: { ...renderer.stats.timings } });
          return result;
        };
        procession.update = dt => {
          const start = performance.now(), segment = procession.segment;
          const result = update(dt);
          raw.update.push({ segment, ms: performance.now() - start });
          return result;
        };
      }
      callback(time);
    });
  });
  const cdp = await context.newCDPSession(page);
  await cdp.send('Profiler.enable'); await cdp.send('Profiler.start');
  await page.goto(`${origin}/?localReview=procession-perf&skipOpening=1`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__slgStory?.save().entranceSequence?.phase === 'ceremony' &&
    !window.__slgSchoolProcession?.active, null, { timeout: 60_000 });
  const { profile } = await cdp.send('Profiler.stop');
  const raw = await page.evaluate(() => ({ ...window.__processionProfile, frames: window.__slg.frames.stop() }));
  const stats = samples => {
    const sorted = [...samples].sort((a, b) => a - b);
    return { count: sorted.length, mean: sorted.reduce((sum, value) => sum + value, 0) / sorted.length,
      p50: sorted[Math.floor(sorted.length * .5)], p95: sorted[Math.floor(sorted.length * .95)], max: sorted.at(-1) };
  };
  const summary = {
    repo, viewport: { width: 1280, height: 800 },
    segments: Object.fromEntries([...new Set(raw.render.map(frame => frame.segment))].map(segment => {
      const rows = raw.render.filter(frame => frame.segment === segment);
      return [segment, { renderMs: stats(rows.map(frame => frame.ms)),
        updateMs: stats(raw.update.filter(frame => frame.segment === segment).map(frame => frame.ms)),
        timings: Object.fromEntries(['gatherMs', 'bakeMs', 'sortMs'].map(key => [key, stats(rows.map(row => row.timings[key] ?? 0))])),
        worst: [...rows].sort((a, b) => b.ms - a.ms).slice(0, 5) }];
    })),
    intervalsMs: stats(raw.frames.map(frame => frame.interval)),
    gameUpdateMs: stats(raw.frames.map(frame => frame.updateMs)),
    wholeDrawMs: stats(raw.frames.map(frame => frame.drawMs)),
    wholeFrameWorkMs: stats(raw.frames.map(frame => frame.updateMs + frame.drawMs)),
    rooms: Object.fromEntries([...new Set(raw.render.map(frame => frame.areaId))].map(areaId => [areaId, {
      firstRender: raw.render.find(frame => frame.areaId === areaId),
      wholeDrawMs: stats(raw.frames.filter(frame => frame.areaId === areaId).map(frame => frame.drawMs)),
      wholeFrameWorkMs: stats(raw.frames.filter(frame => frame.areaId === areaId).map(frame => frame.drawMs + frame.updateMs)),
    }])),
  };
  await writeFile(`${output}/raw.json`, JSON.stringify(raw));
  await writeFile(`${output}/summary.json`, JSON.stringify(summary, null, 2) + '\n');
  await writeFile(`${output}/cpu.cpuprofile`, JSON.stringify(profile));
  await page.screenshot({ path: `${output}/gym.png` });
  console.log(JSON.stringify({ output, wholeFrameWorkMs: summary.wholeFrameWorkMs, rooms: summary.rooms }, null, 2));
  await context.close();
} finally { await browser.close(); await server.close(); }
