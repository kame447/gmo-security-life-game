import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { isDeepStrictEqual } from 'node:util';
import { characterProfile } from '../../../../../game/src/render/people/profiles';

const [rootArgument, outputArgument] = process.argv.slice(2);
if (!rootArgument || !outputArgument) throw new Error('Usage: audit-profiles.mjs PROJECT_ROOT OUTPUT_DIRECTORY');
const root = resolve(rootArgument), out = resolve(outputArgument);
const old = JSON.parse(readFileSync(join(root, 'docs/review/isometric-detail-polish-20261207/people/all-frames/manifest.json'), 'utf8'));
const sourceCommit = execFileSync('git', ['rev-parse', '--short=7', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
const hash = (value: string | Buffer) => createHash('sha256').update(value).digest('hex');
const humanSourceSha256 = hash(readFileSync(join(root, 'game/src/render/people/human.ts')));
if (humanSourceSha256 !== old.humanSourceSha256) throw new Error('Human renderer changed: unchanged profiles need a new frame review.');
const normalize = ({ label, ...design }) => JSON.parse(JSON.stringify(design));
const canonical = value => JSON.stringify(value, (_, v) => v && !Array.isArray(v) && typeof v === 'object'
  ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.localeCompare(b))) : v);
const checks = [], changed = [];
for (const prior of old.profiles) {
  const versions = prior.placements.flatMap(placement => prior.stages.map(stage => characterProfile(placement.sprite, {
    actorId: placement.actorId, areaId: placement.areaId, stage: stage === 'prologue' ? undefined : stage,
  })));
  const profile = versions[0];
  const unchanged = versions.every(version => isDeepStrictEqual(normalize(version), normalize(prior.profile)));
  const sameGroup = versions.every(version => isDeepStrictEqual(normalize(version), normalize(profile)));
  if (!sameGroup) throw new Error(`Old profile ${prior.index} now splits into several appearances; enumerate new groups before reviewing.`);
  checks.push({ priorIndex: prior.index, formerIdentity: prior.identity, currentIdentity: profile.identity,
    combinationsChecked: versions.length, unchanged, representativeFullProfileUnchanged: isDeepStrictEqual(JSON.parse(JSON.stringify(profile)), prior.profile),
    oldDesignSha256: hash(canonical(normalize(prior.profile))), currentDesignSha256: hash(canonical(normalize(profile))) });
  if (!unchanged) changed.push({ index: prior.index, priorIndex: prior.index, profile, stages: prior.stages, placements: prior.placements });
}
const expected = [272, 273, 274, 275, 278];
if (!isDeepStrictEqual(changed.map(profile => profile.index), expected)) throw new Error(`Unexpected affected appearances: ${changed.map(profile => profile.index)}`);
mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'compatibility.json'), JSON.stringify({
  oldSourceCommit: old.sourceCommit, sourceCommit, oldHumanSourceSha256: old.humanSourceSha256, humanSourceSha256,
  profilesSourceSha256: hash(readFileSync(join(root, 'game/src/render/people/profiles.ts'))),
  appearances: checks.length, unchangedAppearances: checks.filter(check => check.unchanged).length,
  changedAppearances: changed.length, changedPriorIndices: expected,
  method: 'Re-evaluated every old manifest appearance across all recorded placement and stage combinations. Compared every design field except placement label, then checked full representative profiles separately. The production human.ts SHA-256 is identical. Source profile JSON and identical renderer justify retaining prior frame review only for the 275 unchanged appearances.',
  checks,
}, null, 2) + '\n');
writeFileSync(join(out, 'profiles.json'), JSON.stringify({ sourceCommit, humanSourceSha256, profiles: changed }, null, 2) + '\n');
console.log(JSON.stringify({ sourceCommit, unchangedAppearances: checks.filter(check => check.unchanged).length, changedPriorIndices: expected }));
