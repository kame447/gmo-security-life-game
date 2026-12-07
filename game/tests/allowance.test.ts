import { describe, expect, it, vi } from 'vitest';
import { LifeState } from '../src/events/life-state';
import { PlayerAssets } from '../src/state/assets';
import { ALLOWANCE_HINT, EarlyAllowance, earlyAllowanceEligible } from '../src/story/allowance';
import { Game } from '../src/session/game';
import { positionAt } from '../src/map/explorer';
import { TRAIN_NETWORK } from '../src/travel/network';
import { STATION_FARES } from '../src/travel/fares';
import { TrainTravelSession } from '../src/travel/session';
import { buildWorld, getStationFlow } from '../src/world';

const father = { type: 'interact', areaId: 'home-family-interior', eventKey: 'home.father', interactionId: 'home-father' } as const;

describe('early-game allowance rescue', () => {
  it('only applies before high-school part-time work is available', () => {
    expect(earlyAllowanceEligible('errands', 'junior-high')).toBe(true);
    expect(earlyAllowanceEligible('return-home', 'junior-high')).toBe(true);
    expect(earlyAllowanceEligible('stage', 'junior-high')).toBe(true);
    expect(earlyAllowanceEligible('milestone', 'junior-high')).toBe(true);
    expect(earlyAllowanceEligible('stage', 'high-school')).toBe(false);
    expect(earlyAllowanceEligible('stage', 'university')).toBe(false);
    expect(earlyAllowanceEligible('finished', 'junior-high')).toBe(false);
  });

  it('requires an actual failed purchase, survives save/load and pays once per shortage', () => {
    const life = LifeState.fresh(), assets = new PlayerAssets({ moneyYen: 50, items: [] }), save = vi.fn();
    const first = new EarlyAllowance(life, assets, () => true, save);
    expect(first.onMapEvent(father)).toBeUndefined();
    expect(first.request(50)).toBeUndefined();
    expect(first.request(200)).toBe(ALLOWANCE_HINT);
    expect(first.request(200)).toBe(ALLOWANCE_HINT);
    expect(save).toHaveBeenCalledTimes(1);
    const restoredAssets = new PlayerAssets(assets.snapshot());
    const restored = new EarlyAllowance(LifeState.from(life.toJSON()), restoredAssets, () => true, save);
    expect(restored.hint()).toBe(ALLOWANCE_HINT);
    expect(restored.onMapEvent({ ...father, areaId: 'town-main' })).toBeUndefined();
    expect(restored.onMapEvent({ ...father, interactionId: 'home-mother' })).toBeUndefined();
    expect(restored.onMapEvent(father)?.lines).toContain('お小遣いを1,000円もらった！');
    expect(restoredAssets.moneyYen).toBe(1050);
    expect(restored.hint()).toBeUndefined();
    expect(restored.onMapEvent(father)).toBeUndefined();
    restoredAssets.changeMoney(-1000);
    expect(restored.request(200)).toBe(ALLOWANCE_HINT);
    expect(restored.onMapEvent(father)).toBeDefined();
    expect(restoredAssets.moneyYen).toBe(1050);
  });

  it('cancels pending help when funds recover or the eligible stage ends', () => {
    const assets = new PlayerAssets({ moneyYen: 0, items: [] });
    let enabled = true;
    const rescue = new EarlyAllowance(LifeState.fresh(), assets, () => enabled, vi.fn());
    rescue.request(200);
    assets.changeMoney(200);
    expect(rescue.hint()).toBeUndefined();
    assets.changeMoney(-200);
    expect(rescue.onMapEvent(father)).toBeUndefined();
    rescue.request(200);
    enabled = false;
    expect(rescue.hint()).toBeUndefined();
    expect(rescue.request(200)).toBeUndefined();
    expect(rescue.onMapEvent(father)).toBeUndefined();
  });

  it('routes outbound fare shortages to father and keeps the emergency return ticket', () => {
    const world = buildWorld();
    const game = new Game(world, { save: { ...new Game(world).serialize(), assets: { moneyYen: 0, items: [] } } });
    const rescue = new EarlyAllowance(LifeState.fresh(), game.assets, () => true, vi.fn());
    const travel = new TrainTravelSession(game, TRAIN_NETWORK, undefined, undefined, undefined, undefined,
      origin => origin === 'station-neighbor', price => rescue.request(price));
    const [outbound, inbound] = STATION_FARES;
    function select(origin: string, destination: string) {
      const flow = getStationFlow(origin);
      game.player = positionAt({ ...flow.machine.front, areaId: flow.front.areaId });
      const actor = game.facingInteraction()!;
      expect(travel.begin({ type: 'interact', areaId: game.player.areaId, eventKey: actor.eventKey, interactionId: actor.id })).toBe(true);
      expect(travel.choose(destination)).toBe(true);
    }
    expect(travel.canReceiveFareSupport(outbound.originId, outbound.destinationId)).toBe(false);
    select(outbound.originId, outbound.destinationId);
    expect(travel.confirm()).toMatchObject({ kind: 'buy', result: { ok: false, reason: 'insufficient-funds' } });
    expect(travel.state).toMatchObject({ step: 'notice', message: expect.stringContaining(ALLOWANCE_HINT) });
    expect(game.assets.moneyYen).toBe(0);
    travel.back();
    expect(rescue.onMapEvent(father)).toBeDefined();
    select(outbound.originId, outbound.destinationId);
    expect(travel.confirm()).toMatchObject({ kind: 'buy', result: { ok: true, balanceYen: 800 } });
    travel.back();
    game.assets.changeMoney(-800);
    expect(travel.canReceiveFareSupport(inbound.originId, inbound.destinationId)).toBe(true);
    select(inbound.originId, inbound.destinationId);
    expect(travel.confirm(true)).toMatchObject({ kind: 'buy', result: { ok: true, paidYen: 0 } });
  });
});
