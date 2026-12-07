import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { discoverScenarios, expandScenarios, planShards } from './e2e-shards.mjs';
import { railViewports, selectRailViewports } from '../lib/rail-structure-viewports.mjs';

test('discovery matches the existing E2E filename convention', () => {
  const directory = mkdtempSync(join(tmpdir(), 'e2e-shards-'));
  try {
    const scenarios = ['e2e.mjs', 'e2e-.mjs', 'e2e-new.mjs'];
    for (const name of [...scenarios, 'perf.mjs', 'e2e-helper.ts', 'e2e-other.mjs.bak']) {
      writeFileSync(join(directory, name), '');
    }
    assert.deepEqual(discoverScenarios(directory), [...scenarios].sort());
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test('editor-only browser scenarios can be paused without removing gameplay scenarios', () => {
  const directory = mkdtempSync(join(tmpdir(), 'e2e-editor-pause-'));
  try {
    const ordinary = ['e2e.mjs', 'e2e-full-life.mjs', 'e2e-minimap.mjs'];
    const editor = ['e2e-editor.mjs', 'e2e-map-editor.mjs', 'e2e-world-editor-outdoor.mjs', 'e2e-world-editor-new.mjs'];
    for (const name of [...ordinary, ...editor]) writeFileSync(join(directory, name), '');
    assert.deepEqual(discoverScenarios(directory, { includeEditor: false }), [...ordinary].sort());
    assert.deepEqual(discoverScenarios(directory, { includeEditor: true }), [...ordinary, ...editor].sort());
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test('every discovered scenario is assigned exactly once, including new scripts', () => {
  const names = [...discoverScenarios(), 'e2e-new-unmeasured-scenario.mjs'];
  const shards = planShards(names, 5);
  const assigned = shards.flatMap(shard => shard.scripts);
  assert.deepEqual(assigned.sort(), expandScenarios(names).sort());
  assert.equal(new Set(assigned).size, expandScenarios(names).length);
  assert.ok(shards.every(shard => shard.scripts.length > 0));
  assert.deepEqual(planShards([...names].reverse(), 5), shards);
});

test('rail viewport coverage is identical locally and across CI tasks', () => {
  const script = 'e2e-rail-structure.mjs';
  const expected = ['desktop', 'portrait', 'landscape'];
  assert.deepEqual(railViewports.map(([name]) => name), expected);
  assert.deepEqual(selectRailViewports([]), railViewports);
  assert.deepEqual(expected.flatMap(name => selectRailViewports(['--viewport', name])), railViewports);
  for (const args of [['--viewport'], ['--viewport', 'typo'], ['--other', 'desktop'], ['--viewport', 'desktop', 'portrait']]) {
    assert.throws(() => selectRailViewports(args));
  }
  const assigned = planShards(['e2e.mjs', script], 4).flatMap(shard => shard.scripts);
  assert.deepEqual(assigned.sort(), ['e2e.mjs', ...expected.map(name => script + '#' + name)].sort());
  assert.equal(new Set(assigned).size, 4);
});

test('weights balance the longest scenarios and unknown scripts get a fallback', () => {
  const names = ['e2e.mjs', 'e2e-a.mjs', 'e2e-b.mjs', 'e2e-c.mjs', 'e2e-d.mjs'];
  const weights = { 'e2e.mjs': 100, 'e2e-a.mjs': 80, 'e2e-b.mjs': 20, 'e2e-c.mjs': 10 };
  const shards = planShards(names, 2, weights);
  assert.deepEqual(shards.map(shard => shard.seconds), [130, 140]);
  assert.equal(shards.reduce((sum, shard) => sum + shard.seconds, 0), 270);
});

test('invalid, empty or incomplete plans cannot silently pass', () => {
  assert.throws(() => planShards(['e2e-a.mjs'], 1));
  assert.throws(() => planShards(['e2e.mjs', 'e2e.mjs'], 2));
  assert.throws(() => planShards(['e2e.mjs', 'other.mjs'], 1));
  assert.throws(() => planShards(['e2e.mjs'], 2));
  assert.throws(() => planShards(['e2e.mjs'], 0));
  assert.throws(() => planShards(['e2e.mjs'], 1, { 'e2e.mjs': -1 }));
});

test('CLI output for the matrix covers the same files and rejects bad indices', () => {
  const cli = fileURLToPath(new URL('./e2e-shards.mjs', import.meta.url));
  const actual = [];
  for (let index = 0; index < 5; index++) {
    actual.push(...execFileSync(process.execPath, [cli, String(index), '5'], { encoding: 'utf8' }).trim().split('\n'));
  }
  assert.deepEqual(actual.sort(), expandScenarios(discoverScenarios()).map(name => 'scripts/' + name).sort());
  assert.throws(() => execFileSync(process.execPath, [cli, '5', '5'], { stdio: 'pipe' }));
});
