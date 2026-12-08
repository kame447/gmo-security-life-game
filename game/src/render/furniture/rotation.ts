import type { Facing } from '../../core/coords';
import type { ObjectDef } from '../../core/types';
import { effectiveObjectFacing, STORE_ROTATION_RULES } from '../stores/rotation';
import { furnitureById, furnitureVariant, nextFacing } from './catalog';

export const FOUR_DIRECTIONS: readonly Facing[] = Object.freeze(['down', 'left', 'up', 'right']);
export const WALL_ROTATION_REASON = '壁に掛ける物は奥の壁向きだけのため回せません';
export const UNKNOWN_ROTATION_REASON = 'この家具の回転用の絵は、まだカタログにありません';

export type ObjectPlacement = 'floor' | 'rug' | 'wall';

export interface RotationRule {
  readonly placement: ObjectPlacement;
  readonly directions: readonly Facing[];
  readonly reason: string;
}

const WALL_RULE: RotationRule = Object.freeze({
  placement: 'wall',
  directions: Object.freeze(['down'] as Facing[]),
  reason: WALL_ROTATION_REASON,
});

const RUG_RULE: RotationRule = Object.freeze({
  placement: 'rug',
  directions: Object.freeze(['down', 'left'] as Facing[]),
  reason: '',
});

const CUSHION_RULE: RotationRule = Object.freeze({
  placement: 'rug',
  directions: FOUR_DIRECTIONS,
  reason: '',
});

/** 階段は上下階の出入口と重なるため、向きを固定する。 */
const STAIRS_RULE: RotationRule = Object.freeze({
  placement: 'floor',
  directions: Object.freeze(['down'] as Facing[]),
  reason: '階段は出入口と重なるため回せません',
});

const SERVICE_WINDOW_RULE: RotationRule = Object.freeze({
  placement: 'floor',
  directions: Object.freeze(['down'] as Facing[]),
  reason: '接客口はお客側に向けて固定しています',
});

const FLOOR_RULE: RotationRule = Object.freeze({
  placement: 'floor',
  directions: FOUR_DIRECTIONS,
  reason: '',
});

const ORIENTED_WALL_RULE: RotationRule = Object.freeze({
  placement: 'wall',
  directions: FOUR_DIRECTIONS,
  reason: '',
});

/** Kind-keyed rotation contract shared with legacy rooms and upcoming store fixtures. */
export const LEGACY_ROTATION_RULES: ReadonlyMap<string, RotationRule> = new Map<string, RotationRule>([
  ['tdesk', FLOOR_RULE],
  ['sdesk', FLOOR_RULE],
  ['shelf', FLOOR_RULE],
  ['shopshelf', FLOOR_RULE],
  ['cooler', FLOOR_RULE],
  ['magazine', FLOOR_RULE],
  ['counter', FLOOR_RULE],
  ['counter-side-panel', SERVICE_WINDOW_RULE],
  ['ticket-window-counter', SERVICE_WINDOW_RULE],
  ['ticket-window-side', SERVICE_WINDOW_RULE],
  ['bench', FLOOR_RULE],
  ['bed', FLOOR_RULE],
  ['desk', FLOOR_RULE],
  ['lowtable', FLOOR_RULE],
  ['table', FLOOR_RULE],
  ['bookshelf', FLOOR_RULE],
  ['sofa', FLOOR_RULE],
  ['tv', FLOOR_RULE],
  ['kitchen', FLOOR_RULE],
  ['kitchen-sink', FLOOR_RULE],
  ['kitchen-stove', FLOOR_RULE],
  ['cabinet-low', FLOOR_RULE],
  ['fridge', FLOOR_RULE],
  ['toybox', FLOOR_RULE],
  ['plant', FLOOR_RULE],
  ['chair-wood', FLOOR_RULE],
  ['sofa-2seat', FLOOR_RULE],
  ['table-dining', FLOOR_RULE],
  ['table-low', FLOOR_RULE],
  ['desk-study', FLOOR_RULE],
  ['bed-single', FLOOR_RULE],
  ['bookshelf-tall', FLOOR_RULE],
  ['tv-stand', FLOOR_RULE],
  ['plant-tall', FLOOR_RULE],
  ['office-desk', FLOOR_RULE],
  ['lecture-desk', FLOOR_RULE],
  ['copier', FLOOR_RULE],
  ['facility-partition', FLOOR_RULE],
  ['facility-washbasin', FLOOR_RULE],
  ['facility-stock-rack', FLOOR_RULE],
  ['facility-door', FLOOR_RULE],
  ['konbini-gondola', FLOOR_RULE],
  ['service-prep', FLOOR_RULE],
  ['service-pass-counter', FLOOR_RULE],
  ['izakaya-table', FLOOR_RULE],
  ['izakaya-shoe-rack', FLOOR_RULE],
  ['station-notice', FLOOR_RULE],
  ['facility-service-bin', FLOOR_RULE],
  ['izakaya-tatami', RUG_RULE],
  ['izakaya-zabuton', CUSHION_RULE],
  ['campus-room-sign', WALL_RULE],
  ['campus-directory', FLOOR_RULE],
  ['campus-lectern', FLOOR_RULE],
  ['campus-library-desk', FLOOR_RULE],
  ['campus-study-desk', FLOOR_RULE],
  ['campus-computer-desk', FLOOR_RULE],
  ['campus-student-counter', FLOOR_RULE],
  ['campus-advice-table', FLOOR_RULE],
  ['campus-application-desk', FLOOR_RULE],
  ['campus-leaflet-rack', FLOOR_RULE],
  ['campus-seminar-table', FLOOR_RULE],
  ['campus-pinboard', FLOOR_RULE],
  ['campus-refreshment-counter', FLOOR_RULE],
  ['campus-club-lockers', FLOOR_RULE],
  ['campus-tool-cabinet', FLOOR_RULE],
  ['campus-project-bench', FLOOR_RULE],
  ['campus-science-bench', FLOOR_RULE],
  ['campus-art-table', FLOOR_RULE],
  ['campus-easel', FLOOR_RULE],
  ['campus-piano', FLOOR_RULE],
  ['campus-instrument-rack', FLOOR_RULE],
  ['campus-medical-bed', FLOOR_RULE],
  ['campus-privacy-screen', FLOOR_RULE],
  ['campus-ball-cart', FLOOR_RULE],
  ['campus-mat-stack', FLOOR_RULE],
  ['campus-music-stand', FLOOR_RULE],
  ['rug', RUG_RULE],
  ['rug-large', RUG_RULE],
  ['blackboard', ORIENTED_WALL_RULE],
  ['window', WALL_RULE],
  ['window-wall', WALL_RULE],
  ['school-label', WALL_RULE],
  ['school-door', ORIENTED_WALL_RULE],
  ['school-bulletin', WALL_RULE],
  ['school-toilet', FLOOR_RULE],
  ['school-court-line', WALL_RULE],
  ['whiteboard', WALL_RULE],
  ['screen', WALL_RULE],
  ['noticeboard', WALL_RULE],
  ['stairs', STAIRS_RULE],
]);

export const isSidewaysFacing = (facing?: Facing): boolean => facing === 'left' || facing === 'right';

export function uprightDimensions(object: Pick<ObjectDef, 'facing' | 'w' | 'h'>): { w: number; h: number } {
  return isSidewaysFacing(object.facing) ? { w: object.h, h: object.w } : { w: object.w, h: object.h };
}

export function rotatedDimensions(object: Pick<ObjectDef, 'facing' | 'w' | 'h'>, target: Facing): { w: number; h: number } {
  const base = uprightDimensions(object);
  return isSidewaysFacing(target) ? { w: base.h, h: base.w } : base;
}

const OFFICE_FIXED_KINDS = new Set([
  'office-lift-door', 'office-lift-exit', 'office-lift-panel', 'office-lift-mirror', 'office-lift-rail',
  'office-digital-directory', 'office-reception-counter', 'office-dining-counter', 'office-workstation',
  'office-chair', 'office-sofa', 'office-meeting-table', 'office-training-table', 'office-executive-desk',
  'office-cafeteria-table', 'office-partition', 'office-server', 'office-menu-screen', 'office-usb-drop',
]);
type RotationObject = Pick<ObjectDef, 'catalogId' | 'kind' | 'facing'>;

export function objectRotationRule(object: RotationObject): RotationRule | undefined {
  if (object.kind.startsWith('high-school-')) return {
    placement: ['high-school-teaching-board', 'high-school-project-display', 'high-school-directory'].includes(object.kind) ? 'wall' : 'floor',
    directions: [object.facing ?? 'down'], reason: '高校の設備は教室の壁・座席・通路に合わせた向きで固定しています',
  };
  if (['school-stage', 'school-stage-curtain', 'school-flowers', 'school-celebration-ribbon', 'school-ceremony-sign', 'school-ceremony-flag'].includes(object.kind)) return {
    placement: 'floor', directions: [object.facing ?? 'down'], reason: '式典の設備は通路と客席に合わせた向きで固定しています',
  };
  if (object.kind === 'station-ticket-machine') return {
    placement: 'floor', directions: [object.facing ?? 'down'], reason: '券売機は駅の利用動線に合わせた向きで固定しています',
  };
  if (OFFICE_FIXED_KINDS.has(object.kind)) return {
    placement: 'floor', directions: [object.facing ?? 'down'], reason: '会社の設備は座席・動線に合わせた向きで固定しています',
  };
  if (object.catalogId) {
    const entry = furnitureById(object.catalogId);
    if (!entry) return undefined;
    const directions = entry.variants.map(variant => variant.facing);
    if (entry.placement === 'wall') return { placement: 'wall', directions, reason: WALL_ROTATION_REASON };
    if (directions.length <= 1) return { placement: entry.placement, directions, reason: 'この家具は向きを変えられません' };
    return { placement: entry.placement, directions, reason: '' };
  }
  if (object.kind === 'window') return {
    placement: 'wall', directions: [object.facing ?? 'down'], reason: '窓は設置された壁に合わせた向きで固定しています',
  };
  if (object.kind === 'stairs') return { ...STAIRS_RULE, directions: [object.facing ?? 'down'] };
  return LEGACY_ROTATION_RULES.get(object.kind) ?? STORE_ROTATION_RULES.get(object.kind);
}

export function objectRotationReason(object: RotationObject): string {
  const rule = objectRotationRule(object);
  if (!rule) return UNKNOWN_ROTATION_REASON;
  return rule.directions.length <= 1 ? rule.reason : '';
}

export function objectRotationTargetReason(object: RotationObject, target: Facing): string {
  const rule = objectRotationRule(object);
  if (!rule) return UNKNOWN_ROTATION_REASON;
  if (rule.directions.length <= 1) return rule.reason;
  return rule.directions.includes(target) ? '' : (rule.reason || 'この家具は指定された向きに回せません');
}

/** UI restriction notice covering both non-rotatable items and partial-direction rules like Type B. */
export function objectRotationRestrictionReason(object: RotationObject): string {
  const fixedReason = objectRotationReason(object);
  if (fixedReason) return fixedReason;
  const rule = objectRotationRule(object);
  if (!rule || rule.directions.length <= 1 || !rule.reason) return '';
  const blocked = FOUR_DIRECTIONS.find(facing => !rule.directions.includes(facing));
  return blocked ? objectRotationTargetReason(object, blocked) : '';
}

export function canRotateObject(object: RotationObject): boolean {
  return objectRotationReason(object) === '';
}

export function rotatedObjectVariant(
  object: Pick<ObjectDef, 'catalogId' | 'kind' | 'facing' | 'style' | 'w' | 'h'>,
): { facing: Facing; w: number; h: number } {
  const rule = objectRotationRule(object);
  if (!rule) throw new Error(UNKNOWN_ROTATION_REASON);
  if (rule.directions.length <= 1) throw new Error(rule.reason);
  if (object.catalogId) {
    const facing = nextFacing(object.catalogId, object.facing);
    const variant = furnitureVariant(object.catalogId, facing)!;
    return { facing: variant.facing, w: variant.w, h: variant.h };
  }
  const current = effectiveObjectFacing(object);
  const index = rule.directions.indexOf(current);
  const facing = rule.directions[(index >= 0 ? index + 1 : 1) % rule.directions.length];
  return { facing, ...rotatedDimensions(object, facing) };
}
