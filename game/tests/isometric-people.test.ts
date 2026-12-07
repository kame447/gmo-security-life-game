import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_APPEARANCE, APPEARANCE_OPTIONS } from '../src/core/appearance';
import { projectWorld } from '../src/core/projection';
import { buildWorld } from '../src/world';
import { STORY_EXPERIENCES } from '../src/story/experience/integration';
import { activeExperiencePlacements } from '../src/story/experience/registry';
import { LifeState } from '../src/events/life-state';
import { NPC_IDS } from '../src/render/npc-sprite';
import { avatarHeadGrid } from '../src/render/people/player-identity';
import { head, stageLook } from '../src/render/player-sprite';
import { humanPixels } from '../src/render/people/human';
import { projectedPlayerSprite } from '../src/render/people/isometric';
import { animalPixels } from '../src/render/people/animals';
import { characterProfile, hasAuthoredCharacter, playerProfile } from '../src/render/people/profiles';
import { PERSON_ACTIONS, PERSON_FRAME_COUNTS, PERSON_HEADINGS, type PersonPose } from '../src/render/people/types';

const image = (pixels: ReturnType<typeof humanPixels>) => JSON.stringify(pixels.pixels);

describe('isometric character artwork', () => {
  it('authors every real NPC placement and keeps recurring people recognizable across rooms', () => {
    const world = buildWorld();
    for (const area of world.areas.values()) for (const npc of area.interactions) {
      if (npc.kind !== 'npc') continue;
      expect(hasAuthoredCharacter(npc.sprite ?? 'friend', npc.id), `${area.def.id}/${npc.id}`).toBe(true);
    }
    expect(characterProfile('shopkeeper', { actorId: 'candy-shopkeeper' }).identity)
      .toBe(characterProfile('shopkeeper', { actorId: 'candy-indoor-clerk' }).identity);
    expect(characterProfile('office-senior', { actorId: 'office-mentor' }).identity)
      .toBe(characterProfile('office-senior', { actorId: 'work-welcome-mentor' }).identity);
    const visible = characterProfile('hs-student-girl-seated', { actorId: 'high-school-classroom-2-2-pupil-0' });
    const preview = characterProfile('hs-student-girl-seated', { actorId: 'school-preview-high-school-classroom-2-2-pupil-0' });
    expect(visible).toMatchObject({ identity: preview.identity, hair: preview.hair, face: preview.face, build: preview.build });
  });

  it('draws every catalog human and action with finite integer pixels and a real foot origin', () => {
    for (const id of NPC_IDS.filter(id => id !== 'cat')) {
      const profile = characterProfile(id);
      for (const heading of PERSON_HEADINGS) for (const action of PERSON_ACTIONS) {
        for (let frame = 0; frame < PERSON_FRAME_COUNTS[action]; frame++) {
          const drawing = humanPixels(profile, { heading, action, frame });
          expect(drawing.pixels.length, `${id}/${heading}/${action}/${frame}`).toBeGreaterThan(110);
          expect(drawing.anchors.feet).toEqual({ x: 0, y: 0 });
          expect(drawing.pixels.every(pixel => Number.isInteger(pixel.x) && Number.isInteger(pixel.y) &&
            /^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(pixel.color) && Math.abs(pixel.x) <= 24 && pixel.y >= -43 && pixel.y <= 11),
          `${id}/${heading}/${action}/${frame} bounds and palette`).toBe(true);
        }
      }
    }
  }, 30_000);

  it('makes all eight headings and four gait phases visibly distinct', () => {
    for (const id of ['mother', 'clerk', 'friend', 'office-senior']) {
      const profile = characterProfile(id);
      const directions = PERSON_HEADINGS.map(heading => image(humanPixels(profile, { heading, action: 'idle', frame: 0 })));
      expect(new Set(directions).size, id).toBe(8);
      for (const heading of PERSON_HEADINGS) for (const action of ['walk', 'run', 'ride', 'dog-walk'] as const) {
        const frames = Array.from({ length: 4 }, (_, frame) => image(humanPixels(profile, { heading, action, frame })));
        expect(new Set(frames).size, `${id}/${heading}/${action}`).toBe(4);
      }
    }
  });

  it('keeps sitting hips on the actual seat, and hands and feet on bicycle hardware in every heading', () => {
    const profile = playerProfile(DEFAULT_APPEARANCE, 'university');
    const seat = { offsetX: 0, offsetY: -6, height: 8 };
    for (const heading of PERSON_HEADINGS) {
      for (const action of ['seated', 'reading'] as const) {
        for (const person of [profile, characterProfile('grandma'), characterProfile('aoi-senior')]) {
          const drawing = humanPixels(person, { heading, action, frame: 0, seat });
          expect(drawing.anchors.hip).toEqual(projectWorld(seat.offsetX, seat.offsetY, seat.height));
        }
      }
      for (let frame = 0; frame < 4; frame++) {
        const drawing = humanPixels(profile, { heading, action: 'ride', frame });
        expect(drawing.anchors.leftHand).toEqual(drawing.anchors.handlebar?.left);
        expect(drawing.anchors.rightHand).toEqual(drawing.anchors.handlebar?.right);
        expect(drawing.anchors.leftFoot).toEqual(drawing.anchors.pedals?.left);
        expect(drawing.anchors.rightFoot).toEqual(drawing.anchors.pedals?.right);
      }
    }
  });

  it('preserves saved player hair / clothes and lifelong friends through their ages, including seated elders', () => {
    for (const hair of APPEARANCE_OPTIONS.hairStyle) for (const outfit of APPEARANCE_OPTIONS.outfit) {
      const profile = playerProfile({ ...DEFAULT_APPEARANCE, hairStyle: hair.id, outfit: outfit.id });
      expect(profile.hair).toBe(hair.id === 'short' ? 'part' : hair.id);
      expect(profile.garment).toBe(outfit.id);
    }
    const young = characterProfile('aoi', { actorId: 'school-classmate', stage: 'junior-high' });
    const old = characterProfile('aoi-seated', { actorId: 'later-partner', stage: 'later' });
    expect(young.identity).toBe('aoi'); expect(old.identity).toBe('aoi');
    expect(old.age).toBe('senior'); expect(old.hair).toBe('bun');
    expect(old.colors.h).not.toBe(young.colors.h);
    expect(characterProfile('aoi-adult').age).toBe('adult');
    expect(characterProfile('aoi-senior-seated@gray3').age).toBe('senior');
    expect(playerProfile({ ...DEFAULT_APPEARANCE, silhouette: 'type-b' }, 'junior-high').bottom).toBe('skirt');
  });

  it('uses the original authored head pixels instead of generic head geometry at every age and hairstyle', () => {
    for (const hairStyle of ['short', 'bob', 'tied'] as const) for (const stage of [undefined, 'junior-high', 'high-school', 'university', 'work', 'later']) {
      const appearance = { ...DEFAULT_APPEARANCE, hairStyle }, profile = playerProfile(appearance, stage);
      const avatar = profile.legacyAvatar!;
      expect(avatarHeadGrid(avatar, 's')).toEqual(head('front', hairStyle, stageLook(stage)));
      expect(avatarHeadGrid(avatar, 'n')).toEqual(head('back', hairStyle, stageLook(stage)));
      expect(avatarHeadGrid(avatar, 'e')).toEqual(head('side', hairStyle, stageLook(stage)));
      for (const heading of PERSON_HEADINGS) {
        const grid = avatarHeadGrid(avatar, heading);
        expect(grid.length).toBe(13);
        expect(grid.every(row => row.length === 16)).toBe(true);
        const drawing = humanPixels(profile, { heading, action: 'idle', frame: 0 });
        const pixels = new Map(drawing.pixels.map(p => [`${p.x},${p.y}`, p.color]));
        const neck = { x: drawing.anchors.head.x, y: drawing.anchors.head.y + 7 };
        for (let y = 0; y < grid.length; y++) for (let x = 0; x < grid[y].length; x++) {
          const token = grid[y][x];
          if (token !== '.') expect(pixels.get(`${neck.x - 8 + x},${neck.y - 12 + y}`)).toBe(profile.colors[token]);
        }
      }
    }
  });

  it('gives each shop role and class pupil authored shape features rather than palette-only copies', () => {
    const clerks = ['konbini-clerk', 'bookstore-indoor-clerk', 'bakery-indoor-clerk', 'cafe-indoor-clerk', 'pharmacy-indoor-clerk', 'neighbor-cafe-indoor-clerk'];
    const profiles = clerks.map(actorId => characterProfile('clerk', { actorId }));
    expect(new Set(profiles.map(({ hair, face, build, garment, accessories }) => JSON.stringify([hair, face, build, garment, accessories]))).size).toBe(clerks.length);
    const pupils = [0, 1, 2, 4, 5, 8, 9, 10].map(n => characterProfile('school-student-short-seated', { actorId: `school-classroom-interior-pupil-${n}` }));
    expect(new Set(pupils.map(({ hair, face, build, eyes, accessories }) => JSON.stringify([hair, face, build, eyes, accessories]))).size).toBe(pupils.length);
  });

  it('renders the registered post-transfer colleague as a distinct adult without changing the original colleague', () => {
    const original = buildWorld().areas.get('office-interior')!.interactions.find(npc => npc.id === 'office-colleague')!;
    const before = characterProfile(original.sprite!, { actorId: original.id, areaId: 'office-interior', stage: 'work' });
    expect(before).toMatchObject({ identity: 'office-colleague', age: 'adult', hair: 'part', face: 'square',
      eyes: 'calm', build: 'regular', garment: 'suit', bottom: 'pants', accessories: ['lanyard'] });
    const replacements = STORY_EXPERIENCES.placements.filter(placement =>
      placement.areaId === 'office-floor-3' && placement.interaction?.id === 'office-transfer-colleague');
    expect(replacements.map(placement => placement.at.stageId)).toEqual(['work', 'later']);
    for (const placement of replacements) {
      const npc = placement.interaction!;
      const after = characterProfile(npc.sprite!, { actorId: npc.id, areaId: placement.areaId, stage: placement.at.stageId });
      expect(npc.eventKey).toBe(original.eventKey);
      expect(after).toMatchObject({ age: 'adult', garment: 'cardigan', bottom: 'pants' });
      expect(after.identity).not.toBe(before.identity);
      expect([after.hair, after.face, after.build]).not.toEqual([before.hair, before.face, before.build]);
      expect(after.colors.c).not.toBe(before.colors.c);
      expect(after.colors.c).not.toBe(characterProfile('friend').colors.c);
    }
  });

  it('distinguishes the sister and child in the registered later-life game events', () => {
    const placements = STORY_EXPERIENCES.placements.filter(placement => placement.interaction?.id === 'later-game-family');
    const children = placements.filter(placement => placement.interaction!.name === '子ども');
    const sisters = placements.filter(placement => placement.interaction!.name === '姉');
    expect([...new Set(children.map(placement => placement.areaId))].sort()).toEqual(['home-family-interior', 'neighbor-home-interior']);
    expect([...new Set(sisters.map(placement => placement.areaId))].sort()).toEqual(['home-family-interior', 'neighbor-home-interior']);
    for (const living of [undefined, 'home', 'alone', 'move-for-school', 'move-for-work']) {
      const life = new LifeState();
      if (living) life.record('story.univ.living', living);
      const home = !living || living === 'home' ? 'home-family-interior' : 'neighbor-home-interior';
      for (const stepId of ['story.later.child-game', 'story.later.nephew-game']) {
        const active = activeExperiencePlacements(placements, { stageId: 'later', stepId }, life);
        expect(active.map(placement => placement.areaId)).toEqual([home]);
      }
    }
    for (const placement of children) {
      const npc = placement.interaction!;
      expect(characterProfile(npc.sprite!, { actorId: npc.id, areaId: placement.areaId, stage: placement.at.stageId }))
        .toMatchObject({ identity: 'later-game-family', age: 'child', hair: 'bob', face: 'round', eyes: 'wide',
          build: 'petite', garment: 'shirt', bottom: 'shorts', accessories: ['hairpin'], detail: 2 });
    }
    for (const placement of sisters) {
      const npc = placement.interaction!;
      const sister = characterProfile(npc.sprite!, { actorId: npc.id, areaId: placement.areaId, stage: placement.at.stageId });
      expect(npc.eventKey).toBe(children[0].interaction!.eventKey);
      expect(sister).toMatchObject({ identity: 'later-game-sister', age: 'adult', build: 'regular', garment: 'cardigan', bottom: 'long-skirt' });
      expect(sister.hair).not.toBe('bob');
      expect(sister.colors.c).not.toBe(characterProfile(npc.sprite!, { stage: placement.at.stageId }).colors.c);
    }
  });

  it('connects scene instruments, the paintbrush and the basketball to visibly raised hands', () => {
    const profile = playerProfile(DEFAULT_APPEARANCE, 'junior-high');
    for (const heading of PERSON_HEADINGS) for (const gesture of ['trumpet', 'clarinet', 'paint', 'shoot'] as const) {
      const drawing = humanPixels(profile, { heading, action: 'idle', frame: 0, gesture });
      const a = drawing.anchors;
      expect(a.prop).toBeDefined();
      for (const hand of [a.leftHand, a.rightHand]) {
        const pixel = drawing.pixels.find(pixel => pixel.x === hand.x && pixel.y === hand.y);
        expect([profile.colors.s, profile.colors.S], `${heading}/${gesture} visible wrist`).toContain(pixel?.color);
      }
      if (gesture === 'trumpet' || gesture === 'clarinet') expect(a.prop).toEqual(a.mouth);
      if (gesture === 'paint') expect(a.prop).toEqual(a.rightHand);
      if (gesture === 'shoot') expect(a.prop!.y).toBe(Math.round((a.leftHand.y + a.rightHand.y) / 2) - 3);
      expect(image(drawing)).not.toBe(image(humanPixels(profile, { heading, action: 'idle', frame: 0 })));
    }
  });

  it('moves the writing wrist over the desk while keeping the seated hips and supporting hand still', () => {
    const profile = playerProfile(DEFAULT_APPEARANCE, 'junior-high');
    const seat = { offsetX: 0, offsetY: -6, height: 8 };
    for (const heading of PERSON_HEADINGS) {
      const poses = [0, 1].map(frame => humanPixels(profile, { heading, action: 'seated', frame, gesture: 'write', seat }));
      expect(poses[0].anchors.hip).toEqual(projectWorld(seat.offsetX, seat.offsetY, seat.height));
      expect(poses[0].anchors.hip).toEqual(poses[1].anchors.hip);
      expect(poses[0].anchors.leftHand).toEqual(poses[1].anchors.leftHand);
      expect(poses[0].anchors.rightHand, `${heading} writing stroke`).not.toEqual(poses[1].anchors.rightHand);
      expect(image(poses[0]), `${heading} visible stroke`).not.toBe(image(poses[1]));
      for (const drawing of poses) {
        expect(drawing.anchors.prop).toEqual(drawing.anchors.rightHand);
        for (const hand of [drawing.anchors.leftHand, drawing.anchors.rightHand]) {
          const pixel = drawing.pixels.find(pixel => pixel.x === hand.x && pixel.y === hand.y);
          expect([profile.colors.s, profile.colors.S]).toContain(pixel?.color);
        }
      }
    }
    const context = { imageSmoothingEnabled: false, fillStyle: '', fillRect() {} };
    vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => context }) });
    try {
      const pose = { heading: 'ne', action: 'seated', frame: 0, gesture: 'write', seat } as const;
      const first = projectedPlayerSprite(DEFAULT_APPEARANCE, pose);
      const second = projectedPlayerSprite(DEFAULT_APPEARANCE, { ...pose, frame: 1 });
      expect(first).not.toBe(second);
      expect(first.frame).toBe(0); expect(second.frame).toBe(1);
      expect(second.anchors.prop).not.toEqual(first.anchors.prop);
      expect(projectedPlayerSprite(DEFAULT_APPEARANCE, { ...pose, frame: 3 })).toBe(second);
    } finally { vi.unstubAllGlobals(); }
  });

  it('draws the cat and dog at animal scale with eight headings, four strides, and a fixed collar attachment', () => {
    for (const kind of ['cat', 'dog'] as const) {
      const headings = PERSON_HEADINGS.map(heading => animalPixels(kind, { heading, action: 'idle', frame: 0 }));
      expect(new Set(headings.map(image)).size).toBe(8);
      for (const heading of PERSON_HEADINGS) {
        const poses = Array.from({ length: 4 }, (_, frame) => animalPixels(kind, { heading, action: 'dog-walk', frame }));
        expect(new Set(poses.map(image)).size, `${kind}/${heading}`).toBe(4);
        for (const pose of poses) {
          expect(pose.pixels.every(pixel => pixel.y >= -18 && pixel.y <= 7)).toBe(true);
          expect(pose.anchors.collar).toEqual(poses[0].anchors.collar);
        }
      }
    }
  });
});

// Compile-time integration contract: no changes to saved world Facing or appearance fields.
const poseContract: PersonPose = { heading: 'sw', action: 'ride', frame: 3, actorId: 'player', areaId: 'town-main' };
void poseContract;
