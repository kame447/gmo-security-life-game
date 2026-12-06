import { DIR, type Facing } from '../core/coords.ts';
import type { AreaDef, DistrictDef, FacilityDef, InteractionDef, ObjectDef, PortalDef, SpawnPoint, VariantDef } from '../core/types.ts';
import { objectGroundFootprint } from '../core/object-geometry.ts';
import { T, isSolidGround } from './tiles.ts';

/** 年代差分を適用し、衝突・出入口・調査対象をタイル索引にした実行時のエリア。 */
export interface AreaRuntime {
  def: AreaDef;
  width: number;
  height: number;
  ground: Uint8Array;
  solid: Uint8Array;
  portalAt: Map<number, PortalDef>;
  interactionAt: Map<number, InteractionDef>;
  objects: ObjectDef[];
  interactions: InteractionDef[];
}

export interface World {
  areas: Map<string, AreaRuntime>;
  facilities: Map<string, FacilityDef>;
  start: SpawnPoint;
  variant: VariantDef;
}

export type Point = { x: number; y: number };
type TileRect = { x: number; y: number; w?: number; h?: number };

export const inside = (a: { width: number; height: number }, x: number, y: number): boolean =>
  Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < a.width && y < a.height;

export const neighbors = (p: Point): Point[] => [
  { x: p.x, y: p.y - 1 }, { x: p.x + 1, y: p.y }, { x: p.x, y: p.y + 1 }, { x: p.x - 1, y: p.y },
];

export function isSolidTile(area: AreaRuntime, tx: number, ty: number): boolean {
  return !inside(area, tx, ty) || area.solid[ty * area.width + tx] !== 0;
}

type AreaPoint = Point & { areaId: string };

/** Check every indoor arrival independently; another doorway must not conceal a trapped entry. */
export function trappedIndoorArrivals(world: World, links: readonly { from: AreaPoint; to: AreaPoint }[] = []): PortalDef[] {
  const arrivals = new Map<string, PortalDef[]>();
  for (const source of world.areas.values()) for (const portal of source.def.portals) {
    if (world.areas.get(portal.to.areaId)?.def.kind !== 'indoor') continue;
    const incoming = arrivals.get(portal.to.areaId) ?? [];
    incoming.push(portal); arrivals.set(portal.to.areaId, incoming);
  }
  const trapped: PortalDef[] = [];
  for (const [areaId, incoming] of arrivals) {
    const area = world.areas.get(areaId)!;
    const canExit = new Uint8Array(area.width * area.height), queue: number[] = [];
    const visit = (x: number, y: number) => {
      if (isSolidTile(area, x, y)) return;
      const index = y * area.width + x;
      if (canExit[index]) return;
      canExit[index] = 1; queue.push(index);
    };
    // Flood backwards from exits once per room. Portals terminate a walking route.
    for (const index of area.portalAt.keys()) visit(index % area.width, Math.floor(index / area.width));
    const predecessors = new Map<number, AreaPoint[]>();
    for (const link of links) {
      if (link.from.areaId !== areaId || area.portalAt.has(link.from.y * area.width + link.from.x)) continue;
      if (link.to.areaId !== areaId) { visit(link.from.x, link.from.y); continue; }
      const index = link.to.y * area.width + link.to.x;
      const sources = predecessors.get(index) ?? [];
      sources.push(link.from); predecessors.set(index, sources);
    }
    for (let head = 0; head < queue.length; head++) {
      const index = queue[head], x = index % area.width, y = Math.floor(index / area.width);
      visit(x - 1, y); visit(x + 1, y); visit(x, y - 1); visit(x, y + 1);
      for (const from of predecessors.get(index) ?? []) visit(from.x, from.y);
    }
    for (const portal of incoming) {
      if (!canExit[portal.to.y * area.width + portal.to.x]) trapped.push(portal);
    }
  }
  return trapped;
}

export function districtAt(area: AreaRuntime, tx: number, ty: number): DistrictDef | undefined {
  return area.def.districts?.find(d => tx >= d.x && ty >= d.y && tx < d.x + d.w && ty < d.y + d.h);
}

/** 差分適用済みの定義から、衝突レイヤーと出入口・調査対象のタイル索引を組み立てる。 */
export function toRuntime(def: AreaDef): AreaRuntime {
  const a: AreaRuntime = {
    def, width: def.width, height: def.height, ground: def.ground,
    solid: Uint8Array.from(def.ground, t => isSolidGround(t) ? 1 : 0),
    portalAt: new Map(), interactionAt: new Map(), objects: def.objects, interactions: def.interactions,
  };
  const occupy = (o: TileRect, fn: (index: number) => void) => {
    for (let dy = 0; dy < (o.h ?? 1); dy++) {
      for (let dx = 0; dx < (o.w ?? 1); dx++) {
        if (inside(a, o.x + dx, o.y + dy)) fn((o.y + dy) * a.width + o.x + dx);
      }
    }
  };
  for (const o of a.objects) if (o.solid) occupy(objectGroundFootprint(o), i => { a.solid[i] = 1; });
  for (const o of a.interactions) occupy(o, i => { a.interactionAt.set(i, o); if (o.solid) a.solid[i] = 1; });
  // Carve active doors last. A disabled door retains its building/wall collision.
  for (const p of def.portals) occupy(p.from, i => { a.portalAt.set(i, p); a.solid[i] = 0; });
  return a;
}

const coversTile = (rect: { x: number; y: number; w: number; h: number }, tx: number, ty: number): boolean =>
  tx >= rect.x && ty >= rect.y && tx < rect.x + rect.w && ty < rect.y + rect.h;

/** Whether (tx, ty) is solely a solid shop counter (not a wall, portal, or other solid obstacle). */
function isShopCounterTile(area: AreaRuntime, tx: number, ty: number): boolean {
  const index = ty * area.width + tx;
  if (!area.solid[index] || area.portalAt.has(index)) return false;
  // Hand-built AreaRuntime test fixtures may leave ground zeroed as T.VOID.
  if (area.ground[index] !== T.VOID && isSolidGround(area.ground[index])) return false;
  let hasCounter = false;
  for (const object of area.objects) {
    if (!object.solid || !coversTile(objectGroundFootprint(object), tx, ty)) continue;
    if (object.kind !== 'counter' && !object.kind.endsWith('-counter')) return false;
    hasCounter = true;
  }
  return hasCounter;
}

export function interactionFacing(area: AreaRuntime, fx: number, fy: number, facing: Facing): InteractionDef | undefined {
  const { dx, dy } = DIR[facing];
  const tx = fx + dx, ty = fy + dy;
  if (!inside(area, tx, ty)) return undefined;
  const direct = area.interactionAt.get(ty * area.width + tx);
  if (direct) return direct;
  if (!isShopCounterTile(area, tx, ty)) return undefined;
  const tx2 = tx + dx, ty2 = ty + dy;
  if (!inside(area, tx2, ty2)) return undefined;
  const across = area.interactionAt.get(ty2 * area.width + tx2);
  return across?.kind === 'npc' ? across : undefined;
}

/** Validate reachable standing tiles with the same facing rules as the player. */
export function isAccessible(a: AreaRuntime, interaction: InteractionDef, seen: ReadonlySet<number>): boolean {
  const distances = interaction.kind === 'npc' ? [1, 2] : [1];
  for (let dy = 0; dy < (interaction.h ?? 1); dy++) {
    for (let dx = 0; dx < (interaction.w ?? 1); dx++) {
      for (const facing of Object.keys(DIR) as Facing[]) {
        const dir = DIR[facing];
        for (const distance of distances) {
          const x = interaction.x + dx - dir.dx * distance, y = interaction.y + dy - dir.dy * distance;
          const tile = y * a.width + x;
          if (inside(a, x, y) && seen.has(tile) && !a.portalAt.has(tile) &&
              interactionFacing(a, x, y, facing)?.id === interaction.id) return true;
        }
      }
    }
  }
  return false;
}
