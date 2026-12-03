import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const scenarioPattern = /^e2e(?:-[^/]*)?\.mjs$/;
const defaultSeconds = 60;

// Rounded-up wall-clock seconds from successful Actions run 47143849133.
const baselineSeconds = {
  "e2e-all-stores-commerce.mjs": 22,
  "e2e-bag-hotbar.mjs": 15,
  "e2e-bag-inventory.mjs": 15,
  "e2e-bicycle-reputation.mjs": 28,
  "e2e-bicycle-touch.mjs": 19,
  "e2e-bicycle.mjs": 6,
  "e2e-character-create.mjs": 6,
  "e2e-crossing-gates.mjs": 75,
  "e2e-dialog-log-during-dialog.mjs": 4,
  "e2e-dialog-touch.mjs": 16,
  "e2e-editor.mjs": 5,
  "e2e-family-father.mjs": 6,
  "e2e-hud-narrow.mjs": 82,
  "e2e-inventory.mjs": 15,
  "e2e-jh-admissions.mjs": 34,
  "e2e-life-events.mjs": 5,
  "e2e-life-foundation.mjs": 14,
  "e2e-local-cloud-review.mjs": 6,
  "e2e-local-commerce.mjs": 11,
  "e2e-local-review-hub.mjs": 105,
  "e2e-local-world-story.mjs": 18,
  "e2e-map-editor.mjs": 7,
  "e2e-minimap.mjs": 11,
  "e2e-modal-layout.mjs": 5,
  "e2e-opening-entry.mjs": 3,
  "e2e-phone-chat.mjs": 18,
  "e2e-phone-mail.mjs": 8,
  "e2e-phone-simple.mjs": 13,
  "e2e-phone-web.mjs": 8,
  "e2e-rail-structure.mjs": 393,
  "e2e-review-gesture.mjs": 3,
  "e2e-rich-life.mjs": 74,
  "e2e-shop.mjs": 26,
  "e2e-station-main-integration.mjs": 14,
  "e2e-store-contract.mjs": 17,
  "e2e-store-customers-review.mjs": 16,
  "e2e-store-interiors.mjs": 129,
  "e2e-storefront-review.mjs": 9,
  "e2e-story-hs-father.mjs": 5,
  "e2e-story-hs-slice.mjs": 7,
  "e2e-story-jh-park-project.mjs": 12,
  "e2e-story-result.mjs": 15,
  "e2e-story-univ-slice.mjs": 26,
  "e2e-story-usability.mjs": 28,
  "e2e-story-work-slice.mjs": 18,
  "e2e-story.mjs": 16,
  "e2e-town-train.mjs": 40,
  "e2e-train-travel.mjs": 115,
  "e2e-world-editor-entity-list.mjs": 38,
  "e2e-world-editor-npc-four-areas.mjs": 138,
  "e2e-world-editor-npc.mjs": 59,
  "e2e-world-editor-outdoor.mjs": 120,
  "e2e-world-editor-panel-input.mjs": 15,
  "e2e-world-editor.mjs": 125,
  "e2e.mjs": 84
};

export function discoverScenarios(directory = fileURLToPath(new URL('../', import.meta.url))) {
  return readdirSync(directory).filter(name => scenarioPattern.test(name)).sort();
}

// Longest-processing-time first. Unknown scenarios are included with a conservative weight.
// Sorting and tie-breaking are deterministic across independent runners.
export function planShards(names, count, weights = baselineSeconds) {
  if (!Number.isSafeInteger(count) || count < 1 || count > names.length) {
    throw new Error('Invalid shard count: ' + count);
  }
  if (!names.includes('e2e.mjs') || new Set(names).size !== names.length ||
      names.some(name => !scenarioPattern.test(name))) {
    throw new Error('Missing smoke scenario or invalid/duplicate scenario names');
  }
  const estimated = name => {
    const seconds = Object.hasOwn(weights, name) ? weights[name] : defaultSeconds;
    if (!Number.isFinite(seconds) || seconds <= 0) throw new Error('Invalid duration for ' + name);
    return seconds;
  };
  const ranked = [...names].sort((a, b) => estimated(b) - estimated(a) || (a < b ? -1 : a > b ? 1 : 0));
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
