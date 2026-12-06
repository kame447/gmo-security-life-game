import { expect, it } from 'vitest';
import { pxToTile, type Facing } from '../src/core/coords';
import type { MapEventSink } from '../src/core/types';
import { Game } from '../src/session/game';
import { TRAIN_NETWORK } from '../src/travel/network';
import { TrainTravelSession } from '../src/travel/session';
import { buildWorld, findPath, getStationFlow, LANDMARKS, STATION_ACCESS } from '../src/world';
import { toRuntime } from '../src/world/runtime';
import { createNeighborStation, createNeighborTown, NEIGHBOR_FACILITIES, NEIGHBOR_STATION_ACCESS } from '../src/world/towns/neighbor';
import { NEIGHBOR_PLAN } from '../src/world/towns/neighbor-plan';
import { giveStationTicket } from './station-ticket-test-helpers';

const feetTile = (game: Game) => ({ x: pxToTile(game.player.x), y: pxToTile(game.player.y - 4) });

/** Follow the actual collision/portal code one tile at a time; no position teleport during walking. */
function walk(game: Game, target: { x: number; y: number }): void {
  const areaId = game.player.areaId, route = findPath(game.area, feetTile(game), target);
  expect(route, `path to ${JSON.stringify(target)}`).not.toBeNull();
  for (let i = 1; i < route!.length; i++) {
    const previous = route![i - 1], next = route![i];
    const dir: Facing = next.x > previous.x ? 'right' : next.x < previous.x ? 'left' : next.y > previous.y ? 'down' : 'up';
    game.update(16 / 128, { dir, run: true });
    if (game.player.areaId !== areaId) return;
    expect(feetTile(game)).toEqual(next);
  }
}

it('walks from home to the real station, takes both trains and walks back after a save', () => {
  const world = buildWorld();
  for (const facility of NEIGHBOR_FACILITIES) world.facilities.set(facility.id, { ...facility });
  // The normal factory registration is still owned by the shared wiring branch.
  for (const area of [createNeighborTown(), createNeighborStation()]) world.areas.set(area.id, toRuntime(area));
  let travel: TrainTravelSession | undefined;
  const sink: MapEventSink = { onMapEvent: event => travel?.begin(event) ? { lines: [] } : undefined };
  let game = new Game(world, { sink });
  travel = new TrainTravelSession(game, TRAIN_NETWORK);
  game.setAppearance({ ...game.appearance, hairColor: 'black', outfitColor: 'red' });
  const appearance = { ...game.appearance }, age = world.variant.stage;
  const outboundTicket = giveStationTicket(game, STATION_ACCESS.stationId, NEIGHBOR_STATION_ACCESS.stationId);
  const returnTicket = giveStationTicket(game, NEIGHBOR_STATION_ACCESS.stationId, STATION_ACCESS.stationId);
  const money = game.assets.moneyYen;

  walk(game, LANDMARKS.stationFront);
  walk(game, STATION_ACCESS.outdoorEntrance);
  expect(game.player.areaId).toBe(STATION_ACCESS.areaId);
  // 改札で往路の切符を使い、復路の切符は保存をまたいで持ち越す。
  const flow = getStationFlow(STATION_ACCESS.stationId), neighborFlow = getStationFlow(NEIGHBOR_STATION_ACCESS.stationId);
  walk(game, { x: flow.gate.tile.x, y: flow.gate.tile.y + 1 });
  game.update(1 / 120, { dir: 'up', run: false });
  expect(game.facingInteraction()?.id).toBe('station-ticket');
  game.action();
  expect(travel.isOpen).toBe(true);
  expect(travel.state).toMatchObject({ step: 'confirm', kind: 'ride', destination: { id: NEIGHBOR_STATION_ACCESS.stationId } });
  expect(travel.confirm()).toMatchObject({ kind: 'ride', ride: { direction: 'down' } });
  expect(game.assets.quantity(outboundTicket)).toBe(0);
  expect(game.player.areaId).toBe(STATION_ACCESS.areaId);
  expect(travel.commitArrival()).toMatchObject({ ok: true });
  expect(game.player.areaId).toBe(NEIGHBOR_STATION_ACCESS.arrival.areaId);

  // 到着の位置は、降車後に自動で出た改札の外。そのまま駅の出口へ向かえる。
  expect(feetTile(game)).toEqual({ x: neighborFlow.gate.outside.x, y: neighborFlow.gate.outside.y });
  walk(game, world.areas.get(NEIGHBOR_STATION_ACCESS.boarding.areaId)!.def.portals[0].from);
  expect(game.player.areaId).toBe('town-neighbor');
  walk(game, NEIGHBOR_PLAN.landmarks.riverPark);
  const saved = game.serialize();
  game = new Game(world, { save: saved, sink });
  travel = new TrainTravelSession(game, TRAIN_NETWORK);
  expect(game.serialize()).toEqual(saved);
  expect(game.assets.quantity(returnTicket)).toBe(1);
  walk(game, world.areas.get('town-neighbor')!.def.portals.find(p => p.id === 'neighbor-station-enter')!.from);
  expect(game.player.areaId).toBe(NEIGHBOR_STATION_ACCESS.boarding.areaId);
  walk(game, { x: neighborFlow.gate.tile.x, y: neighborFlow.gate.tile.y + 1 });
  game.update(1 / 120, { dir: 'up', run: false });
  game.action();
  expect(travel.state).toMatchObject({ step: 'confirm', kind: 'ride', destination: { id: STATION_ACCESS.stationId } });
  expect(travel.confirm()).toMatchObject({ kind: 'ride', ride: { direction: 'up' } });
  expect(game.assets.quantity(returnTicket)).toBe(0);
  expect(travel.commitArrival()).toMatchObject({ ok: true });
  expect(game.player.areaId).toBe(STATION_ACCESS.areaId);
  expect(feetTile(game)).toEqual({ x: flow.gate.outside.x, y: flow.gate.outside.y });
  walk(game, { x: 17, y: 17 });
  expect(game.player.areaId).toBe('town-main');
  expect(game.appearance).toEqual(appearance);
  expect(game.assets.moneyYen).toBe(money);
  expect(game.assets.snapshot().items).toEqual([]);
  expect(world.variant.stage).toBe(age);
  expect(new Game(world, { save: game.serialize() }).serialize()).toEqual(game.serialize());
});
