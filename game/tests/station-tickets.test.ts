import { describe, expect, it, vi } from 'vitest';
import { clerkEvents } from '../src/app/clerk-events';
import type { MapEvent } from '../src/core/types';
import { getItemDefinition, TRANSIT_IC_CARD_ID } from '../src/data/items';
import { PROTOTYPE_STARTING_MONEY_YEN } from '../src/data/player-defaults';
import { LifeEventDirector } from '../src/events/director';
import { CHILDHOOD_SAMPLE_EVENTS } from '../src/events/samples/childhood';
import { positionAt } from '../src/map/explorer';
import { Game } from '../src/session/game';
import { StoryDirector } from '../src/story/director';
import { STORY_EVENTS } from '../src/story/events';
import { STATION_FARES } from '../src/travel/fares';
import { TRAIN_NETWORK } from '../src/travel/network';
import { TrainTravelSession } from '../src/travel/session';
import { buildWorld, findPath, getStationFlow, type StationFlow } from '../src/world';
import { STATION_ACCESS } from '../src/world/landmarks';
import { NEIGHBOR_STATION_ACCESS } from '../src/world/towns/neighbor';

const [outbound, inbound] = STATION_FARES;
const main = getStationFlow(outbound.originId), neighbor = getStationFlow(inbound.originId);
const world = buildWorld();

function setup(moneyYen = PROTOTYPE_STARTING_MONEY_YEN, allowFareSupport = false) {
  const save = new Game(world).serialize();
  const game = new Game(world, { save: { ...save, assets: { moneyYen, items: [] } } });
  return { game, travel: new TrainTravelSession(game, TRAIN_NETWORK, undefined, undefined, undefined, undefined, () => allowFareSupport) };
}

function interact(game: Game, travel: TrainTravelSession): MapEvent {
  const target = game.facingInteraction()!;
  const event = { type: 'interact', areaId: game.player.areaId, interactionId: target.id, eventKey: target.eventKey } as const;
  expect(travel.begin(event)).toBe(true);
  return event;
}

function selectTicket(game: Game, travel: TrainTravelSession, from: StationFlow, to: StationFlow) {
  game.player = positionAt({ ...from.machine.front, areaId: from.front.areaId });
  const event = interact(game, travel);
  expect(travel.state).toMatchObject({ step: 'destinations', kind: 'buy' });
  expect(travel.choose(to.stationId)).toBe(true);
  expect(travel.state).toMatchObject({ step: 'confirm', kind: 'buy', destination: { id: to.stationId } });
  return event;
}

describe('station tickets and assets', () => {
  it('deducts the fare and issues one important ticket atomically, once even for duplicate confirmation', () => {
    const { game, travel } = setup(outbound.priceYen);
    const apply = vi.spyOn(game.assets, 'apply');
    const event = selectTicket(game, travel, main, neighbor);
    expect(apply).not.toHaveBeenCalled();
    expect(travel.begin(event)).toBe(false);
    expect(travel.confirm()).toMatchObject({ kind: 'buy', result: { ok: true, balanceYen: 0 } });
    expect(travel.confirm()).toBeNull();
    expect(apply).toHaveBeenCalledExactlyOnceWith({ moneyDeltaYen: -outbound.priceYen, itemDeltas: [{ itemId: outbound.itemId, quantityDelta: 1 }] });
    expect(game.assets.snapshot()).toMatchObject({ moneyYen: 0, items: [{ itemId: outbound.itemId, quantity: 1 }] });
    expect(getItemDefinition(outbound.itemId)).toMatchObject({ name: '切符', category: 'important', maxQuantity: 1 });
  });

  it('leaves money and items intact if funds are insufficient', () => {
    const { game, travel } = setup(outbound.priceYen - 1);
    const before = game.assets.snapshot();
    selectTicket(game, travel, main, neighbor);
    expect(travel.confirm()).toEqual({ kind: 'buy', result: { ok: false, reason: 'insufficient-funds' } });
    expect(travel.state).toMatchObject({ step: 'notice', message: expect.stringContaining(`${outbound.priceYen}円`) });
    expect(game.assets.snapshot()).toEqual(before);
  });

  it.each([
    { fare: outbound, origin: main, destination: neighbor },
    { fare: inbound, origin: neighbor, destination: main },
  ])('issues one direction-specific ticket at zero yen and keeps it usable after reload ($fare.originId)', ({ fare, origin, destination }) => {
    const { game, travel } = setup(0, true);
    expect(travel.canReceiveFareSupport(fare.originId, fare.destinationId)).toBe(true);
    selectTicket(game, travel, origin, destination);
    expect(game.assets.quantity(fare.itemId)).toBe(0);
    expect(travel.confirm(true)).toMatchObject({ kind: 'buy', result: { ok: true, paidYen: 0, itemId: fare.itemId } });
    expect(travel.confirm(true)).toBeNull();
    expect(travel.canReceiveFareSupport(fare.originId, fare.destinationId)).toBe(false);
    const restored = new Game(world, { save: game.serialize() });
    const restoredTravel = new TrainTravelSession(restored, TRAIN_NETWORK);
    restored.player = positionAt(origin.front);
    interact(restored, restoredTravel);
    expect(restoredTravel.confirm()).toMatchObject({ kind: 'ride' });
    expect(restoredTravel.commitArrival()).toMatchObject({ ok: true, destinationId: fare.destinationId });
    expect(restored.assets.moneyYen).toBe(0);
    expect(restored.assets.quantity(fare.itemId)).toBe(0);
  });

  it('requires the combined wallet and IC balance to be below the fare when support is confirmed', () => {
    const { game, travel } = setup(outbound.priceYen - 1, true);
    selectTicket(game, travel, main, neighbor);
    expect(travel.canReceiveFareSupport(outbound.originId, outbound.destinationId)).toBe(true);
    expect(game.assets.addItem(TRANSIT_IC_CARD_ID, 1).ok).toBe(true);
    expect(game.assets.apply({ moneyDeltaYen: 0, icDeltaYen: 1, itemDeltas: [] }).ok).toBe(true);
    const before = game.assets.snapshot();
    expect(travel.canReceiveFareSupport(outbound.originId, outbound.destinationId)).toBe(false);
    expect(travel.confirm(true)).toMatchObject({ kind: 'buy', result: { ok: false, reason: 'unavailable' } });
    expect(game.assets.snapshot()).toEqual(before);
    const cashOnly = setup(outbound.priceYen, true);
    expect(cashOnly.travel.canReceiveFareSupport(outbound.originId, outbound.destinationId)).toBe(false);
    const freePlay = setup(0);
    expect(freePlay.travel.canReceiveFareSupport(outbound.originId, outbound.destinationId)).toBe(false);
  });

  it('leaves all assets intact when the ticket limit blocks a purchase with sufficient funds', () => {
    const { game, travel } = setup();
    expect(game.assets.addItem(outbound.itemId, 1).ok).toBe(true);
    const before = game.assets.snapshot();
    selectTicket(game, travel, main, neighbor);
    expect(travel.confirm()).toEqual({ kind: 'buy', result: { ok: false, reason: 'quantity-limit' } });
    expect(travel.state).toMatchObject({ step: 'notice', message: expect.stringContaining('すでに持っています') });
    expect(game.assets.snapshot()).toEqual(before);
  });

  it('does not update assets when backing out of purchase confirmation or changing position', () => {
    const { game, travel } = setup();
    const before = game.assets.snapshot(), apply = vi.spyOn(game.assets, 'apply');
    selectTicket(game, travel, main, neighbor);
    expect(travel.back()).toBe(true);
    expect(travel.state).toMatchObject({ step: 'destinations' });
    expect(travel.back()).toBe(true);
    expect(travel.confirm()).toBeNull();
    selectTicket(game, travel, main, neighbor);
    game.player = positionAt(main.front);
    expect(travel.confirm()).toBeNull();
    expect(apply).not.toHaveBeenCalled();
    expect(game.assets.snapshot()).toEqual(before);
  });

  it('rejects missing and reverse-direction tickets at the gate without moving or charging', () => {
    const { game, travel } = setup();
    game.player = positionAt(main.front);
    const before = { ...game.player };
    interact(game, travel);
    expect(travel.state).toMatchObject({ step: 'notice', kind: 'ride', message: expect.stringContaining('切符がありません') });
    expect(travel.choose(neighbor.stationId)).toBe(false);
    expect(travel.confirm()).toBeNull();
    travel.back();

    expect(game.assets.addItem(inbound.itemId, 1).ok).toBe(true);
    const assets = game.assets.snapshot();
    interact(game, travel);
    expect(travel.state).toMatchObject({ step: 'notice', message: expect.stringContaining('この駅から使える切符がありません') });
    expect(travel.confirm()).toBeNull();
    expect(travel.commitArrival()).toMatchObject({ ok: false });
    expect(game.player).toEqual(before);
    expect(game.assets.snapshot()).toEqual(assets);
  });

  it('consumes only the matching ticket when riding, even with repeated confirmation or arrival', () => {
    const { game, travel } = setup();
    for (const fare of STATION_FARES) expect(game.assets.addItem(fare.itemId, 1).ok).toBe(true);
    game.player = positionAt(main.front);
    const before = game.assets.snapshot();
    const apply = vi.spyOn(game.assets, 'apply');

    interact(game, travel);
    expect(travel.state).toMatchObject({ step: 'confirm', kind: 'ride', destination: { id: neighbor.stationId } });
    expect(travel.back()).toBe(true);
    expect(apply).not.toHaveBeenCalled();
    expect(game.assets.snapshot()).toEqual(before);

    const event = interact(game, travel);
    expect(travel.confirm()).toMatchObject({ kind: 'ride', ride: { direction: 'down', destinationId: neighbor.stationId } });
    expect(travel.isDeparting).toBe(true);
    expect(travel.begin(event)).toBe(false);
    expect(travel.confirm()).toBeNull();
    expect(game.player).toEqual(positionAt(main.front));
    expect(travel.commitArrival()).toMatchObject({ ok: true });
    expect(travel.commitArrival()).toEqual({ ok: false, reason: 'not-riding' });
    expect(apply).toHaveBeenCalledExactlyOnceWith({ moneyDeltaYen: 0, itemDeltas: [{ itemId: outbound.itemId, quantityDelta: -1 }] });
    expect(game.assets.snapshot()).toMatchObject({ moneyYen: before.moneyYen, items: [{ itemId: inbound.itemId, quantity: 1 }] });
  });

  it('restores a purchased ticket, spends it at the destination, and sells a distinct return ticket', () => {
    const { game, travel } = setup();
    selectTicket(game, travel, main, neighbor);
    expect(travel.confirm()).toMatchObject({ kind: 'buy', result: { ok: true } });
    const restored = new Game(world, { save: game.serialize() });
    const session = new TrainTravelSession(restored, TRAIN_NETWORK, point => restored.arriveByTrain(point));
    expect(restored.assets.quantity(outbound.itemId)).toBe(1);
    expect(restored.assets.moneyYen).toBe(PROTOTYPE_STARTING_MONEY_YEN - outbound.priceYen);

    restored.player = positionAt(main.front);
    interact(restored, session);
    expect(session.confirm()).toMatchObject({ kind: 'ride' });
    expect(session.commitArrival()).toMatchObject({ ok: true });
    expect(restored.player).toEqual(positionAt(neighbor.outside));
    expect(new Game(world, { save: restored.serialize() }).assets.quantity(outbound.itemId)).toBe(0);

    restored.player = positionAt(neighbor.front);
    interact(restored, session);
    expect(session.state).toMatchObject({ step: 'notice', kind: 'ride' });
    session.back();
    selectTicket(restored, session, neighbor, main);
    expect(session.confirm()).toMatchObject({ kind: 'buy', result: { ok: true, itemId: inbound.itemId } });
    session.back();
    restored.player = positionAt(neighbor.front);
    interact(restored, session);
    expect(session.confirm()).toMatchObject({ kind: 'ride', ride: { direction: 'up', destinationId: main.stationId } });
    expect(session.commitArrival()).toMatchObject({ ok: true });
    expect(restored.player).toEqual(positionAt(main.outside));
    expect(restored.assets.moneyYen).toBe(PROTOTYPE_STARTING_MONEY_YEN - outbound.priceYen - inbound.priceYen);
    expect(restored.assets.snapshot().items).toEqual([]);
  });

  it('restores legacy saves without tickets and permits free north-side exit on both platforms', () => {
    for (const flow of [main, neighbor]) {
      const { assets: _oldAssets, ...legacy } = new Game(world).serialize();
      const platform = positionAt({ ...flow.gate.inside, areaId: flow.front.areaId, facing: 'down' });
      const game = new Game(world, { save: { ...legacy, ...platform } });
      const travel = new TrainTravelSession(game, TRAIN_NETWORK, point => game.arriveByTrain(point));
      expect(game.player).toEqual(platform);
      expect(game.assets.snapshot()).toEqual({ moneyYen: PROTOTYPE_STARTING_MONEY_YEN, items: [] });
      interact(game, travel);
      expect(travel.state).toEqual({ step: 'exit' });
      expect(travel.passExit()).toBe(true);
      expect(game.player).toEqual(positionAt(flow.outside));
      expect(game.assets.snapshot()).toEqual({ moneyYen: PROTOTYPE_STARTING_MONEY_YEN, items: [] });
    }
  });

  it('leaves paths between entrances, both machines and both gates, including the planned staff tile', () => {
    for (const [flow, entry] of [[main, STATION_ACCESS.entry], [neighbor, NEIGHBOR_STATION_ACCESS.entrance]] as const) {
      const area = world.areas.get(flow.front.areaId)!;
      const withStaff = { ...area, solid: area.solid.slice() };
      if (flow === main) withStaff.solid[11 * area.width + 15] = 1;
      for (const [from, to] of [[entry, flow.machine.front], [flow.machine.front, flow.front], [flow.outside, entry]]) {
        const path = findPath(withStaff, from, to);
        expect(path).not.toBeNull();
        expect(path!.every(point => point.y > flow.gate.tile.y && !area.portalAt.has(point.y * area.width + point.x))).toBe(true);
      }
    }
  });

  it('routes machine interactions after story, life events and shop without opening other modals', () => {
    const life = new LifeEventDirector([...CHILDHOOD_SAMPLE_EVENTS, ...STORY_EVENTS]);
    const story = StoryDirector.newGame(life);
    let travel: TrainTravelSession;
    const openShop = vi.fn(() => true);
    const game: Game = new Game(world, {
      sink: { onMapEvent: (event): ReturnType<LifeEventDirector['onMapEvent']> => story.onMapEvent(event) ?? life.onMapEvent(event)
        ?? clerkEvents(game, { openPanel: openShop }, () => {}).onMapEvent(event)
        ?? (travel.begin(event) ? { lines: [] } : undefined) },
    });
    travel = new TrainTravelSession(game, TRAIN_NETWORK);
    for (const flow of [main, neighbor]) {
      game.player = positionAt({ ...flow.machine.front, areaId: flow.front.areaId });
      expect(game.facingInteraction()?.id).toBe(flow.machine.interaction.id);
      game.action();
      expect(travel.state).toMatchObject({ step: 'destinations', kind: 'buy' });
      expect(game.dialog).toBeNull();
      expect(life.pending).toBeNull();
      travel.cancel();
    }
    expect(openShop).not.toHaveBeenCalled();
  });
});
