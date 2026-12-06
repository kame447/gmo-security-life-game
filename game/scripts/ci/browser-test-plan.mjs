import { execFileSync } from 'node:child_process';
import { appendFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const scriptsDir = new URL('../', import.meta.url);
const smoke = 'e2e.mjs';
const dialogLog = [
  'e2e-bicycle-touch.mjs',
  'e2e-bicycle.mjs',
  'e2e-dialog-log-during-dialog.mjs',
  'e2e-dialog-touch.mjs',
  'e2e-hud-narrow.mjs',
  'e2e-minimap.mjs',
  'e2e-mobile-room.mjs',
  'e2e-modal-layout.mjs',
  'e2e-phone-simple.mjs',
  'e2e-prologue-onboarding.mjs',
  'e2e-story-hs-slice.mjs',
  'e2e-story.mjs',
  'e2e-story-usability.mjs',
];
const byPath = new Map([
  ['game/src/ui/dialog-log-panel.ts', dialogLog],
  ['game/src/ui/dialog-log.css', dialogLog],
  ['game/tests/dialog-log.test.ts', dialogLog],
  ...dialogLog.map(script => ['game/scripts/' + script, [script]]),
]);

// Match the existing Browser E2E workflow's script inventory.
export function discoverScripts(names) {
  return names.filter(name => name === smoke || /^e2e-.*\.mjs$/.test(name)).sort();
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

export function planSelection(changes, scripts) {
  const all = reason => ({ mode: 'full', reason, scripts: [...scripts] });
  if (changes === null) return all('No reliable PR diff');
  if (!changes.length) return all('Empty diff');
  const selected = new Set([smoke]);
  for (const { status, path } of changes) {
    if (status !== 'M') return all('A path was added, removed, renamed, or otherwise changed');
    const matching = byPath.get(path);
    if (!matching) return all('A changed path is outside the allowlist');
    for (const script of matching) selected.add(script);
  }
  const available = new Set(scripts);
  if ([...selected].some(script => !available.has(script))) {
    return all('A required candidate scenario is missing');
  }
  return { mode: 'targeted', reason: 'Only allowlisted paths changed', scripts: [...selected].sort() };
}

export function readPrChanges(base, head, cwd, git = execFileSync) {
  if (![base, head].every(sha => /^[a-f0-9]{40}$/.test(sha ?? ''))) return null;
  try {
    return parseChanges(git('git', [
      'diff', '--no-ext-diff', '--no-renames', '--name-status', '-z', base + '...' + head, '--',
    ], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }));
  } catch {
    return null;
  }
}

function main() {
  const { PR_BASE_SHA, PR_HEAD_SHA, GITHUB_STEP_SUMMARY } = process.env;
  const scripts = discoverScripts(readdirSync(scriptsDir));
  const changes = readPrChanges(PR_BASE_SHA, PR_HEAD_SHA, new URL('../../../', import.meta.url));
  const plan = planSelection(changes, scripts);
  const names = plan.mode === 'targeted' ? plan.scripts.map(name => '- `' + name + '`\n').join('') : '';
  const summary = [
    '## Browser E2E selection (shadow only)',
    '',
    '**This report does not skip or execute any tests.** The existing Browser E2E workflow is unchanged.',
    '',
    `Suggested: **${plan.scripts.length} / ${scripts.length} scripts** (${plan.mode}). ${plan.reason}.`,
    '',
    names,
  ].join('\n');
  console.log(summary);
  if (GITHUB_STEP_SUMMARY) appendFileSync(GITHUB_STEP_SUMMARY, summary + '\n');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
