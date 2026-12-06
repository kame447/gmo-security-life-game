import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { railViewports } from '../lib/rail-structure-viewports.mjs';

const scenarioPattern = /^e2e(?:-[^/]*)?\.mjs$/;
const defaultSeconds = 60;

// Rounded-up wall-clock seconds from successful Actions runs 47158193225 and 47143849133.
// Rail viewport estimates include a small allowance for separate browser launches.
const baselineSeconds = {
  "e2e-character-create.mjs": 6,
  "e2e-dialog-log-during-dialog.mjs": 4,
  "e2e-dialog-touch.mjs": 12,
  "e2e-jh-admissions.mjs": 34,
  "e2e-life-events.mjs": 5,
  "e2e-minimap.mjs": 10,
  "e2e-modal-layout.mjs": 4,
  "e2e-opening-entry.mjs": 5,
  "e2e-phone-chat.mjs": 17,
  "e2e-phone-mail.mjs": 7,
  "e2e-phone-simple.mjs": 13,
  "e2e-phone-web.mjs": 7,
  "e2e-shop.mjs": 24,
  "e2e-story-result.mjs": 15,
  "e2e-story-usability.mjs": 27,
  "e2e-story.mjs": 14,
  "e2e.mjs": 81
};

export function discoverScenarios(directory = fileURLToPath(new URL('../', import.meta.url))) {
  return readdirSync(directory).filter(name => scenarioPattern.test(name)).sort();
}

// Expand only explicitly supported sub-scenarios, using the same viewport inventory as the test.
export function expandScenarios(names) {
  return names.flatMap(name => name === 'e2e-rail-structure.mjs'
    ? railViewports.map(([viewport]) => name + '#' + viewport)
    : [name]);
}

// Longest-processing-time first. Unknown scenarios are included with a conservative weight.
// Sorting and tie-breaking are deterministic across independent runners.
export function planShards(names, count, weights = baselineSeconds) {
  if (!Number.isSafeInteger(count) || count < 1) {
    throw new Error('Invalid shard count: ' + count);
  }
  if (!names.includes('e2e.mjs') || new Set(names).size !== names.length ||
      names.some(name => !scenarioPattern.test(name))) {
    throw new Error('Missing smoke scenario or invalid/duplicate scenario names');
  }
  const tasks = expandScenarios(names);
  if (count > tasks.length) throw new Error('Invalid shard count: ' + count);
  const estimated = name => {
    const seconds = Object.hasOwn(weights, name) ? weights[name] : defaultSeconds;
    if (!Number.isFinite(seconds) || seconds <= 0) throw new Error('Invalid duration for ' + name);
    return seconds;
  };
  const ranked = tasks.sort((a, b) => estimated(b) - estimated(a) || (a < b ? -1 : a > b ? 1 : 0));
  const shards = Array.from({ length: count }, () => ({ seconds: 0, scripts: [] }));
  for (const name of ranked) {
    const shard = shards.reduce((best, candidate) => candidate.seconds < best.seconds ? candidate : best);
    shard.scripts.push(name);
    shard.seconds += estimated(name);
  }
  return shards;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [indexArg, countArg, ...extra] = process.argv.slice(2);
  if (!/^\d+$/.test(countArg ?? '') || extra.length) throw new Error('Usage: e2e-shards.mjs <index|--report> <count>');
  const shards = planShards(discoverScenarios(), Number(countArg));
  if (indexArg === '--report') {
    console.log(JSON.stringify(shards, null, 2));
  } else {
    const index = Number(indexArg);
    if (!/^\d+$/.test(indexArg ?? '') || !Number.isSafeInteger(index) || !shards[index]) {
      throw new Error('Invalid shard index: ' + indexArg);
    }
    for (const name of shards[index].scripts) console.log('scripts/' + name);
  }
}
