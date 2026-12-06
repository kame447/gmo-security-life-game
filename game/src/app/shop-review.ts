import { DIR, feetAtTile, type Facing } from '../core/coords';
import { applyBagReviewFixture } from '../data/bag-review-fixture';
import { ALL_STORE_CONTACTS, STORE_CONTACTS } from '../data/stores';
import { canStand } from '../map/explorer';
import type { Game } from '../session/game';
import { findPath } from '../world';
import { interactionFacing } from '../world/runtime';

/** URL review=1だけの一時fixture。既存の室内/店員を読み取り、配置は変更しない。 */
export function prepareShopReview(game: Game, selection: string | null = '1'): boolean {
  const catalogId = selection === '1' ? 'konbini' : selection;
  const store = STORE_CONTACTS.find(contact => contact.catalogId === catalogId) ??
    ALL_STORE_CONTACTS.find(contact => contact.storeId === selection);
  if (!store) return false;
  const area = game.world.areas.get(store.interiorAreaId);
  const clerk = area?.interactions.find(item => item.kind === 'npc' && item.eventKey === store.clerkEventKey);
  const entrance = [...game.world.areas.values()].flatMap(a => a.def.portals).find(portal => portal.id === store.entrancePortalId);
  if (!area || !clerk || !entrance) return false;
  for (const facing of ['up', 'right', 'down', 'left'] as Facing[]) {
    const { dx, dy } = DIR[facing];
    for (const distance of [1, 2]) {
      const x = clerk.x - dx * distance, y = clerk.y - dy * distance;
      const position = feetAtTile(x, y);
      if (!canStand(area, position.x, position.y) || area.portalAt.has(y * area.width + x)) continue;
      if (interactionFacing(area, x, y, facing)?.id !== clerk.id || !findPath(area, entrance.to, { x, y })) continue;
      if (!applyBagReviewFixture(game.assets).ok) return false;
      game.player = { areaId: area.def.id, ...position, facing };
      return true;
    }
  }
  return false;
}
