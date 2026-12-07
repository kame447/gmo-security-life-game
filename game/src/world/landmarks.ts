import type { SpawnPoint } from '../core/types';
import { getStationFlow } from './station-flow';

/** The station sits between the shopping street and the southern neighborhood. */
export const MAIN_STATION_LAYOUT = {
  townHeight: 96,
  trackY: 60,
  trackRows: 2,
  building: { x: 62, y: 62, w: 12, h: 6 },
  entrance: { x: 68, y: 67 },
  front: { x: 68, y: 68 },
} as const;

/**
 * 屋外 `town-main` の目印となるタイル座標。
 * 出入口の戻り先・開始地点・テストの基準点で共有し、同じ座標を複数箇所に直書きしない。
 */
export const LANDMARKS = {
  homeFront: { x: 35, y: 32 }, schoolGate: { x: 101, y: 36 },
  schoolDoorFront: { x: 103, y: 20 }, stationFront: MAIN_STATION_LAYOUT.front,
  parkPlaza: { x: 98, y: 70 }, shoppingStreet: { x: 47, y: 53 },
  konbiniDoorFront: { x: 46, y: 73 },
};

/** 新規開始・「じたくへ」で戻る位置（ストーリーでは homePoint を使う）。 */
export const START: SpawnPoint = { areaId: 'town-main', ...LANDMARKS.homeFront, facing: 'down' };

/** #35/#36 shared station access. boarding・arrival・interaction は下りのホーム（従来の単一ののりば相当）。詳細は station-flow.ts。 */
const MAIN_GATE = getStationFlow('station').gate;
export const STATION_ACCESS = {
  stationId: 'station',
  areaId: 'station-main-interior',
  entrancePortalId: 'station-enter',
  exitPortalId: 'station-exit',
  outdoorEntrance: MAIN_STATION_LAYOUT.entrance,
  entry: { areaId: 'station-main-interior', x: 17, y: 16, facing: 'up' },
  // 乗車の操作は改札の南側で行う。
  boarding: { areaId: MAIN_GATE.areaId, ...MAIN_GATE.front },
  // 到着後に操作を戻す位置 = 改札の外。
  arrival: { areaId: 'station-main-interior', ...getStationFlow('station').gate.outside },
  interaction: { id: MAIN_GATE.interactionId, ...MAIN_GATE.tile, eventKey: MAIN_GATE.eventKey },
} as const;
