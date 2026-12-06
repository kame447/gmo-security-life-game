import { describe, expect, it, vi } from 'vitest';
import { CAFETERIA_AREA_ID, CAFETERIA_CATALOG, CAFETERIA_CLERK_KEY, CAFETERIA_EAT_KEY, CAFETERIA_MEALS, eatCafeteriaMeal } from '../src/data/office-cafeteria';
import { clerkEvents } from '../src/app/clerk-events';
import type { MapEventSink } from '../src/core/types';
import { ClerkFlow } from '../src/shop/clerk-flow';
import { Game } from '../src/session/game';
import { PlayerAssets } from '../src/state/assets';
import { buildWorld, findPath } from '../src/world';

describe('office cafeteria', () => {
  it('opens the real food catalog from across the counter and consumes the paid meal at a table', () => {
    const world = buildWorld();
    let sink: MapEventSink;
    const game = new Game(world, { sink: { onMapEvent: e => sink.onMapEvent(e) } });
    const open = vi.fn();
    sink = clerkEvents(game, { openPanel: (_id, action) => { action?.(); return true; } }, open);
    expect(game.warp({ areaId: CAFETERIA_AREA_ID, x: 5, y: 5, facing: 'up' })).toBe(true);
    expect(game.facingInteraction()?.eventKey).toBe(CAFETERIA_CLERK_KEY);
    game.action();
    expect(open).toHaveBeenCalledTimes(1);
    const context = open.mock.calls[0][0];
    expect(context.catalog).toEqual(CAFETERIA_CATALOG);
    const money = game.assets.moneyYen;
    const flow = ClerkFlow.openShop(context.catalog, context.greeting, game.assets);
    flow.selectOffer(0); flow.reviewPurchase();
    expect(flow.confirmPurchase()).toMatchObject({ ok: true, paidYen: CAFETERIA_MEALS[0].priceYen });
    expect(flow.confirmPurchase()).toBeNull();
    expect(game.assets.moneyYen).toBe(money - CAFETERIA_MEALS[0].priceYen);
    expect(findPath(game.area, { x: 5, y: 5 }, { x: 11, y: 4 })).not.toBeNull();
    expect(game.warp({ areaId: CAFETERIA_AREA_ID, x: 11, y: 4, facing: 'right' })).toBe(true);
    expect(game.facingInteraction()?.eventKey).toBe(CAFETERIA_EAT_KEY);
    game.action();
    expect(game.dialog?.lines).toEqual(['日替わり定食を食べた。おいしかった！']);
    expect(game.assets.quantity(CAFETERIA_MEALS[0].id)).toBe(0);
    expect(game.assets.moneyYen).toBe(money - CAFETERIA_MEALS[0].priceYen);
    expect(new Game(world, { save: game.serialize() }).assets.snapshot()).toEqual(game.assets.snapshot());
  });
  it('does not consume nonexistent meals and honors selection when there are several', () => {
    const assets = new PlayerAssets({moneyYen:1000,items:[]});
    expect(eatCafeteriaMeal(assets)).toContain('注文');
    assets.addItem(CAFETERIA_MEALS[0].id,1); assets.addItem(CAFETERIA_MEALS[1].id,1);
    expect(eatCafeteriaMeal(assets)).toContain('選んで');
    const index = assets.inventoryLayout.bag.indexOf(CAFETERIA_MEALS[1].id);
    expect(assets.moveStack({section:'bag',index},{section:'hotbar',index:0}).ok).toBe(true);
    expect(eatCafeteriaMeal(assets)).toContain('カレーライス');
    expect(assets.quantity(CAFETERIA_MEALS[1].id)).toBe(0);
    expect(assets.quantity(CAFETERIA_MEALS[0].id)).toBe(1);
    expect(assets.moneyYen).toBe(1000);
  });
  it('rejects payment with insufficient funds without adding an item', () => {
    const assets = new PlayerAssets({moneyYen:10,items:[]});
    const flow = ClerkFlow.openShop(CAFETERIA_CATALOG,{speaker:'食堂スタッフ',lines:[]},assets);
    flow.selectOffer(2); flow.reviewPurchase();
    expect(flow.confirmPurchase()).toEqual({ok:false,reason:'insufficient-funds'});
    expect(assets.snapshot()).toEqual({moneyYen:10,items:[]});
  });
});
