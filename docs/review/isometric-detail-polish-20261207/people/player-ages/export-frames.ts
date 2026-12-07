import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve, join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { humanPixels } from '../../../../../game/src/render/people/human';
import { playerProfile } from '../../../../../game/src/render/people/profiles';
import { DEFAULT_APPEARANCE } from '../../../../../game/src/core/appearance';
import { PERSON_ACTIONS, PERSON_FRAME_COUNTS } from '../../../../../game/src/render/people/types';

// Evidence exporter only. This calls the production pixel renderer, not an image generator.
const [mode, project, destination] = process.argv.slice(2);
if (!mode || !project || !destination) throw new Error('Usage: export-frames.mjs players|manifest.json PROJECT_ROOT PIXEL_OUTPUT');
const root = resolve(project), out = resolve(destination);
const humanSourceSha256 = createHash('sha256').update(readFileSync(join(root, 'game/src/render/people/human.ts'))).digest('hex');
const frozenSha = '325a3e485ee3807ad2db2264cb30f555405161e795c76fffb141c9350e463e9b';
if (humanSourceSha256 !== frozenSha) throw new Error('The renderer differs from frozen source 3732366; record a new review instead of replacing this evidence.');
const stages = [undefined, 'junior-high', 'high-school', 'high-school-casual', 'university', 'work', 'later-working', 'later'];
const inputManifest = mode === 'players' ? undefined : JSON.parse(readFileSync(resolve(mode), 'utf8'));
const profiles = mode === 'players'
  ? ['type-a', 'type-b'].flatMap((variant, v) => stages.map((stage, s) => ({
      index: v * stages.length + s,
      variant, stage: stage ?? 'prologue',
      profile: playerProfile({ ...DEFAULT_APPEARANCE, silhouette: variant, hairStyle: v ? 'bob' : 'short' }, stage),
      stages: [stage ?? 'prologue'], placements: [],
      duplicatePriorReview: stage === 'junior-high'
        ? { review: '../review.json', gait: `../0${v}-gait.png`, actions: `../0${v}-actions.png`, frames: 160 }
        : null,
    })))
  : inputManifest.profiles;
const headings = ['s', 'se', 'e', 'ne', 'n', 'nw', 'w', 'sw'] as const;
const poses = PERSON_ACTIONS.flatMap(action => Array.from({ length: PERSON_FRAME_COUNTS[action] }, (_, frame) => ({ action, frame })));
mkdirSync(out, { recursive: true });
for (const person of profiles) {
  const palette: string[] = [];
  const frames = poses.flatMap(pose => headings.map(heading => {
    const drawing = humanPixels(person.profile, { ...pose, heading });
    const pixels = drawing.pixels.filter(p => p.color.length === 7).map(p => {
      let color = palette.indexOf(p.color);
      if (color < 0) { color = palette.length; palette.push(p.color); }
      return [p.x, p.y, color];
    });
    return { ...pose, heading, pixels, anchors: drawing.anchors };
  }));
  writeFileSync(join(out, `profile-${String(person.index).padStart(3, '0')}.json.gz`),
    gzipSync(JSON.stringify({ ...person, frames, palette, poses, headings })));
}
writeFileSync(join(out, 'metadata.json'), JSON.stringify({
  sourceCommit: inputManifest?.sourceCommit ?? '3732366', humanSourceSha256, profiles: profiles.length,
  framesPerAppearance: poses.length * headings.length, totalFrames: profiles.length * poses.length * headings.length,
  scope: mode === 'players' ? 'player-ages' : 'all-placed-appearances', headings, poses,
}, null, 2) + '\n');
console.log(JSON.stringify({ profiles: profiles.length, frames: profiles.length * poses.length * headings.length }));
