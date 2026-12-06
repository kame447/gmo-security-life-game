import type { ObjectDef } from './types.ts';

export type ObjectRect = Pick<ObjectDef, 'x' | 'y' | 'w' | 'h'>;
type PlacedObject = ObjectRect & Pick<ObjectDef, 'kind'>;

const BUILDING_KINDS = new Set(['house', 'apartment', 'shop', 'school', 'gym', 'station', 'university', 'office']);

/** Building artwork rises above its base; furniture and garden props keep their existing footprint. */
export function isExteriorBuilding(object: Pick<ObjectDef, 'kind'>): boolean {
  return BUILDING_KINDS.has(object.kind);
}

/** The serialized rectangle stays fixed, including its front door along the south edge. */
export function objectGroundFootprint(object: PlacedObject): ObjectRect {
  const depth = isExteriorBuilding(object) ? Math.min(object.h, Math.max(2, Math.ceil(object.h / 2))) : object.h;
  return { x: object.x, y: object.y + object.h - depth, w: object.w, h: depth };
}

/** Ground behind the building, visually covered by the upper walls and roof. */
export function buildingRearGround(object: PlacedObject): ObjectRect | undefined {
  if (!isExteriorBuilding(object)) return;
  const footprint = objectGroundFootprint(object), height = footprint.y - object.y;
  return height > 0 ? { x: object.x, y: object.y, w: object.w, h: height } : undefined;
}
