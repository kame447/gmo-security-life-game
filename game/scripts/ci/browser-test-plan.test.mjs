import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { parseChanges, planBrowserMatrix, planCi, planSelection, readChanges } from './browser-test-plan.mjs';
import { discoverScenarios, expandScenarios } from './e2e-shards.mjs';

// Selection rules are checked against a fixed inventory (including retired scenario names),
// so trimming the real E2E set does not change what these rules mean.
const existing = discoverScenarios();
const scripts = [...new Set([...existing, 'e2e-bag-hotbar.mjs', 'e2e-bag-inventory.mjs', 'e2e-inventory.mjs',
  'e2e-rail-structure.mjs', 'e2e-world-editor.mjs'])].sort();
const change = (path, status = 'M') => ({ path, status });
const plannedTasks = matrix => matrix.include.flatMap(row => row.tasks.split('\n')).sort();

test('editing existing browser scenarios selects the union and one copy of smoke', () => {
  const plan = planSelection([
    change('game/scripts/e2e-world-editor.mjs'), change('game/scripts/e2e-rail-structure.mjs'),
    change('game/scripts/e2e.mjs'), change('game/scripts/e2e-rail-structure.mjs'),
    change('game/tests/dialog-log.test.ts'), change('docs/local-setup.md'),
  ], scripts);
  assert.equal(plan.mode, 'targeted');
  assert.deepEqual(plan.scripts, ['e2e-rail-structure.mjs', 'e2e-world-editor.mjs', 'e2e.mjs']);
});

test('editing a scenario script also selects existing entry points that execute it', () => {
  const plan = planSelection([change('game/scripts/e2e-bag-inventory.mjs')], scripts);
  assert.deepEqual(plan.scripts, ['e2e-bag-hotbar.mjs', 'e2e-bag-inventory.mjs', 'e2e-inventory.mjs', 'e2e.mjs']);
  const directory = new URL('../', import.meta.url);
  for (const name of existing) {
    const source = readFileSync(new URL(name, directory), 'utf8');
    // Cover static sibling references, including the inventory aliases' side-effect imports.
    for (const [, dependency] of source.matchAll(/['"`]\.\/(e2e(?:-[^/'"`]*)?\.mjs)['"`]/g)) {
      assert.ok(scripts.includes(dependency), `${name} references unknown scenario ${dependency}`);
      const dependencyPlan = planSelection([change('game/scripts/' + dependency)], scripts);
      assert.ok(dependencyPlan.scripts.includes(name), `${name} references ${dependency}`);
    }
  }
});

test('documentation, infrastructure and unit-test-only PRs explicitly skip browser scenarios', () => {
  const plan = planSelection([
    change('README.md'), change('game/README.md'), change('docs/new.md', 'A'),
    change('infra/frontend.tf'), change('game/tests/dialog-log.test.ts'),
    change('game/tests/world-editor-save-multi.test.mjs', 'D'),
  ], scripts);
  assert.equal(plan.mode, 'skip');
  assert.deepEqual(plan.scripts, []);
  assert.deepEqual(planBrowserMatrix(plan), { include: [] });
});

test('main pushes execute all browser scenarios for game changes and skip only unrelated changes', () => {
  for (const path of ['game/scripts/e2e.mjs', 'game/tests/dialog-log.test.ts', 'game/src/ui/dialog-log-panel.ts',
    'assets/images/branding/title/opening-a-street.png', '.github/workflows/e2e.yml', 'new-root-file']) {
    const plan = planSelection([change(path)], scripts, true);
    assert.equal(plan.mode, 'full', path);
    assert.deepEqual(plan.scripts, scripts, path);
  }
  assert.equal(planSelection([change('docs/product.md'), change('infra/frontend.tf')], scripts, true).mode, 'skip');
  assert.equal(planSelection(null, scripts, true).mode, 'full');
});

test('shared game, dependency, fixture, asset, workflow and unknown changes keep full browser E2E', () => {
  for (const path of [
    'game/src/world/interiors.ts', 'game/src/editor-persistence/map.ts', 'game/src/events/dialog-log.ts',
    'game/src/ui/controller.ts', 'game/src/ui/dialog-log-panel.ts', 'game/src/ui/dialog-log.css',
    'game/public/sprite.png', 'game/package-lock.json',
    'assets/images/objects/props/interiors/school/student-desk.png', 'assets/images/branding/title/opening-a-street.png',
    '.github/workflows/e2e.yml', 'game/scripts/lib/gameplay-url.mjs', 'game/src/new.ts',
    'game/tests/fixtures/life-foundation/story-v1.json', 'game/scripts/e2e-unknown.mjs', 'src/unknown',
  ]) {
    const plan = planSelection([change('game/scripts/e2e-story.mjs'), change(path)], scripts);
    assert.equal(plan.mode, 'full', path);
    assert.deepEqual(plan.scripts, scripts, path);
  }
});

test('missing diffs, empty diffs, unexpected changes and missing mapped scenarios do not narrow', () => {
  for (const diff of [null, [], [change('game/scripts/e2e-new.mjs', 'A')],
    [change('game/scripts/e2e-story.mjs', 'D')], [change('docs/product.md', 'T')]]) {
    assert.equal(planSelection(diff, scripts).mode, 'full');
  }
  const missingAlias = scripts.filter(name => name !== 'e2e-bag-hotbar.mjs');
  assert.equal(planSelection([change('game/scripts/e2e-bag-inventory.mjs')], missingAlias).mode, 'full');
});

test('matrices contain only the selected executable tasks, capped at five nonempty shards', () => {
  const plan = planSelection([change('game/scripts/e2e-rail-structure.mjs')], scripts);
  const matrix = planBrowserMatrix(plan);
  assert.deepEqual(matrix.include.map(shard => shard.shard), [1, 2, 3, 4]);
  assert.deepEqual(plannedTasks(matrix), [
    'scripts/e2e-rail-structure.mjs#desktop', 'scripts/e2e-rail-structure.mjs#landscape',
    'scripts/e2e-rail-structure.mjs#portrait', 'scripts/e2e.mjs',
  ]);
  const full = planBrowserMatrix(planSelection(null, scripts));
  assert.equal(full.include.length, 5);
  assert.ok(full.include.every(shard => shard.tasks.length));
  assert.deepEqual(plannedTasks(full), expandScenarios(scripts).map(name => 'scripts/' + name).sort());
  assert.equal(planBrowserMatrix(planSelection([change('game/scripts/e2e.mjs')], scripts)).include.length, 1);
  assert.throws(() => planBrowserMatrix({ mode: 'full', scripts: [] }));
  assert.throws(() => planBrowserMatrix({ mode: 'full', scripts: ['e2e.mjs', 'e2e-bad#separator.mjs'] }));
});

test('normal CI selects the affected job families and protects relative links when files are removed', () => {
  const ci = paths => planCi(paths, scripts);
  assert.deepEqual(ci([change('README.md'), change('docs/local-setup.md')]), { docs: true, game: false, terraform: false });
  assert.deepEqual(ci([change('infra/frontend.tf')]), { docs: false, game: false, terraform: true });
  assert.deepEqual(ci([change('game/tests/dialog-log.test.ts')]), { docs: false, game: true, terraform: false });
  assert.deepEqual(ci([change('game/scripts/e2e-story.mjs')]), { docs: false, game: false, terraform: false });
  assert.deepEqual(ci([change('game/scripts/lib/gameplay-url.mjs')]), { docs: false, game: true, terraform: false });
  assert.deepEqual(ci([change('game/src/deleted.ts', 'D')]), { docs: true, game: true, terraform: false });
  assert.deepEqual(ci([change('assets/images/branding/title/opening-a-street.png'), change('infra/api.tf')]),
    { docs: false, game: true, terraform: true });
  for (const diff of [null, [], [change('.github/workflows/ci.yml')], [change('docs/product.md', 'T')]]) {
    assert.deepEqual(ci(diff), { docs: true, game: true, terraform: true });
  }
});

test('decodes NUL-separated paths and rejects a truncated or unexpected diff', () => {
  assert.deepEqual(parseChanges(['M', 'game/日本語 と 空白', 'D', 'game/a\nb.mjs', ''].join('\0')), [
    change('game/日本語 と 空白'), change('game/a\nb.mjs', 'D'),
  ]);
  assert.equal(parseChanges('M\0game/a.ts'), null);
  assert.equal(parseChanges('R100\0old\0new\0'), null);
  assert.deepEqual(parseChanges(''), []);
});

test('diffs the tested checkout against its verified first parent', () => {
  const base = 'a'.repeat(40);
  const head = 'b'.repeat(40);
  for (const [event, headRef] of [['pull_request', 'HEAD^2'], ['push', 'HEAD']]) {
    assert.deepEqual(readChanges(event, base, head, '.', (cmd, args) => {
      assert.equal(cmd, 'git');
      if (args[0] === 'rev-parse') {
        assert.deepEqual(args, ['rev-parse', 'HEAD^1', headRef]);
        return `${base}\n${head}\n`;
      }
      assert.deepEqual(args, ['diff', '--no-ext-diff', '--no-renames', '--name-status', '-z', base, 'HEAD', '--']);
      return 'M\0game/scripts/e2e-story.mjs\0';
    }), [change('game/scripts/e2e-story.mjs')]);
  }
  assert.equal(readChanges('pull_request', 'HEAD', head, '.', () => assert.fail()), null);
  assert.equal(readChanges('merge_group', base, head, '.', () => assert.fail()), null);
  assert.equal(readChanges('push', base, head, '.', () => `${head}\n${base}\n`), null);
  assert.equal(readChanges('pull_request', base, head, '.', () => { throw Error('history unavailable'); }), null);
});
