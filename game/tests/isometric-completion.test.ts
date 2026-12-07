import { describe, expect, it } from 'vitest';
import { buildWorld } from '../src/world';
import { AmbientLife } from '../src/world/ambient-life';
import { STORY_EXPERIENCES } from '../src/story/experience/integration';
import { characterProfile, hasAuthoredCharacter } from '../src/render/people/profiles';
import { humanPixels } from '../src/render/people/human';
import { PERSON_ACTIONS, PERSON_FRAME_COUNTS, PERSON_HEADINGS, type PersonProfile } from '../src/render/people/types';

interface Placement { source: string; actorId: string; areaId: string; sprite: string }
const stages = [undefined, 'junior-high', 'high-school', 'high-school-casual', 'university', 'work', 'later-working', 'later'];

function placements(): Placement[] {
  const rows: Placement[] = [];
  const world = buildWorld(undefined, { includeHighSchoolPreview: true });
  for (const area of world.areas.values()) {
    for (const actor of area.interactions) if (actor.kind === 'npc') {
      rows.push({ source: 'fixed', actorId: actor.id, areaId: area.def.id, sprite: actor.sprite ?? 'friend' });
    }
    if (area.def.kind !== 'outdoor') continue;
    const life = new AmbientLife(area, 123);
    for (const actor of life.journeys.walkers) rows.push({ source: 'journey', actorId: actor.id, areaId: area.def.id, sprite: actor.sprite });
    for (const [index, actor] of life.walkers.entries()) rows.push({ source: 'ambient',
      actorId: `ambient-${area.def.id}-${index}`, areaId: area.def.id, sprite: actor.route.sprite });
  }
  for (const placement of STORY_EXPERIENCES.placements) if (placement.interaction?.kind === 'npc') {
    rows.push({ source: 'experience', actorId: placement.interaction.id,
      areaId: placement.areaId, sprite: placement.interaction.sprite ?? 'friend' });
  }
  return rows;
}

function uniqueProfiles(rows: readonly Placement[]): PersonProfile[] {
  const profiles = new Map<string, PersonProfile>();
  for (const actor of rows) {
    if (actor.sprite === 'cat') continue;
    for (const stage of stages) {
      const profile = characterProfile(actor.sprite, { ...actor, stage });
      const { label: _label, ...design } = profile;
      profiles.set(JSON.stringify(design), profile);
    }
  }
  return [...profiles.values()];
}

describe('complete placed-character acceptance', () => {
  const rows = placements();
  const profiles = uniqueProfiles(rows);

  it('covers fixed, preview, journey, ambient and conditional story actors without fallback people', () => {
    expect(new Set(rows.map(row => row.source))).toEqual(new Set(['fixed', 'journey', 'ambient', 'experience']));
    expect(rows.some(row => row.areaId.startsWith('school-preview-'))).toBe(true);
    expect(rows.filter(row => !hasAuthoredCharacter(row.sprite, row.actorId))).toEqual([]);
  });

  it('gives different identities different complete eight-direction idle artwork, including all life stages', () => {
    const grouped = new Map<string, Set<string>>();
    for (const profile of profiles) {
      const pixels = PERSON_HEADINGS.map(heading => humanPixels(profile, { heading, action: 'idle', frame: 0 }).pixels);
      const signature = JSON.stringify(pixels);
      const identities = grouped.get(signature) ?? new Set<string>();
      identities.add(profile.identity); grouped.set(signature, identities);
    }
    expect([...grouped.values()].filter(identities => identities.size > 1).map(identities => [...identities])).toEqual([]);
  });

  it.each(profiles.map((profile, index) => ({ profile, caseName: `${index + 1}: ${profile.identity}` })))
  ('keeps $caseName grounded with visible integer pixels in every authored animation frame', ({ profile }) => {
    const failures: { person: string; heading: string; action: string; frame: number; reason: string }[] = [];
    for (const heading of PERSON_HEADINGS) for (const action of PERSON_ACTIONS) {
      for (let frame = 0; frame < PERSON_FRAME_COUNTS[action]; frame++) {
        const drawing = humanPixels(profile, { heading, action, frame });
        let reason = '';
        if (drawing.anchors.feet.x !== 0 || drawing.anchors.feet.y !== 0) reason = 'foot origin moved';
        else if (drawing.pixels.length < 110) reason = 'missing body pixels';
        else if (drawing.pixels.some(pixel => !Number.isInteger(pixel.x) || !Number.isInteger(pixel.y) ||
          Math.abs(pixel.x) > 24 || pixel.y < -43 || pixel.y > 11)) reason = 'native pixel bounds';
        if (reason) failures.push({ person: profile.identity, heading, action, frame, reason });
      }
    }
    expect(failures).toEqual([]);
  });
});
