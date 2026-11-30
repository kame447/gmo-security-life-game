import { describe, expect, it } from 'vitest';
import { APPEARANCE_OPTIONS, DEFAULT_APPEARANCE } from '../src/core/appearance';
import type { C2D } from '../src/render/draw';
import { bareLegs, drawPlayer, head, HEADS, lookPalette, palette, PLAYER_H, stageLook, YOUNG_LOOK, type StageLook } from '../src/render/player-sprite';
import { STORY_STAGES } from '../src/story/config';

const views = ['front', 'back', 'side'] as const;

/** Rows the sprite paints, read from a fake canvas. */
function paintedRows(look: StageLook, facing: 'down' | 'up' | 'right', frame: 0 | 1 | 2): number[] {
  const rows = new Set<number>();
  const c = { fillStyle: '', fillRect(_x: number, y: number) { rows.add(y); }, translate() {}, scale() {} };
  drawPlayer(c as unknown as C2D, DEFAULT_APPEARANCE, facing, frame, look);
  return [...rows].sort((a, b) => a - b);
}

describe('player look by life stage', () => {
  it('grows taller through high school, is grown up in long trousers from university, dresses plainly from work and is grey only in the last stage', () => {
    const looks = STORY_STAGES.map(stage => stageLook(stage.id));
    expect(STORY_STAGES.map(stage => stage.id)).toEqual(['junior-high', 'high-school', 'university', 'work', 'later']);
    expect(looks[0]).toBe(YOUNG_LOOK);
    expect(looks.map(look => look.tall)).toEqual([0, 1, 2, 2, 2]);
    expect(looks.map(look => look.longPants)).toEqual([false, false, true, true, true]);
    expect(looks.map(look => look.plain)).toEqual([false, false, false, true, true]);
    expect(looks.map(look => look.aged)).toEqual([false, false, false, false, true]);
    expect(looks[1].blush).toBeLessThan(looks[0].blush);
    expect(looks[2].blush).toBe(0);
    expect(stageLook(undefined)).toBe(YOUNG_LOOK);
    expect(stageLook('unknown')).toBe(YOUNG_LOOK);
  });

  it('wears shorts only before university, and overalls are always long', () => {
    expect(STORY_STAGES.map(stage => bareLegs(DEFAULT_APPEARANCE, stageLook(stage.id)))).toEqual([true, true, false, false, false]);
    for (const stage of STORY_STAGES) expect(bareLegs({ ...DEFAULT_APPEARANCE, outfit: 'overalls' }, stageLook(stage.id)), stage.id).toBe(false);
  });

  it('fills the taller canvas down to its bottom row, with the head and body where they were', () => {
    for (const stage of STORY_STAGES) {
      const look = stageLook(stage.id);
      for (const facing of ['down', 'up', 'right'] as const) for (const frame of [0, 1, 2] as const) {
        const rows = paintedRows(look, facing, frame);
        expect(rows[0], `${stage.id}/${facing}/${frame}`).toBe(0);
        expect(rows.at(-1), `${stage.id}/${facing}/${frame}`).toBe(PLAYER_H + look.tall - 1);
      }
    }
  });

  it('fades the blush, drops the backpack straps and print, and turns only the hair grey', () => {
    for (const { id } of APPEARANCE_OPTIONS.hairColor) {
      const young = palette({ ...DEFAULT_APPEARANCE, hairColor: id });
      expect(lookPalette(young, YOUNG_LOOK), id).toEqual(young);
      expect(lookPalette(young, stageLook('university')).b, id).toBe(young.s);
      const work = lookPalette(young, stageLook('work'));
      expect([work.g, work.G, work.y], id).toEqual([young.c, young.C, young.t]);
      const old = lookPalette(young, stageLook('later'));
      for (const token of Object.keys(young)) {
        if ('hHdbgGy'.includes(token)) expect(old[token], `${id}/${token}`).not.toBe(young[token]);
        else expect(old[token], `${id}/${token}`).toBe(young[token]);
      }
    }
  });

  it('adds wrinkles by shading skin dots on the face, the same for every hair style', () => {
    for (const view of views) for (const { id } of APPEARANCE_OPTIONS.hairStyle) {
      const young = HEADS[view][id], old = head(view, id, true);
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
});
