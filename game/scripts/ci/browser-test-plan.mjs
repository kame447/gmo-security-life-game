import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { discoverScenarios, expandScenarios, planShards } from './e2e-shards.mjs';

const smoke = 'e2e.mjs';
const scriptsPath = 'game/scripts/';
const scenarioAliases = new Map([
  ['e2e-bag-inventory.mjs', ['e2e-bag-hotbar.mjs', 'e2e-inventory.mjs']],
]);

const isDocumentation = path => path.startsWith('docs/') || /(?:^|\/)README\.md$/.test(path) ||
  path === 'AGENTS.md' || path === '.github/pull_request_template.md' ||
  path === 'assets/images/branding/title/PROVENANCE.md';
const isUnitTest = path => /^game\/tests\/.+\.test\.(?:ts|mjs)$/.test(path);
const isFileChange = status => ['A', 'D', 'M'].includes(status);

function findScenario(path, scripts) {
  if (!path.startsWith(scriptsPath)) return null;
  const name = path.slice(scriptsPath.length);
  return scripts.has(name) ? name : null;
}

export function parseChanges(diff) {
  if (diff === '') return [];
  const parts = diff.split('\0');
  if (parts.pop() !== '' || parts.length % 2 !== 0) return null;
  const changes = [];
  for (let i = 0; i < parts.length; i += 2) {
    if (!/^[A-Z]$/.test(parts[i]) || !parts[i + 1]) return null;
    changes.push({ status: parts[i], path: parts[i + 1] });
  }
  return changes;
}

export function planSelection(changes, scripts, isMainPush = false) {
  const all = reason => ({ mode: 'full', reason, scripts: [...scripts] });
  if (changes === null) return all('No reliable diff or a full run was requested by the trigger');
  if (!changes.length) return all('Empty diff');
  const available = new Set(scripts);
  const selected = new Set();
  for (const { status, path } of changes) {
    if (!isFileChange(status)) return all('An unexpected change status was found');
    if (isDocumentation(path) || path.startsWith('infra/')) continue;
    if (isMainPush) return all('Main runs the full browser suite for game and other changes');
    if (isUnitTest(path)) continue;
    if (status !== 'M') return all('A browser-relevant path was added or removed');
    const script = findScenario(path, available);
    if (!script) return all('A changed path is outside the allowlist');
    selected.add(script);
    for (const alias of scenarioAliases.get(script) ?? []) selected.add(alias);
  }
  if (!selected.size) return {
    mode: 'skip',
    reason: isMainPush ? 'Only documentation or infrastructure changed' : 'Only documentation, infrastructure, or unit tests changed',
    scripts: [],
  };
  selected.add(smoke);
  if ([...selected].some(script => !available.has(script))) {
    return all('A required candidate scenario is missing');
  }
  return { mode: 'targeted', reason: 'Only existing scenario scripts changed among browser inputs', scripts: [...selected].sort() };
}

export function planBrowserMatrix(plan) {
  if (plan.mode === 'skip') return { include: [] };
  if (plan.scripts.some(name => /[#\r\n]/.test(name))) {
    throw new Error('A scenario name uses a reserved task separator');
  }
  const count = Math.min(5, expandScenarios(plan.scripts).length);
  const shards = planShards(plan.scripts, count);
  return { include: shards.map(({ scripts }, i) => ({
    shard: i + 1,
    tasks: scripts.map(name => 'scripts/' + name).join('\n'),
  })) };
}

export function planCi(changes, scripts) {
  const full = { docs: true, game: true, terraform: true };
  if (!changes?.length) return full;
  const jobs = { docs: false, game: false, terraform: false };
  const scenarios = new Set(scripts);
  for (const { status, path } of changes) {
    if (!isFileChange(status)) return full;
    // Removing a file can break links in unmodified Markdown.
    jobs.docs ||= status === 'D' || /\.md$/i.test(path);
    if (isDocumentation(path)) jobs.docs = true;
    else if (path.startsWith('infra/')) jobs.terraform = true;
    else if (path.startsWith('game/') || path.startsWith('assets/')) {
      jobs.game ||= status !== 'M' || !findScenario(path, scenarios);
    }
    else return full;
  }
  return jobs;
}

export function readChanges(event, base, head, cwd, git = execFileSync) {
  if (!['pull_request', 'push'].includes(event) ||
      ![base, head].every(sha => /^[a-f0-9]{40}$/.test(sha ?? ''))) return null;
  try {
    const options = { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] };
    // Verify the base and head against the tested checkout before narrowing.
    const headRef = event === 'pull_request' ? 'HEAD^2' : 'HEAD';
    const shas = git('git', ['rev-parse', 'HEAD^1', headRef], options).trim();
    if (shas !== `${base}\n${head}`) return null;
    return parseChanges(git('git', [
      'diff', '--no-ext-diff', '--no-renames', '--name-status', '-z', base, 'HEAD', '--',
    ], options));
  } catch {
    return null;
  }
}

function main() {
  const { GITHUB_EVENT_NAME, GITHUB_SHA, PR_BASE_SHA, PR_HEAD_SHA, PUSH_BEFORE_SHA,
    GITHUB_OUTPUT, GITHUB_STEP_SUMMARY } = process.env;
  const isMainPush = GITHUB_EVENT_NAME === 'push';
  const changes = readChanges(GITHUB_EVENT_NAME, isMainPush ? PUSH_BEFORE_SHA : PR_BASE_SHA,
    isMainPush ? GITHUB_SHA : PR_HEAD_SHA, new URL('../../../', import.meta.url));
  const scripts = discoverScenarios();
  let outputs;
  let summary;
  if (process.argv[2] === '--ci') {
    outputs = planCi(changes, scripts);
    summary = ['## CI job selection', '', ...Object.entries(outputs).map(([job, run]) =>
      `- ${job}: ${run ? 'scheduled' : 'skipped for this diff'}`)];
  } else {
    const plan = planSelection(changes, scripts, isMainPush);
    const matrix = planBrowserMatrix(plan);
    outputs = { mode: plan.mode, matrix: JSON.stringify(matrix) };
    summary = [
      '## Browser E2E selection', '',
      `Planned: ${plan.scripts.length} / ${scripts.length} scripts (${plan.mode}) in ${matrix.include.length} shards. ${plan.reason}.`,
    ];
    if (plan.mode === 'targeted') summary.push('', ...plan.scripts.map(name => '- `' + name + '`'));
  }
  console.log(summary.join('\n'));
  if (GITHUB_STEP_SUMMARY) appendFileSync(GITHUB_STEP_SUMMARY, summary.join('\n') + '\n');
  if (GITHUB_OUTPUT) {
    appendFileSync(GITHUB_OUTPUT, Object.entries(outputs).map(([key, value]) => `${key}=${value}\n`).join(''));
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
