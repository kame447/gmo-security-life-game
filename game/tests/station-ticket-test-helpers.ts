import { expect } from 'vitest';
import type { Game } from '../src/session/game';
import { stationFare } from '../src/travel/fares';

export function giveStationTicket(game: Game, originId: string, destinationId: string): string {
  const fare = stationFare(originId, destinationId);
  if (!fare) throw new Error(`Missing fare from ${originId} to ${destinationId}`);
  expect(game.assets.addItem(fare.itemId, 1)).toEqual({ ok: true });
  return fare.itemId;
}
