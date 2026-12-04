import type { AreaDef, InteractionDef } from '../core/types';

/** Only the authored story actors, not every student or background character. */
const NAMES: Readonly<Record<string, { key: string; name: string }>> = {
  'park-friend': { key: 'park.friend', name: 'ハル' },
  'school-classmate': { key: 'school.classmate', name: 'アオイ' },
  'high-school-classmate': { key: 'school.high.friend', name: 'アオイ' },
  'high-school-clubmate': { key: 'school.high.club', name: 'ハル' },
  'jh-gift-aoi': { key: 'story.jh.gift.aoi', name: 'アオイ' },
  'work-partner-aoi': { key: 'story.work.aoi', name: 'アオイ' },
};

export function namedFriendName(actor: Pick<InteractionDef, 'id' | 'kind' | 'eventKey'>): string | undefined {
  if (actor.kind !== 'npc') return undefined;
  const entry = NAMES[actor.id];
  return entry?.key === actor.eventKey ? entry.name : undefined;
}

/** Apply after layout/variant loading, without changing authored coordinates or event IDs. */
export function withNamedFriends(area: AreaDef): AreaDef {
  return {
    ...area,
    interactions: area.interactions.map(actor => {
      const name = namedFriendName(actor);
      return name && actor.name !== name ? { ...actor, name } : actor;
    }),
  };
}
