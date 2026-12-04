import { describe, expect, it } from 'vitest';
import { buildWorld } from '../src/world';
import { namedFriendName } from '../src/world/named-friends';
import { resolveGoalLocations } from '../src/minimap/targets';
import { storyTasks } from '../src/ui/story-hud';

describe('named story friends', () => {
  it('uses the actual map actors with the same IDs and event keys as contact exchange', () => {
    const world = buildWorld();
    for (const [areaId, key, name] of [
      ['town-main', 'park.friend', 'ハル'],
      ['school-classroom-interior', 'school.classmate', 'アオイ'],
      ['high-school-interior', 'school.high.friend', 'アオイ'],
      ['high-school-interior', 'school.high.club', 'ハル'],
    ]) {
      const actor = world.areas.get(areaId)?.interactions.find(i => i.eventKey === key);
      expect(actor?.name).toBe(name);
      expect(namedFriendName(actor!)).toBe(name);
    }
    expect(namedFriendName({ id: 'background', kind: 'npc', eventKey: 'school.classmate' })).toBeUndefined();
  });
  it('routes Aoi from town to the school entrance and Haru to his actual park position', () => {
    const world = buildWorld(), town = world.areas.get('town-main')!;
    const points = resolveGoalLocations(world, town, [], {
      pending: ['aoi','haru'], done: [],
      targets: [{id:'aoi',eventKey:'school.classmate'},{id:'haru',eventKey:'park.friend'}],
    });
    const school = town.def.portals.find(p=>p.to.areaId==='school-classroom-interior')!;
    const haru = town.interactions.find(i=>i.eventKey==='park.friend')!;
    expect(points.find(p=>p.id==='aoi')).toMatchObject({x:school.from.x+(school.from.w??1)/2,y:school.from.y+0.5});
    expect(points.find(p=>p.id==='haru')).toMatchObject({x:haru.x+(haru.w??1)/2,y:haru.y+(haru.h??1)/2});
    expect(storyTasks({phase:'errands',errandsDone:[]}).find(task=>task.id==='park')?.label).toBe('公園でハルに会う');
  });
});
