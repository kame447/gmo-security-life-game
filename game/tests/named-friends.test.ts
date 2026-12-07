import { describe, expect, it } from 'vitest';
import { AREA_FACTORIES, buildWorld } from '../src/world';
import { Game } from '../src/session/game';
import { feetAtTile } from '../src/core/coords';
import { applyAreaLayout } from '../src/world/layouts';
import { interactionDisplayName, namedFriendName } from '../src/world/named-friends';
import { resolveGoalLocations } from '../src/minimap/targets';
import { storyTasks } from '../src/ui/story-hud';

describe('named story friends', () => {
  it('uses the actual map actors with the same IDs and event keys as contact exchange', () => {
    const world = buildWorld();
    for (const [areaId, key, name] of [
      ['town-main', 'park.friend', 'ハル'],
      ['school-classroom-interior', 'school.classmate', 'アオイ'],
      ['high-school-interior', 'school.high.friend', 'アオイ'],
      ['high-school-gym-interior', 'school.high.club', 'ハル'],
    ]) {
      const actor = world.areas.get(areaId)?.interactions.find(i => i.eventKey === key);
      const original = AREA_FACTORIES.map(create => applyAreaLayout(create())).find(area => area.id === areaId)?.interactions.find(i => i.eventKey === key);
      expect(actor).toBeDefined();
      expect(actor).toEqual(original);
      expect(interactionDisplayName(actor!)).toBe(name);
      const game = new Game(world);
      let found = false;
      for (const [dx, dy, facing] of [[0, 1, 'up'], [-1, 0, 'right'], [0, -1, 'down'], [1, 0, 'left']] as const) {
        game.player = { areaId, ...feetAtTile(actor!.x + dx, actor!.y + dy), facing };
        if (game.facingInteraction()?.id !== actor!.id) continue;
        expect(game.facingInteraction()).toBe(actor);
        game.action();
        expect(game.dialog?.speaker).toBe(name);
        found = true;
        break;
      }
      expect(found).toBe(true);
      expect(namedFriendName(actor!)).toBe(name);
    }
    expect(namedFriendName({ id: 'background', kind: 'npc', eventKey: 'school.classmate' })).toBeUndefined();
  });
  it('leaves an unnamed fixture NPC alone even without an event key', () => {
    for (const id of ['background', 'toString', '__proto__']) {
      expect(namedFriendName({ id, kind: 'npc', eventKey: undefined as unknown as string })).toBeUndefined();
    }
  });
  it('routes Aoi from town to the school entrance and Haru to his actual park position', () => {
    const world = buildWorld(), town = world.areas.get('town-main')!;
    const points = resolveGoalLocations(world, town, [], {
      pending: ['aoi','haru'], done: [],
      targets: [{id:'aoi',eventKey:'school.classmate'},{id:'haru',eventKey:'park.friend'}],
    });
    const school = town.def.portals.find(p=>p.id==='school-enter' && p.to.areaId==='school-corridor-1f')!;
    const haru = town.interactions.find(i=>i.eventKey==='park.friend')!;
    expect(points.find(p=>p.id==='aoi')).toMatchObject({x:school.from.x+(school.from.w??1)/2,y:school.from.y+0.5});
    expect(points.find(p=>p.id==='haru')).toMatchObject({x:haru.x+(haru.w??1)/2,y:haru.y+(haru.h??1)/2});
    expect(storyTasks({phase:'errands',errandsDone:[]}).find(task=>task.id==='park')?.label).toBe('公園で友達に会う');
  });
});
