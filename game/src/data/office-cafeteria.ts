import type { ItemDefinition } from './items';
import type { ShopCatalog } from './shop-catalogs';
import type { StoreContact } from './stores';
import type { PlayerAssets } from '../state/assets';

export const CAFETERIA_AREA_ID = 'office-floor-9';
export const CAFETERIA_CLERK_KEY = 'shopping.office-cafeteria.clerk';
export const CAFETERIA_EAT_KEY = 'office.cafeteria.eat';
export const CAFETERIA_MEALS = [
  { id: 'cafeteria-set-meal', name: '日替わり定食', description: 'ご飯、みそ汁、おかずの定食。社員食堂の食卓で食べられる。', priceYen: 480 },
  { id: 'cafeteria-curry', name: 'カレーライス', description: '野菜とお肉のカレー。社員食堂の食卓で食べられる。', priceYen: 420 },
  { id: 'cafeteria-udon', name: 'うどん', description: '温かいだしのうどん。社員食堂の食卓で食べられる。', priceYen: 350 },
] as const;
export const CAFETERIA_ITEMS: readonly ItemDefinition[] = CAFETERIA_MEALS.map(({id, name, description}) => ({
  id, name, description, category: 'normal', maxQuantity: 1,
}));
export const CAFETERIA_CATALOG: ShopCatalog = {
  id: 'office-cafeteria', name: '社員食堂', offers: CAFETERIA_MEALS.map(m => ({itemId: m.id, priceYen: m.priceYen})),
};
export const CAFETERIA_CONTACT: StoreContact = {
  storeId: 'office-cafeteria', interiorAreaId: CAFETERIA_AREA_ID, entrancePortalId: 'office-9f-lift-exit',
  clerkEventKey: CAFETERIA_CLERK_KEY, catalogId: CAFETERIA_CATALOG.id,
};
export function eatCafeteriaMeal(assets: PlayerAssets): string {
  const owned = CAFETERIA_MEALS.filter(m => assets.quantity(m.id) > 0);
  if (!owned.length) return '配膳口で食事を注文してから、ここで食べよう。';
  const layout = assets.inventoryLayout;
  const selected = owned.find(m => m.id === layout.hotbar[layout.selectedHotbar]);
  const meal = selected ?? (owned.length === 1 ? owned[0] : undefined);
  if (!meal) return '食べたい料理をもちものから手元のスロットに入れて、選んでから食べよう。';
  return assets.removeItem(meal.id, 1).ok ? `${meal.name}を食べた。おいしかった！` : '食事が見つからなかった。';
}
