import { afterEach, describe, expect, it, vi } from 'vitest';
import { clerkEvents } from '../src/app/clerk-events';
import { loadSave, writeSave } from '../src/app/save-store';
import { prepareShopReview } from '../src/app/shop-review';
import type { MapEventSink } from '../src/core/types';
import { getItemDefinition } from '../src/data/items';
import { SHOP_CATALOGS, shopCatalog } from '../src/data/shop-catalogs';
import { STORE_CONTACTS } from '../src/data/stores';
import { Game } from '../src/session/game';
import { ClerkFlow } from '../src/shop/clerk-flow';
import { PlayerAssets } from '../src/state/assets';
import { buildWorld } from '../src/world';
import { worldDocument } from '../src/world-editor/document';
import { areaNpcs, npcReferences } from '../src/world-editor/npc';

const world = buildWorld();
const document = worldDocument(world);

afterEach(() => vi.unstubAllGlobals());

describe('all seven stores in the default world', () => {
  it('has one catalog of valid offers per store', () => {
    expect(STORE_CONTACTS.map(store => store.catalogId)).toEqual([
      'konbini', 'greengrocer', 'bookstore', 'candy', 'bakery', 'cafe', 'pharmacy',
    ]);
    expect(SHOP_CATALOGS.map(catalog => catalog.id).sort()).toEqual(STORE_CONTACTS.map(store => store.catalogId).sort());
    for (const { id, offers } of SHOP_CATALOGS) {
      expect(offers, id).not.toHaveLength(0);
      for (const { itemId, priceYen } of offers) {
        expect(getItemDefinition(itemId), `${id}/${itemId}`).toBeDefined();
        expect(Number.isSafeInteger(priceYen) && priceYen > 0, `${id}/${itemId}`).toBe(true);
      }
    }
  });

  it.each(STORE_CONTACTS)('$catalogId: the real clerk opens the matching catalog and editor role', store => {
    const open = vi.fn();
    let sink: MapEventSink;
    const game = new Game(world, { sink: { onMapEvent: event => sink.onMapEvent(event) } });
    sink = clerkEvents(game, { openPanel: (_id, action) => { action?.(); return true; } }, open);

    expect(prepareShopReview(game, store.catalogId)).toBe(true);
    expect(game.player.areaId).toBe(store.interiorAreaId);
    const clerk = game.facingInteraction();
    expect(clerk).toMatchObject({ kind: 'npc', eventKey: store.clerkEventKey });
    const editorClerk = areaNpcs(document, store.interiorAreaId).find(npc => npc.id === clerk!.id)!;
    expect(npcReferences(editorClerk, document)).toMatchObject({ kind: 'shop-clerk', store, catalog: { id: store.catalogId } });

    game.action();
    expect(open).toHaveBeenCalledExactlyOnceWith({
      store, catalog: shopCatalog(store.catalogId), greeting: { speaker: clerk!.name, lines: clerk!.lines },
    });
    expect(game.dialog).toBeNull();
  });

  it('honors the legacy selector and ignores empty or unknown store selections', () => {
    const game = new Game(world);
    const before = game.serialize();
    for (const selection of [null, '', 'unknown', 'toString']) {
      expect(prepareShopReview(game, selection)).toBe(false);
      expect(game.serialize()).toEqual(before);
    }
    expect(prepareShopReview(game, '1')).toBe(true);
    expect(game.player.areaId).toBe('shop-konbini-interior');
  });

  const offers = SHOP_CATALOGS.flatMap(catalog => catalog.offers.map((offer, index) => ({ catalog, offer, index })));
  it.each(offers)('$catalog.id/$offer.itemId: charges once, saves assets, and rejects invalid purchases atomically', ({ catalog, offer, index }) => {
    const item = getItemDefinition(offer.itemId)!;
    const game = new Game(world);
    expect(game.assets.changeMoney(offer.priceYen - game.assets.moneyYen).ok).toBe(true);
    const greeting = { speaker: '', lines: [] };
    const checkout = (assets: PlayerAssets) => {
      const flow = ClerkFlow.openShop(catalog, greeting, assets);
      flow.selectOffer(index);
      flow.reviewPurchase();
      return flow;
    };

    const flow = checkout(game.assets);
    expect(game.assets.snapshot()).toEqual({ moneyYen: offer.priceYen, items: [] });
    expect(flow.confirmPurchase()).toMatchObject({ ok: true, paidYen: offer.priceYen, quantity: 1 });
    expect(flow.confirmPurchase()).toBeNull();
    const bought = { moneyYen: 0, items: [{ itemId: item.id, quantity: 1 }] };
    expect(game.assets.snapshot()).toMatchObject(bought);

    const storage = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (key: string) => storage.get(key), setItem: (key: string, value: string) => storage.set(key, value) });
    writeSave(game.serialize());
    const restored = new Game(world, { save: loadSave(world) });
    expect(restored.assets.snapshot()).toEqual(game.assets.snapshot());

    expect(checkout(restored.assets).confirmPurchase()).toEqual({ ok: false, reason: 'insufficient-funds' });
    expect(restored.assets.snapshot()).toEqual(game.assets.snapshot());

    const full = new PlayerAssets({ moneyYen: offer.priceYen, items: [{ itemId: item.id, quantity: item.maxQuantity }] });
    const before = full.snapshot();
    expect(checkout(full).confirmPurchase()).toEqual({ ok: false, reason: 'quantity-limit' });
    expect(full.snapshot()).toEqual(before);
  });
});
