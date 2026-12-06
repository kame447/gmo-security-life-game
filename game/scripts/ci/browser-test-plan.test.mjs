import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { discoverScripts, parseChanges, planSelection, readPrChanges } from './browser-test-plan.mjs';

const scripts = [
  'e2e-bicycle-touch.mjs', 'e2e-bicycle.mjs', 'e2e-dialog-log-during-dialog.mjs',
  'e2e-dialog-touch.mjs', 'e2e-hud-narrow.mjs', 'e2e-minimap.mjs', 'e2e-mobile-room.mjs',
  'e2e-modal-layout.mjs', 'e2e-phone-simple.mjs', 'e2e-prologue-onboarding.mjs',
  'e2e-rail-structure.mjs', 'e2e-story-hs-slice.mjs', 'e2e-story.mjs',
  'e2e-story-usability.mjs', 'e2e-world-editor.mjs', 'e2e.mjs',
];
const change = (path, status = 'M') => ({ path, status });

test('enumerates the executable scripts, not tests, helpers, or perf scripts', () => {
  assert.deepEqual(discoverScripts([...scripts.toReversed(), 'e2e-example.test.ts', 'perf.mjs', 'lib']), [...scripts].sort());
});

test('dialogue history presentation selects dialogue, phone, story and common smoke', () => {
  const plan = planSelection([change('game/src/ui/dialog-log-panel.ts'), change('game/src/ui/dialog-log.css')], scripts);
  assert.equal(plan.mode, 'targeted');
  assert.deepEqual(plan.scripts, [
    'e2e-bicycle-touch.mjs', 'e2e-bicycle.mjs', 'e2e-dialog-log-during-dialog.mjs',
    'e2e-dialog-touch.mjs', 'e2e-hud-narrow.mjs', 'e2e-minimap.mjs', 'e2e-mobile-room.mjs',
    'e2e-modal-layout.mjs', 'e2e-phone-simple.mjs', 'e2e-prologue-onboarding.mjs', 'e2e-story-hs-slice.mjs',
    'e2e-story-usability.mjs', 'e2e-story.mjs', 'e2e.mjs',
  ]);
});

test('dialogue history changes include real scenarios referencing the panel or its menu', () => {
  const repo = new URL('../../../', import.meta.url);
  const directory = new URL('../', import.meta.url);
  const actual = discoverScripts(readdirSync(directory));
  const relevant = actual.filter(name =>
    /\b(?:btn-log|dialog-log)\b|#menu\b/.test(readFileSync(new URL(name, directory), 'utf8')));
  assert.ok(relevant.length > 0);
  for (const path of ['game/src/ui/dialog-log-panel.ts', 'game/src/ui/dialog-log.css']) {
    assert.match(readFileSync(new URL(path, repo), 'utf8'), /\bbtn-log\b/);
    const plan = planSelection([change(path)], actual);
    assert.equal(plan.mode, 'targeted');
    assert.deepEqual(relevant.filter(name => !plan.scripts.includes(name)), [], path);
  }
});

test('several known test scripts are unioned with smoke and deduplicated', () => {
  const plan = planSelection([
    change('game/scripts/e2e-story.mjs'), change('game/scripts/e2e-phone-simple.mjs'),
    change('game/scripts/e2e-story.mjs'), change('game/scripts/e2e-dialog-log-during-dialog.mjs'),
  ], scripts);
  assert.deepEqual(plan.scripts, [
    'e2e-dialog-log-during-dialog.mjs', 'e2e-phone-simple.mjs', 'e2e-story.mjs', 'e2e.mjs',
  ]);
});

test('world, persistence, dialogue state, shared UI, assets, dependencies and workflows keep full E2E', () => {
  for (const path of [
    'game/src/world/interiors.ts', 'game/src/editor-persistence/map.ts', 'game/src/events/dialog-log.ts',
    'game/src/ui/controller.ts', 'game/public/sprite.png', 'game/package-lock.json',
    'assets/images/objects/props/interiors/school/student-desk.png',
    'assets/images/branding/title/opening-a-street.png',
    '.github/workflows/e2e.yml', 'game/scripts/lib/gameplay-url.mjs', 'game/src/new.ts',
  ]) {
    const plan = planSelection([change('game/src/ui/dialog-log.css'), change(path)], scripts);
    assert.equal(plan.mode, 'full', path);
    assert.deepEqual(plan.scripts, scripts, path);
  }
});

test('does not narrow for missing diff, empty diff, file adds/deletes, or missing required scripts', () => {
  for (const diff of [null, [], [change('game/src/ui/dialog-log.css', 'A')], [change('game/src/ui/dialog-log.css', 'D')]]) {
    assert.equal(planSelection(diff, scripts).mode, 'full');
  }
  assert.equal(planSelection([change('game/src/ui/dialog-log.css')], scripts.filter(s => s !== 'e2e.mjs')).mode, 'full');
});

test('decodes NUL-separated paths and rejects a truncated or unexpected diff', () => {
  assert.deepEqual(parseChanges(['M', 'game/日本語 と 空白', 'D', 'game/a\nb.mjs', ''].join('\0')), [
    change('game/日本語 と 空白'), change('game/a\nb.mjs', 'D'),
  ]);
  assert.equal(parseChanges('M\0game/a.ts'), null);
  assert.equal(parseChanges('R100\0old\0new\0'), null);
  assert.deepEqual(parseChanges(''), []);
});

test('uses the PR merge-base diff, rejects invalid SHAs, and falls back when Git fails', () => {
  const base = 'a'.repeat(40);
  const head = 'b'.repeat(40);
  assert.deepEqual(readPrChanges(base, head, '.', (cmd, args) => {
    assert.equal(cmd, 'git');
    assert.ok(args.includes(base + '...' + head));
    assert.ok(args.includes('--no-renames'));
    return 'M\0game/src/ui/dialog-log.css\0';
  }), [change('game/src/ui/dialog-log.css')]);
  assert.equal(readPrChanges('HEAD', head, '.', () => assert.fail()), null);
  assert.equal(readPrChanges(base, head, '.', () => { throw Error('history unavailable'); }), null);
});
