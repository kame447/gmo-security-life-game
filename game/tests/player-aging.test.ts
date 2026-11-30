import { describe, expect, it } from 'vitest';
import { APPEARANCE_OPTIONS, DEFAULT_APPEARANCE } from '../src/core/appearance';
import { agedPalette, head, HEADS, isAgedStage, palette } from '../src/render/player-sprite';
import { STORY_STAGES } from '../src/story/config';

const views = ['front', 'back', 'side'] as const;

describe('player aging', () => {
  it('ages only in the last stage, and only for a known stage id', () => {
    expect(STORY_STAGES.filter(stage => isAgedStage(stage.id)).map(stage => stage.id)).toEqual(['later']);
    expect(isAgedStage(undefined)).toBe(false);
    expect(isAgedStage('unknown')).toBe(false);
  });

  it('turns only the hair grey', () => {
    for (const { id } of APPEARANCE_OPTIONS.hairColor) {
      const young = palette({ ...DEFAULT_APPEARANCE, hairColor: id }), old = agedPalette(young);
      for (const token of Object.keys(young)) {
        if ('hHd'.includes(token)) expect(old[token], `${id}/${token}`).not.toBe(young[token]);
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
