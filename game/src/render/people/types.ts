import type { PlayerAppearance } from '../../core/appearance';
import type { ViewHeading } from '../../core/projection';
import type { Sprite } from '../sprites';
import type { Palette } from '../player-sprite';

export const PERSON_ACTIONS = ['idle', 'walk', 'run', 'ride', 'seated', 'reading', 'dog-walk'] as const;
export type PersonAction = typeof PERSON_ACTIONS[number];
export const PERSON_FRAME_COUNTS: Readonly<Record<PersonAction, number>> = {
  idle: 1, walk: 4, run: 4, ride: 4, seated: 1, reading: 2, 'dog-walk': 4,
};
export const PERSON_HEADINGS: readonly ViewHeading[] = ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw'];

export interface PersonPose {
  readonly heading: ViewHeading;
  readonly action: PersonAction;
  readonly frame: number;
  /** A scene-only upper-body pose; the usual movement / seated frames are unchanged. */
  readonly gesture?: 'trumpet' | 'clarinet' | 'paint' | 'shoot' | 'write';
  readonly stage?: string;
  /** Persistent person / placement identity, not a random palette seed. */
  readonly actorId?: string;
  readonly areaId?: string;
  /** The chair's seat relative to feetAtTile, in unprojected world pixels. */
  readonly seat?: { readonly offsetX: number; readonly offsetY: number; readonly height: number };
}

export interface PixelPoint { x: number; y: number }
export interface PersonAnchors {
  feet: PixelPoint;
  hip: PixelPoint;
  leftHand: PixelPoint;
  rightHand: PixelPoint;
  leashHand: PixelPoint;
  head: PixelPoint;
  mouth?: PixelPoint;
  /** Instrument mouthpiece, brush / pencil grip or the centre of the held basketball. */
  prop?: PixelPoint;
  leftFoot?: PixelPoint;
  rightFoot?: PixelPoint;
  handlebar?: { left: PixelPoint; right: PixelPoint };
  pedals?: { left: PixelPoint; right: PixelPoint };
  collar?: PixelPoint;
}
export interface PersonSprite extends Sprite {
  /** All anchors are relative to the same projected world foot point as ox / oy. */
  readonly anchors: PersonAnchors;
  readonly identity: string;
  readonly action: PersonAction;
  readonly frame: number;
  /**
   * 同じ大きさを `FINE_PERSON_SCALE` 倍の細かい点で描いた絵（canvas と同じ範囲）。町の画面の描画は、
   * あればこちらを canvas の大きさに縮めて描く（拡大して表示するので細かい点が見える）。
   */
  readonly fine?: HTMLCanvasElement;
}

/** 人物を町より細かいドットで描く倍率（2026-12-08 のテストプレイの指摘：人物が粗い）。 */
export const FINE_PERSON_SCALE = 2;

export type HairStyle = 'crop' | 'part' | 'swept' | 'spiky' | 'wave' | 'bob' | 'long' | 'tied' | 'bun' | 'ponytail';
export type FaceShape = 'round' | 'oval' | 'square' | 'angular';
export type BodyBuild = 'petite' | 'slim' | 'regular' | 'broad' | 'tall' | 'stooped';
export type EyeStyle = 'open' | 'wide' | 'calm' | 'narrow';
export type Garment = 'jacket' | 'shirt' | 'overalls' | 'uniform' | 'blazer' | 'suit' | 'apron' | 'vest' | 'cardigan' | 'coat' | 'service';
export type Accessory = 'round-glasses' | 'square-glasses' | 'satchel' | 'tote' | 'watch' | 'ribbon' | 'cap' | 'badge' | 'necklace' | 'cane' | 'lanyard' | 'scarf' | 'earrings' | 'hairpin';

export interface PersonProfile {
  readonly identity: string;
  /** Original authored avatar artwork, independent of the articulated pose. */
  readonly legacyAvatar?: { readonly appearance: PlayerAppearance; readonly stage?: string };
  /** Existing named character head artwork (not a shared generic NPC face). */
  readonly legacyNpcHead?: { readonly spriteId: string; readonly cap: boolean };
  readonly label: string;
  readonly age: 'child' | 'teen' | 'adult' | 'senior';
  readonly hair: HairStyle;
  readonly part: -1 | 1;
  readonly face: FaceShape;
  readonly eyes: EyeStyle;
  readonly build: BodyBuild;
  readonly garment: Garment;
  readonly bottom: 'pants' | 'shorts' | 'skirt' | 'long-skirt';
  readonly accessories: readonly Accessory[];
  readonly colors: Palette;
  /** A hand-authored feature: cheek mole, fringe opening or a stitched cuff. */
  readonly detail: 0 | 1 | 2 | 3;
}
