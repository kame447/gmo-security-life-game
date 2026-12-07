import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { railViewports } from '../lib/rail-structure-viewports.mjs';

const scenarioPattern = /^e2e(?:-[^/]*)?\.mjs$/;
const defaultSeconds = 60;

// Rounded-up mean of timings.tsv from passing Actions runs 47872939406, 47876020048 and
// 47878070740 (e2e-full-life: 1500 covers max 1470 there and about 1600 s (26.6 min) in the run for PR #298).
// Editor scenarios are paused and keep their earlier weights.
const baselineSeconds = {
  "e2e-all-stores-commerce.mjs": 24,
  "e2e-ambient-life.mjs": 11,
  "e2e-bag-hotbar.mjs": 16,
  "e2e-bag-inventory.mjs": 14,
  "e2e-bicycle-reputation.mjs": 35,
  "e2e-bicycle-touch.mjs": 16,
  "e2e-bicycle.mjs": 6,
  "e2e-character-create.mjs": 5,
  "e2e-crossing-gates.mjs": 71,
  "e2e-cutscene-layout.mjs": 9,
  "e2e-dialog-log-during-dialog.mjs": 4,
  "e2e-dialog-touch.mjs": 19,
  "e2e-editor.mjs": 4,
  "e2e-family-father.mjs": 7,
  // Real-input title-to-ending acceptance, including walking and rail journeys.
  "e2e-full-life.mjs": 1500,
  "e2e-hud-narrow.mjs": 75,
  "e2e-inventory.mjs": 15,
  "e2e-isometric.mjs": 41,
  "e2e-jh-admissions.mjs": 190,
  "e2e-life-events.mjs": 30,
  "e2e-life-foundation.mjs": 11,
  "e2e-local-cloud-review.mjs": 5,
  "e2e-local-commerce.mjs": 10,
  "e2e-local-review-hub.mjs": 105,
  "e2e-local-world-story.mjs": 20,
  "e2e-map-editor.mjs": 7,
  "e2e-memolink.mjs": 25,
  "e2e-minimap.mjs": 10,
  "e2e-mobile-choice.mjs": 11,
  "e2e-mobile-room.mjs": 11,
  "e2e-modal-layout.mjs": 10,
  "e2e-named-friends.mjs": 5,
  "e2e-neighbor-town.mjs": 57,
  "e2e-office-tower.mjs": 325,
  "e2e-opening-entry.mjs": 4,
  "e2e-pedestrian-journeys.mjs": 3,
  "e2e-phone-account-auth.mjs": 18,
  "e2e-phone-chat.mjs": 18,
  "e2e-phone-contacts.mjs": 25,
  "e2e-phone-mail.mjs": 8,
  "e2e-phone-puzzle-permissions.mjs": 22,
  "e2e-phone-screen-pin.mjs": 9,
  "e2e-phone-simple.mjs": 13,
  "e2e-phone-social-apps.mjs": 36,
  "e2e-phone-software-update.mjs": 6,
  "e2e-phone-web.mjs": 9,
  "e2e-picdays-feed.mjs": 23,
  "e2e-prologue-onboarding.mjs": 25,
  "e2e-rail-structure.mjs#desktop": 163,
  "e2e-rail-structure.mjs#landscape": 100,
  "e2e-rail-structure.mjs#portrait": 100,
  "e2e-review-gesture.mjs": 3,
  "e2e-rich-life.mjs": 83,
  "e2e-school-bulletins.mjs": 35,
  "e2e-school-campus.mjs": 71,
  "e2e-school-procession.mjs": 58,
  "e2e-school-signs.mjs": 29,
  "e2e-shop.mjs": 24,
  "e2e-station-main-integration.mjs": 20,
  "e2e-station-staff-preview.mjs": 5,
  "e2e-store-contract.mjs": 17,
  "e2e-store-customers-review.mjs": 15,
  "e2e-store-interiors.mjs": 135,
  "e2e-storefront-review.mjs": 8,
  "e2e-story-guide-mode.mjs": 8,
  "e2e-story-hs-father.mjs": 4,
  "e2e-story-hs-slice.mjs": 19,
  "e2e-story-jh-park-project.mjs": 14,
  "e2e-story-result.mjs": 15,
  "e2e-story-univ-slice.mjs": 33,
  "e2e-story-usability.mjs": 63,
  "e2e-story-work-slice.mjs": 17,
  "e2e-story.mjs": 19,
  "e2e-touch-stick.mjs": 10,
  "e2e-town-train.mjs": 63,
  "e2e-train-travel.mjs": 180,
  "e2e-world-editor-entity-list.mjs": 32,
  "e2e-world-editor-npc-four-areas.mjs": 208,
  "e2e-world-editor-npc.mjs": 66,
  "e2e-world-editor-outdoor.mjs": 130,
  "e2e-world-editor-panel-input.mjs": 17,
  "e2e-world-editor.mjs": 176,
  "e2e.mjs": 95
};

const editorScenarioPattern = /^e2e-(?:world-editor|map-editor|editor)(?:-[^/]*)?\.mjs$/;

export function discoverScenarios(directory = fileURLToPath(new URL('../', import.meta.url)),
  { includeEditor = process.env.SLG_ENABLE_EDITOR_TESTS === '1' } = {}) {
  return readdirSync(directory).filter(name => scenarioPattern.test(name) &&
    (includeEditor || !editorScenarioPattern.test(name))).sort();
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
