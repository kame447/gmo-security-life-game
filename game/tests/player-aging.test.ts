import { describe, expect, it } from 'vitest';
import { APPEARANCE_OPTIONS, DEFAULT_APPEARANCE } from '../src/core/appearance';
import type { C2D } from '../src/render/draw';
import { bareLegs, bodyGrid, drawPlayer, head, HEADS, lookPalette, palette, PLAYER_H, PLAYER_W, slim, stageLook, withSkirt, YOUNG_LOOK, type StageLook } from '../src/render/player-sprite';
import { STAGE_OUTFIT_FRONT } from '../src/render/stage-outfits';
import { STORY_STAGES } from '../src/story/config';

const views = ['front', 'back', 'side'] as const;

/** Dots the sprite paints, read from a fake canvas. */
function paintedDots(look: StageLook, facing: 'down' | 'up' | 'right', frame: 0 | 1 | 2, silhouette = DEFAULT_APPEARANCE.silhouette): [number, number][] {
  const dots: [number, number][] = [];
  const c = { fillStyle: '', fillRect(x: number, y: number) { dots.push([x, y]); }, translate() {}, scale() {} };
  drawPlayer(c as unknown as C2D, { ...DEFAULT_APPEARANCE, silhouette }, facing, frame, look);
  return dots;
}

describe('player look by life stage', () => {
  it('wears the school uniform in junior high, grows taller through high school in a blazer, is grown up in casual clothes at university, wears a suit at work and a cardigan and grey hair in the last stage', () => {
    const looks = STORY_STAGES.map(stage => stageLook(stage.id));
    expect(STORY_STAGES.map(stage => stage.id)).toEqual(['junior-high', 'high-school', 'university', 'work', 'later']);
    expect(looks[0]).not.toBe(YOUNG_LOOK);
    expect(looks.map(look => look.tall)).toEqual([0, 1, 2, 2, 2]);
    expect(looks.map(look => look.face)).toEqual([0, 1, 2, 2, 2]);
    expect(looks.map(look => look.longPants)).toEqual([true, true, true, true, true]);
    expect(looks.map(look => look.outfit)).toEqual(['jh-uniform', 'blazer', 'casual', 'suit', 'cardigan']);
    expect(looks.map(look => look.aged)).toEqual([false, false, false, false, true]);
    expect(looks.map(look => look.blush)).toEqual([1, 0, 0, 0, 0.5]);
    expect(stageLook(undefined)).toBe(YOUNG_LOOK);
    expect(stageLook('unknown')).toBe(YOUNG_LOOK);
  });

  it('wears long uniform trousers from junior high on, and overalls are always long', () => {
    expect(STORY_STAGES.map(stage => bareLegs(DEFAULT_APPEARANCE, stageLook(stage.id)))).toEqual([false, false, false, false, false]);
    expect(bareLegs(DEFAULT_APPEARANCE, YOUNG_LOOK)).toBe(true);
    for (const stage of STORY_STAGES) expect(bareLegs({ ...DEFAULT_APPEARANCE, outfit: 'overalls' }, stageLook(stage.id)), stage.id).toBe(false);
  });

  it('fills the taller canvas down to its bottom row and keeps the bags and cane inside it', () => {
    for (const stage of STORY_STAGES) {
      const look = stageLook(stage.id);
      for (const silhouette of ['type-a', 'type-b'] as const) for (const facing of ['down', 'up', 'right'] as const) for (const frame of [0, 1, 2] as const) {
        const dots = paintedDots(look, facing, frame, silhouette), label = `${stage.id}/${silhouette}/${facing}/${frame}`;
        const ys = dots.map(([, y]) => y), xs = dots.map(([x]) => x);
        expect(Math.min(...ys), label).toBe(0);
        expect(Math.max(...ys), label).toBe(PLAYER_H + look.tall - 1);
        expect(Math.min(...xs) >= 0 && Math.max(...xs) < PLAYER_W, label).toBe(true);
      }
    }
  });

  it('dresses in the stage outfit from the front, and in a plain shirt of the same colours from the back and side', () => {
    for (const outfit of ['jh-uniform', 'blazer', 'casual', 'suit', 'cardigan'] as const) {
      const look = { ...stageLook('work'), outfit };
      expect(bodyGrid('front', DEFAULT_APPEARANCE, look)).toBe(STAGE_OUTFIT_FRONT[outfit]);
      expect(STAGE_OUTFIT_FRONT[outfit]).toHaveLength(9);
      for (const row of STAGE_OUTFIT_FRONT[outfit]) expect(row, outfit).toHaveLength(18);
      const colors = lookPalette(palette(DEFAULT_APPEARANCE), look);
      for (const view of ['front', 'back', 'side'] as const) {
        const grid = bodyGrid(view, DEFAULT_APPEARANCE, look);
        for (const token of new Set([...grid.join(''), ...slim(grid).join('')])) if (token !== '.') expect(colors[token], `${outfit}/${view}/${token}`).toBeDefined();
      }
    }
    // The slim silhouette closes the middle two columns, so the tie gives way to a white blouse collar.
    for (const outfit of ['jh-uniform', 'blazer', 'suit'] as const) expect(slim(STAGE_OUTFIT_FRONT[outfit]).join(''), outfit).not.toMatch(/[nN]/);
  });

  it('dresses type B in a pleated uniform skirt with bare legs in junior high only', () => {
    const girl = { ...DEFAULT_APPEARANCE, silhouette: 'type-b' as const };
    expect(bareLegs(girl, stageLook('junior-high'))).toBe(true);
    expect(bareLegs(DEFAULT_APPEARANCE, stageLook('junior-high'))).toBe(false);
    expect(bareLegs(girl, stageLook('high-school'))).toBe(false);
    for (const view of ['front', 'back', 'side'] as const) {
      const skirt = withSkirt(bodyGrid(view, girl, stageLook('junior-high')));
      expect(skirt.slice(-2).join(''), view).not.toMatch(/[pP]/);
      expect(skirt.slice(-2).join(''), view).toMatch(/z/);
      for (const row of skirt) expect(row, view).toHaveLength(18);
      const colors = lookPalette(palette(girl), stageLook('junior-high'));
      for (const token of new Set(skirt.join(''))) if (token !== '.') expect(colors[token], `${view}/${token}`).toBeDefined();
    }
  });

  it('fades the blush, keeps the chosen jacket colour at university, and turns the hair grey only in the last stage', () => {
    for (const { id } of APPEARANCE_OPTIONS.hairColor) {
      const young = palette({ ...DEFAULT_APPEARANCE, hairColor: id });
      expect(lookPalette(young, YOUNG_LOOK), id).toEqual(young);
      const university = lookPalette(young, stageLook('university'));
      expect([university.c, university.C, university.L, university.b], id).toEqual([young.c, young.C, young.L, young.s]);
      expect([university.h, university.H, university.d], id).toEqual([young.h, young.H, young.d]);
      expect(lookPalette(young, stageLook('high-school')).c, id).not.toBe(young.c);
      const work = lookPalette(young, stageLook('work'));
      expect([work.h, work.H, work.d], id).toEqual([young.h, young.H, young.d]);
      expect(work.c, id).not.toBe(young.c);
      const old = lookPalette(young, stageLook('later'));
      for (const token of ['h', 'H', 'd']) expect(old[token], `${id}/${token}`).not.toBe(young[token]);
      for (const token of ['s', 'S', 'e', 'o']) expect(old[token], `${id}/${token}`).toBe(young[token]);
    }
  });

  it('adds wrinkles by shading skin dots on the face, the same for every hair style', () => {
    for (const view of views) for (const { id } of APPEARANCE_OPTIONS.hairStyle) {
      const young = HEADS[view][id], old = head(view, id, { face: 0, aged: true });
      expect(head(view, id), `${view}/${id}`).toBe(young);
      const changed: [number, number][] = [];
      old.forEach((row, y) => [...row].forEach((ch, x) => { if (ch !== young[y][x]) changed.push([x, y]); }));
      for (const [x, y] of changed) {
        expect(young[y][x], `${view}/${id} (${x},${y})`).toBe('s');
        expect(old[y][x], `${view}/${id} (${x},${y})`).toBe('S');
      }
      expect(changed.length, `${view}/${id}`).toBe(view === 'back' ? 0 : 2);
    }
  });

  it('keeps the round eyes in high school, makes them narrow without the shine as a grown-up, and closes the mouth', () => {
    const count = (grid: readonly string[], token: string) => grid.join('').split(token).length - 1;
    for (const view of ['front', 'side'] as const) for (const { id } of APPEARANCE_OPTIONS.hairStyle) {
      const label = `${view}/${id}`, young = HEADS[view][id];
      const teen = head(view, id, { face: 1, aged: false }), adult = head(view, id, { face: 2, aged: false });
      const eyes = view === 'front' ? 8 : 4;
      expect(count(young, 'w'), label).toBeGreaterThan(0);
      expect([count(teen, 'w'), count(adult, 'w')], label).toEqual([count(young, 'w'), 0]);
      expect(count(young, 'e') + count(young, 'w'), label).toBe(eyes);
      expect(teen, label).toEqual([...young]);
      expect(count(adult, 'e'), label).toBe(view === 'front' ? 4 : 2);
      // Only the eyes change; hair, outline and the rest of the face stay.
      adult.forEach((row, y) => [...row].forEach((ch, x) => {
        if (ch !== young[y][x]) expect(`${young[y][x]}>${ch}`, `${label} (${x},${y})`).toMatch(/^[ew]>[se]$/);
      }));
    }
    const colors = palette(DEFAULT_APPEARANCE);
    expect(lookPalette(colors, stageLook('work')).m).not.toBe(colors.m);
  });
});
