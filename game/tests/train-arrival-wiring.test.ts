import { describe, expect, it } from 'vitest';
import type { MapEvent } from '../src/core/types';
import { positionAt } from '../src/map/explorer';
import { Game } from '../src/session/game';
import type { SaveData } from '../src/state/save';
import { TRAIN_NETWORK } from '../src/travel/network';
import { TrainTravelSession } from '../src/travel/session';
import { outsideOf } from '../src/travel/stations';
import { buildWorld, getStationFlow, STATION_ACCESS } from '../src/world';
import { NEIGHBOR_STATION_ACCESS } from '../src/world/towns/neighbor';
import { giveStationTicket } from './station-ticket-test-helpers';

describe('train area-change integration', () => {
  it('changes position and emits one normal area-enter event while preserving appearance', () => {
    const game = new Game(buildWorld()), events: MapEvent[] = [];
    game.setAppearance({ ...game.appearance, hairColor: 'black' });
    const appearance = { ...game.appearance };
    game.on(event => events.push(event));
    const destination = { areaId: 'home-family-interior', x: 7, y: 10, facing: 'up' } as const;
    expect(game.arriveByTrain(destination)).toBe(true);
    expect(game.player).toEqual(positionAt(destination));
    expect(game.appearance).toEqual(appearance);
    expect(events).toEqual([{ type: 'area-enter', areaId: destination.areaId }]);
  });

  it('rejects missing, blocked and portal destinations without changing position or emitting', () => {
    const world = buildWorld(), game = new Game(world), events: MapEvent[] = [], before = { ...game.player };
    game.on(event => events.push(event));
    for (const destination of [
      { areaId: 'missing', x: 1, y: 1, facing: 'up' as const },
      { areaId: 'home-family-interior', x: 0, y: 0, facing: 'up' as const },
      { areaId: 'home-family-interior', x: 7, y: 11, facing: 'down' as const },
    ]) expect(game.arriveByTrain(destination)).toBe(false);
    expect(game.player).toEqual(before);
    expect(events).toEqual([]);
  });

  it('routes actual boarding through ticket confirmation, saving exactly at the area notification', () => {
    const world = buildWorld(), initial = new Game(world).serialize(), stage = world.variant.stage;
    let travel: TrainTravelSession;
    const game = new Game(world, {
      save: { ...initial, ...positionAt({ areaId: STATION_ACCESS.areaId, x: 17, y: 11, facing: 'up' }) },
      sink: { onMapEvent: event => travel?.begin(event) ? { lines: [] } : undefined },
    });
    travel = new TrainTravelSession(game, TRAIN_NETWORK, destination => game.arriveByTrain(destination));
    game.setAppearance({ ...game.appearance, hairColor: 'black' });
    const withoutTicket = game.serialize();
    giveStationTicket(game, STATION_ACCESS.stationId, NEIGHBOR_STATION_ACCESS.stationId);
    const before = game.serialize(), events: MapEvent[] = [];
    let arrivalSave: SaveData | undefined;
    game.on(event => {
      if (event.type === 'area-enter') { events.push(event); arrivalSave = game.serialize(); }
    });

    // 改札で乗車確認を取り消しても、切符と位置は変わらない。
    game.action();
    expect(game.dialog).toBeNull();
    expect(travel.state).toMatchObject({ step: 'confirm', kind: 'ride' });
    expect(travel.back()).toBe(true);
    expect(travel.isOpen).toBe(false);
    expect(game.serialize()).toEqual(before);
    expect(events).toEqual([]);

    // 確認で切符を1枚使い、位置は到着時に1回だけ変わる。
    game.action();
    expect(travel.confirm()).toMatchObject({ kind: 'ride', ride: { destinationId: NEIGHBOR_STATION_ACCESS.stationId } });
    expect(travel.confirm()).toBeNull();
    expect(game.serialize()).toEqual(withoutTicket);
    expect(events).toEqual([]);
    expect(travel.commitArrival()).toMatchObject({ ok: true });
    expect(travel.commitArrival()).toEqual({ ok: false, reason: 'not-riding' });
    expect(game.player).toEqual(positionAt(outsideOf(getStationFlow(NEIGHBOR_STATION_ACCESS.stationId))));
    expect(events).toEqual([{ type: 'area-enter', areaId: NEIGHBOR_STATION_ACCESS.arrival.areaId }]);
    expect(new Game(world, { save: arrivalSave }).serialize()).toEqual(game.serialize());
    expect(arrivalSave?.assets).toEqual(withoutTicket.assets);
    expect(arrivalSave?.appearance).toEqual(before.appearance);
    expect(world.variant.stage).toBe(stage);
  });

  it('keeps an active conversation and position when an arrival is rejected', () => {
    const game = new Game(buildWorld()), events: MapEvent[] = [], before = game.serialize();
    game.dialog = { speaker: 'test', lines: ['test'], index: 0 };
    game.on(event => events.push(event));
    expect(game.arriveByTrain(STATION_ACCESS.arrival)).toBe(false);
    expect(game.serialize()).toEqual(before);
    expect(game.dialog?.speaker).toBe('test');
    expect(events).toEqual([]);
  });
});
