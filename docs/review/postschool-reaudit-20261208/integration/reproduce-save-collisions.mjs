import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

// Read pinned Git objects without checking out or changing either worktree.
// Usage: node reproduce-save-collisions.mjs [integrated-repo] [result.json]
const evidenceDir = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(process.argv[2] ?? path.join(evidenceDir, '../gmo-postschool-integrated-check'));
const game = path.join(repo, 'game');
const output = process.argv[3] ?? path.join(evidenceDir, 'collision-reproductions.json');
const require = createRequire(path.join(game, 'package.json'));
const { createServer } = await import(pathToFileURL(require.resolve('vite')).href);
const git = (...args) => execFileSync('git', ['-C', repo, ...args], { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 }).trimEnd();
const pins = {
  pr310: '5641535cb7df6c0bc061f3ca64cee1bea73c799a',
  pr314: 'a0a981731a858ab77d9112d01093e959ff0fc7cb',
};
const servers = [];

async function runtime(ref) {
  const sourceCache = new Map();
  const server = await createServer({
    root: game, configFile: false,
    cacheDir: path.join('/tmp', `gmo-save-collision-${ref ?? 'integrated'}`),
    optimizeDeps: { noDiscovery: true, include: [] },
    server: { middlewareMode: true, hmr: false }, appType: 'custom',
    plugins: ref ? [{
      name: 'pinned-git-source', enforce: 'pre',
      load(id) {
        const relative = path.relative(game, id.split('?')[0]);
        if (!relative.startsWith('src/') || !relative.endsWith('.ts')) return null;
        if (!sourceCache.has(relative)) sourceCache.set(relative, git('show', `${ref}:game/${relative}`));
        return sourceCache.get(relative);
      },
    }] : [],
  });
  servers.push(server);
  const config = await server.ssrLoadModule('/src/story/config.ts');
  const state = await server.ssrLoadModule('/src/story/state.ts');
  const integration = await server.ssrLoadModule('/src/story/experience/integration.ts');
  const events = await server.ssrLoadModule('/src/story/events.ts');
  const life = await server.ssrLoadModule('/src/events/life-state.ts');
  const lifeDirector = await server.ssrLoadModule('/src/events/director.ts');
  const storyDirector = await server.ssrLoadModule('/src/story/director.ts');
  await server.close();
  servers.splice(servers.indexOf(server), 1);
  return { ref, config, state, integration, events, life, lifeDirector, storyDirector };
}

function savedAfter(rt, stageId, checkpoint, choices) {
  const layout = rt.integration.STORY_EXPERIENCES.layout;
  const stageIndex = layout.stages.findIndex(stage => stage.id === stageId);
  const steps = layout.stages[stageIndex].steps;
  const index = steps.findIndex(step => step.eventId === checkpoint);
  assert(index >= 0, `${rt.ref}: checkpoint must exist`);
  const stepsDone = steps.slice(0, index + 1)
    .filter(step => !step.when || rt.storyDirector.meetsCondition(step.when, choices))
    .map(step => step.eventId);
  return {
    ...rt.state.newStoryState(rt.state.EXPERIENCE_STEP_LAYOUT, layout),
    phase: 'stage', stageIndex, stepsDone, choices,
  };
}

function progressFor(rt, saved) {
  const life = new rt.life.LifeState();
  for (const id of saved.stepsDone) life.record(id, saved.choices[id] ?? null);
  for (const [id, choice] of Object.entries(saved.choices)) {
    if (!saved.stepsDone.includes(id)) life.record(id, choice);
  }
  return life.toJSON();
}

function resume(rt, saved, progress) {
  const restored = rt.state.parseStorySave(saved, rt.integration.STORY_EXPERIENCES.layout);
  assert(restored);
  const life = rt.life.LifeState.from(progress);
  const events = new rt.lifeDirector.LifeEventDirector(rt.events.storyExperienceEvents(life), life);
  const story = rt.storyDirector.StoryDirector.resume(restored, events);
  return { restored, currentStep: story.currentStep?.eventId, phase: story.phase, life: life.toJSON() };
}

try {
  const original314 = await runtime(pins.pr314);
  const original310 = await runtime(pins.pr310);
  const integrated = await runtime();
  const cases = [
    { name: 'PR314だけを先に適用した高校保存へ、PR310の高校フローを追加', rt: original314,
      stage: 'high-school', checkpoint: 'story.hs.trip-photo',
      choices: { 'story.jh.club': 'none', 'story.hs.trip-photo': 'leave' } },
    { name: 'PR310だけを先に適用した定年直後保存へ、PR314の一週間を追加', rt: original310,
      stage: 'later', checkpoint: 'story.later.retire',
      choices: { 'story.work.usb': 'report', 'story.work.account-sale': 'check',
        'story.univ.confession': 'friends', 'story.univ.living': 'home',
        'story.later.parents': 'service', 'story.later.retire': 'retire' } },
  ];
  const reproductions = cases.map(test => {
    const saved = savedAfter(test.rt, test.stage, test.checkpoint, test.choices);
    const life = progressFor(test.rt, saved);
    return { name: test.name, originalCommit: test.rt.ref, saved, life,
      beforeIntegration: resume(test.rt, saved, life), afterIntegration: resume(integrated, saved, life) };
  });

  // An older parent-care checkpoint may be loaded by either branch just before retirement.
  // Both retire choices retain the same IDs, score, effects, and persisted life history.
  const baseline = { v: 1, stats: {}, flags: {}, history: [] };
  const retirement = [original310, original314].map(rt => {
    const life = rt.life.LifeState.from(baseline);
    const definitions = rt.events.storyExperienceEvents(life);
    const event = definitions.find(item => item.id === 'story.later.retire');
    const events = new rt.lifeDirector.LifeEventDirector([event], life);
    assert(events.begin(event.id, { areaId: 'office-interior' }));
    const outcome = events.choose('retire');
    assert(outcome);
    return { ref: rt.ref, effects: outcome.choice.effects ?? [],
      score: outcome.choice.score, life: life.toJSON() };
  });
  const oldLater = reproductions[1];
  const laterAmbiguity = {
    retirement,
    persistedLifeEqual: JSON.stringify(retirement[0].life) === JSON.stringify(retirement[1].life),
    retirementScoresEqual: JSON.stringify(retirement[0].score) === JSON.stringify(retirement[1].score),
    sameSaveLoadedByOriginal310: resume(original310, oldLater.saved, oldLater.life),
    sameSaveLoadedByOriginal314: resume(original314, oldLater.saved, oldLater.life),
    limitation: '旧parents完了後に314へ更新してretireだけ新しく経験した保存は、310でretireを経験した保存と同一になり得る。stepRevisionは両方6で、既存StorySave/LifeStateに生成版を一意に示す情報がない。',
  };
  assert(laterAmbiguity.persistedLifeEqual);
  assert(laterAmbiguity.retirementScoresEqual);
  const result = {
    verifiedAtUtc: new Date().toISOString(), integratedHead: git('rev-parse', 'HEAD'),
    pinnedOriginals: pins,
    method: 'Vite SSR loads each original branch directly from immutable git show objects through a read-only plugin. The integrated runtime uses the actual working tree. Fixtures preserve each original stage order and completed conditional steps.',
    reproductions, laterAmbiguity,
  };
  writeFileSync(output, JSON.stringify(result, null, 2) + '\n');
  console.log(JSON.stringify({ output, integratedHead: result.integratedHead,
    cases: reproductions.map(item => ({ name: item.name, revision: item.saved.stepRevision,
      before: item.beforeIntegration.currentStep, after: item.afterIntegration.currentStep })),
    persistedLifeEqual: laterAmbiguity.persistedLifeEqual,
    retirementScoresEqual: laterAmbiguity.retirementScoresEqual,
  }, null, 2));
} finally {
  await Promise.allSettled(servers.map(server => server.close()));
}
