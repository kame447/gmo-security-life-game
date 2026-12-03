import { describe, expect, it } from 'vitest';
import { feetAtTile, pxToTile } from '../src/core/coords';
import type { MapEvent } from '../src/core/types';
import { positionAt } from '../src/map/explorer';
import { Game } from '../src/session/game';
import { STATION_FARES } from '../src/travel/fares';
import { TRAIN_NETWORK } from '../src/travel/network';
import { TrainTravelSession, type TravelArrival, type TravelResult } from '../src/travel/session';
import { buildWorld, getStationFlow } from '../src/world';

const origin = getStationFlow('station'), destination = getStationFlow('station-neighbor');
const [outbound, inbound] = STATION_FARES;

function setup(arrive?: TravelArrival) {
  const world = buildWorld(), game = new Game(world);
  game.player = positionAt(origin.front);
  const travel = new TrainTravelSession(game, TRAIN_NETWORK, arrive);
  return { world, game, travel };
}

function gateEvent(game: Game): MapEvent {
  const target = game.facingInteraction();
  if (!target) throw new Error('No gate in front of player');
  return { type: 'interact', areaId: game.player.areaId, interactionId: target.id, eventKey: target.eventKey };
}

function ride(travel: TrainTravelSession, game: Game, destinationId: string): TravelResult {
  expect(travel.begin(gateEvent(game))).toBe(true);
  expect(travel.state).toMatchObject({ kind: 'ride', step: 'confirm', destination: { id: destinationId } });
  expect(travel.confirm()).toMatchObject({ kind: 'ride', ride: { destinationId } });
  expect(travel.isRiding).toBe(true);
  return travel.commitArrival();
}

describe('train travel session', () => {
  it('rides with a valid ticket, restores the destination and appearance from a real save, and returns', () => {
    const { world, game, travel } = setup();
    game.setAppearance({ ...game.appearance, hairColor: 'black', outfitColor: 'red' });
    const appearance = { ...game.appearance }, stage = world.variant.stage;
    expect(travel.begin(gateEvent(game))).toBe(true);
    expect(travel.commitArrival()).toEqual({ ok: false, reason: 'not-riding' });
    travel.cancel();
    expect(game.assets.addItem(outbound.itemId, 1)).toEqual({ ok: true });
    expect(ride(travel, game, destination.stationId)).toEqual({ ok: true, originId: origin.stationId, destinationId: destination.stationId });
    expect(game.player).toEqual(positionAt(destination.outside));
    expect(game.appearance).toEqual(appearance);
    expect(world.variant.stage).toBe(stage);

    const restored = new Game(world, { save: game.serialize() });
    expect(restored.player).toEqual(positionAt(destination.outside));
    expect(restored.appearance).toEqual(appearance);
    restored.player = positionAt(destination.front);
    expect(restored.assets.addItem(inbound.itemId, 1)).toEqual({ ok: true });
    const returning = new TrainTravelSession(restored, TRAIN_NETWORK);
    expect(ride(returning, restored, origin.stationId)).toEqual({ ok: true, originId: destination.stationId, destinationId: origin.stationId });
    expect(restored.player).toEqual(positionAt(origin.outside));
    expect(new Game(world, { save: restored.serialize() }).appearance).toEqual(appearance);
  });

  it('opens only for the gate itself, from the permitted tile and direction, and never during a dialog', () => {
    const { game, travel } = setup(), event = gateEvent(game), initial = { ...game.player };
    expect(travel.begin({ ...event, type: 'area-enter', areaId: game.player.areaId })).toBe(false);
    expect(travel.begin({ type: 'interact', areaId: game.player.areaId, interactionId: 'wrong', eventKey: event.type === 'interact' ? event.eventKey : '' })).toBe(false);
    game.player = { ...initial, ...feetAtTile(origin.front.x + 2, origin.front.y) };
    expect(travel.begin(event)).toBe(false);
    game.player = { ...initial, facing: 'left' };
    expect(travel.begin(event)).toBe(false);
    game.player = initial;
    game.dialog = { speaker: 'test', lines: ['test'], index: 0 };
    expect(travel.begin(event)).toBe(false);
    expect(game.player).toEqual(initial);
  });

  it('rechecks the gate position at confirmation and never consumes a ticket from a stale position', () => {
    const { game, travel } = setup();
    expect(game.assets.addItem(outbound.itemId, 1).ok).toBe(true);
    expect(travel.begin(gateEvent(game))).toBe(true);
    game.player = { ...game.player, ...feetAtTile(origin.front.x + 2, origin.front.y) };
    const moved = { ...game.player };
    expect(travel.confirm()).toBeNull();
    expect(travel.commitArrival()).toEqual({ ok: false, reason: 'not-riding' });
    expect(game.player).toEqual(moved);
    expect(game.assets.quantity(outbound.itemId)).toBe(1);
    expect(travel.isOpen).toBe(false);
  });

  it('refuses a missing, blocked or auto-portal arrival without consuming a ticket or changing the player', () => {
    for (const problem of ['missing', 'solid', 'portal'] as const) {
      const { world, game, travel } = setup(), before = { ...game.player };
      const arrival = destination.outside, target = world.areas.get(arrival.areaId)!;
      const index = arrival.y * target.width + arrival.x;
      if (problem === 'missing') world.areas.delete(arrival.areaId);
      if (problem === 'solid') target.solid[index] = 1;
      if (problem === 'portal') target.portalAt.set(index, { id: 'bad', from: arrival, to: origin.outside });
      expect(game.assets.addItem(outbound.itemId, 1).ok).toBe(true);
      expect(travel.begin(gateEvent(game))).toBe(true);
      expect(travel.confirm()).toBeNull();
      expect(travel.state).toMatchObject({ step: 'notice', message: 'いまはこの駅へ行けません。' });
      expect(game.player).toEqual(before);
      expect(game.assets.quantity(outbound.itemId)).toBe(1);
    }
  });

  it('uses the shared arrival hook only after validation and restores the ticket if it rejects the transition', () => {
    const calls: string[] = [];
    let allowed = false;
    const { game, travel } = setup(point => {
      calls.push(point.areaId);
      if (!allowed) return false;
      game.player = positionAt(point);
      return true;
    });
    expect(game.assets.addItem(outbound.itemId, 1).ok).toBe(true);
    const before = { ...game.player };
    expect(ride(travel, game, destination.stationId)).toEqual({ ok: false, reason: 'destination-unavailable' });
    expect(game.player).toEqual(before);
    expect(game.assets.quantity(outbound.itemId)).toBe(1);
    allowed = true;
    expect(ride(travel, game, destination.stationId)).toEqual({ ok: true, originId: origin.stationId, destinationId: destination.stationId });
    expect(game.player).toEqual(positionAt(destination.outside));
    expect(calls).toEqual([destination.outside.areaId, destination.outside.areaId]);
    expect(pxToTile(game.player.x)).toBe(destination.outside.x);
    expect(game.assets.quantity(outbound.itemId)).toBe(0);
  });
});
