/**
 * マップのデータ契約。描画（render/）から独立し、Node 上のテストでも読める。
 * ID は英小文字 kebab-case。表示名（name）とは別に持つ。
 */
import type { Facing } from './coords';

export type AreaKind = 'outdoor' | 'indoor';

/** 年代区分。今回データを用意したのは childhood のみ。 */
export type AgeStage = 'childhood' | 'student' | 'adult' | 'middle' | 'senior';

export type FacilityInterior = 'full' | 'interaction' | 'background';
export type FacilityState = 'open' | 'closed';
export type FacilityKind = 'home' | 'school' | 'university' | 'office' | 'gym' | 'station' | 'park' | 'greengrocer' | 'bookstore' | 'candy' | 'konbini' | 'bakery' | 'cafe' | 'pharmacy';

export interface FacilityDef {
  id: string;
  name: string;
  areaId: string;
  interior: FacilityInterior;
  state: FacilityState;
  /** Semantic map symbol. Optional for existing editor documents without map metadata. */
  kind?: FacilityKind;
}

/** 街区（エリア内の区画）。HUD の現在地表示と将来のチャンク分割単位に使う。 */
export interface DistrictDef {
  id: string;
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * 建物・木・家具などの配置物。x,y,w,h は保存する配置矩形（タイル単位）。
 * 建物は上部が裏の地面に重なるため、接地・衝突範囲を objectGroundFootprint で求める。
 * 木・家具などは従来どおり矩形全体が足元。見た目は kind/style で決まる。
 */
export interface ObjectDef {
  id?: string;
  kind: string;
  x: number;
  y: number;
  w: number;
  h: number;
  solid: boolean;
  style?: string;
  /** decal は地面の直後に描き、前後関係の並べ替えに参加しない。 */
  layer?: 'decal' | 'sorted';
  facilityId?: string;
  /** Furniture front (default down), or a goal's open side (default along its short ground axis). */
  facing?: Facing;
  /** Explicitly opt into catalog artwork. Legacy kind alone never selects it. */
  catalogId?: string;
}

export interface PortalDef {
  id: string;
  /** 判定タイル（w で横幅を広げられる）。 */
  from: { x: number; y: number; w?: number };
  to: { areaId: string; x: number; y: number; facing: Facing };
  facilityId?: string;
}

export type InteractionKind = 'npc' | 'object' | 'sign';

export interface InteractionDef {
  id: string;
  kind: InteractionKind;
  name: string;
  x: number;
  y: number;
  w?: number;
  h?: number;
  /** NPC の見た目。object/sign は配置物側が描くので省略できる。 */
  sprite?: string;
  facing?: Facing;
  solid: boolean;
  /** イベント管理へ渡す識別子。条件評価はここでは行わない。 */
  eventKey: string;
  /** イベント管理が何も返さないときの既定の会話。 */
  lines: string[];
}

export interface AreaSurfaces {
  /** A cell n selects palette[n-1]; zero keeps the existing ground artwork. */
  palette: string[];
  /** One entry per ground cell, in row order. */
  cells: Uint8Array;
}

export interface AreaDef {
  id: string;
  name: string;
  kind: AreaKind;
  width: number;
  height: number;
  /** 地面タイルID（world/tiles.ts の T）。長さ width*height。 */
  ground: Uint8Array;
  objects: ObjectDef[];
  portals: PortalDef[];
  interactions: InteractionDef[];
  districts?: DistrictDef[];
  surfaces?: AreaSurfaces;
}

/** 年代差分。基底マップは変えず、施設状態・出入口・NPC の有効／追加だけを差し替える。 */
export interface VariantDef {
  id: string;
  stage: AgeStage;
  facilityStates?: Record<string, FacilityState>;
  disabledPortals?: string[];
  disabledInteractions?: string[];
  extraInteractions?: Record<string, InteractionDef[]>;
  /** 屋外の端に着いたときに表示する一言。年代ごとの文言をUIに直書きしない。 */
  edgeMessage?: string;
}

export interface SpawnPoint {
  areaId: string;
  x: number;
  y: number;
  facing: Facing;
}

/** マップ探索からイベント管理へ渡す通知。 */
export type MapEvent =
  | { type: 'interact'; areaId: string; interactionId: string; eventKey: string }
  | { type: 'portal'; portalId: string; fromAreaId: string; toAreaId: string; facilityId?: string }
  | { type: 'area-enter'; areaId: string }
  | { type: 'edge'; areaId: string; side: Facing }
  /** 進行上まだ使えない出入口に当たった（例：序章で母親と話す前の玄関）。応答の台詞を会話として表示する。 */
  | { type: 'portal-blocked'; areaId: string; portalId: string };

/** イベント管理側が実装する受け口。会話を差し替えたいときは lines を返す。 */
export interface MapEventSink {
  onMapEvent(e: MapEvent): import('../events/dialog').DialogReply | void;
}
