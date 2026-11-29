import { describe, expect, it } from 'vitest';
import { DEFAULT_APPEARANCE, normalizeAppearance } from '../src/core/appearance';
import { npcParts } from '../src/render/npc-sprite';
import { agedNpcId, wornAppearance } from '../src/render/appearance/stage';
import { BODIES, palette } from '../src/render/player-sprite';
import { STAGE_COLORS, STAGE_OUTFIT_FRONT } from '../src/render/appearance/outfits';
import { STORY_STAGES } from '../src/story/config';

const chosen = { silhouette: 'type-b', hairStyle: 'tied', hairColor: 'black', outfit: 'overalls', outfitColor: 'red' };

describe('age-based appearance (prototype)', () => {
  it('uses uniforms and a suit only in school and work stages, keeping the user hair and silhouette', () => {
    const outfits = STORY_STAGES.map(stage => wornAppearance(chosen, stage.id).outfit);
    expect(outfits).toEqual(['uniform', 'uniform', 'overalls', 'suit', 'overalls']);
    for (const stage of STORY_STAGES) {
      const worn = wornAppearance(chosen, stage.id);
      expect([worn.silhouette, worn.hairStyle, worn.hairColor]).toEqual(['type-b', 'tied', 'black']);
    }
    expect(wornAppearance(chosen, undefined)).toBe(chosen);
  });

  it('never leaks stage clothes into what is saved: normalisation drops unknown outfit ids', () => {
    const worn = wornAppearance(DEFAULT_APPEARANCE, 'work');
    expect(normalizeAppearance(worn).outfit).toBe(DEFAULT_APPEARANCE.outfit);
  });

  it('defines full grids and palette tokens for stage outfits', () => {
    for (const [id, front] of Object.entries(STAGE_OUTFIT_FRONT)) {
      expect(front).toHaveLength(9);
      for (const row of front) expect(row).toHaveLength(18);
      for (const view of ['front', 'back', 'side'] as const) expect(BODIES[view][id]).toBeDefined();
    }
    for (const outfitColor of Object.keys(STAGE_COLORS)) {
      const colors = palette({ ...DEFAULT_APPEARANCE, outfit: 'uniform', outfitColor });
      for (const view of ['front', 'back', 'side'] as const) for (const row of BODIES[view].uniform) for (const token of row) {
        if (token !== '.') expect(colors[token], token).toBeDefined();
      }
    }
  });

  it('whitens the mother\'s hair stage by stage and leaves other NPCs alone', () => {
    const ids = STORY_STAGES.map(stage => agedNpcId('mother', stage.id));
    expect(ids).toEqual(['mother', 'mother', 'mother@gray1', 'mother@gray2', 'mother@gray3']);
    const lightness = (id: string) => Number.parseInt(npcParts(id).colors.h.slice(1), 16);
    expect(lightness('mother@gray1')).toBeGreaterThan(lightness('mother'));
    expect(lightness('mother@gray3')).toBeGreaterThan(lightness('mother@gray2'));
    expect(agedNpcId('teacher', 'later')).toBe('teacher');
  });
});
