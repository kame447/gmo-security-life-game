export interface StationFare {
  readonly originId: string;
  readonly destinationId: string;
  readonly itemId: string;
  readonly priceYen: number;
}

export const TICKET_STATION_NAMES: Readonly<Record<string, string>> = {
  station: '本町駅',
  'station-neighbor': '隣町駅',
};

const PROTOTYPE_FARE_YEN = 200;

/** Fare and inventory identity for each one-way journey. Item IDs are persisted. */
export const STATION_FARES: readonly StationFare[] = [
  { originId: 'station', destinationId: 'station-neighbor', itemId: 'ticket-main-to-neighbor', priceYen: PROTOTYPE_FARE_YEN },
  { originId: 'station-neighbor', destinationId: 'station', itemId: 'ticket-neighbor-to-main', priceYen: PROTOTYPE_FARE_YEN },
];

export function stationFare(originId: string, destinationId: string): StationFare | undefined {
  return STATION_FARES.find(fare => fare.originId === originId && fare.destinationId === destinationId);
}
