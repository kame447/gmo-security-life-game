import type { InteractionDef } from '../core/types';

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
  const entry = Object.prototype.hasOwnProperty.call(NAMES, actor.id) ? NAMES[actor.id] : undefined;
  return entry && entry.key === actor.eventKey ? entry.name : undefined;
}

/** Presentation only: never rewrite layout definitions or editor persistence. */
export function interactionDisplayName(actor: InteractionDef): string {
  return namedFriendName(actor) ?? actor.name;
}
