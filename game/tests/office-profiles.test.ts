import { describe, expect, it } from 'vitest';
import { OFFICE_ACTOR_DESIGNS } from '../src/render/people/office-profiles';
import { characterProfile, hasAuthoredCharacter } from '../src/render/people/profiles';
import { createOfficeFloor, OFFICE_FLOORS } from '../src/world/office-tower';

describe('individually authored office people', () => {
  it('connects all 69 new placements to adult or senior designs rather than the shared sprite fallback', () => {
    const people=OFFICE_FLOORS.flatMap(({floor})=>createOfficeFloor(floor,{x:0,y:0}).interactions
      .filter(actor=>actor.kind==='npc'&&!['office-colleague','office-mentor'].includes(actor.id)));
    expect(people).toHaveLength(69);
    expect(people.map(actor=>actor.id).sort()).toEqual(Object.keys(OFFICE_ACTOR_DESIGNS).sort());
    const silhouettes=new Set<string>();
    for(const actor of people){
      expect(hasAuthoredCharacter(actor.sprite!,actor.id),actor.id).toBe(true);
      const profile=characterProfile(actor.sprite!,{actorId:actor.id,stage:'work'});
      expect(profile.identity,actor.id).toBe(actor.id);
      expect(['adult','senior'],actor.id).toContain(profile.age);
      const {age,hair,part,face,eyes,build,garment,bottom,accessories,detail}=profile;
      const silhouette=JSON.stringify({age,hair,part,face,eyes,build,garment,bottom,accessories,detail});
      expect(silhouettes.has(silhouette),`${actor.id} duplicates another person's design`).toBe(false);
      silhouettes.add(silhouette);
    }
  });
});
