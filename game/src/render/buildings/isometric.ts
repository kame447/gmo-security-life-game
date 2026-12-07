import { TILE } from '../../core/coords';
import { objectGroundFootprint } from '../../core/object-geometry';
import { projectWorld } from '../../core/projection';
import type { ObjectDef } from '../../core/types';
import { makeCanvas, type C2D } from '../draw';
import { pixelLine, pixelPolygon } from '../isometric-raster';
import { registerProjectedSignText } from '../projected-sign-text';
import type { Sprite } from '../sprites';
import { buildingDesign, isResidentialDesign, type BuildingDesign } from './designs';
import { buildingElevationProfile, drawBuildingElevation, type DesignedFacadeHelpers } from './exteriors';
import type { ObliqueShell } from './oblique';

type Point = readonly [number, number];
type Vertex = readonly [number, number, number];
type Entrance = { readonly x: number; readonly width: number };
const EDGE = '#39464a';

export interface IsometricBuildingBounds {
  readonly width: number;
  readonly height: number;
  readonly ox: number;
  readonly oy: number;
  readonly frontage: number;
  readonly back: number;
  readonly front: number;
  readonly depth: number;
  readonly elevation: number;
}

/** Sprite offsets are relative to projectWorld(object.x * TILE, object.y * TILE). */
export function isometricBuildingBounds(object: ObjectDef): IsometricBuildingBounds {
  const foot = objectGroundFootprint(object);
  const frontage = object.w * TILE, back = (foot.y - object.y) * TILE;
  const front = (foot.y - object.y + foot.h) * TILE, depth = foot.h * TILE;
  // Twelve occupied storeys rise above the same lot; height must never enlarge collision.
  const elevation = object.kind === 'office' ? Math.max(object.h * TILE, 312) : object.h * TILE;
  return {
    width: frontage + depth + 5,
    height: elevation + (frontage + depth) / 2 + 6,
    ox: -front - 2,
    oy: back / 2 - elevation - 3,
    frontage, back, front, depth, elevation,
  };
}

function shade(color: string, factor: number): string {
  return `#${[1, 3, 5].map(start => Math.round(Math.min(255, Math.max(0,
    parseInt(color.slice(start, start + 2), 16) * factor))).toString(16).padStart(2, '0')).join('')}`;
}

function scene(c: C2D, bounds: IsometricBuildingBounds) {
  const project = ([u, v, z]: Vertex): { x: number; y: number } => {
    const point = projectWorld(u, v, z);
    return { x: Math.round(point.x - bounds.ox), y: Math.round(point.y - bounds.oy) };
  };
  const plane = (vertices: readonly Vertex[], color: string) => pixelPolygon(c, vertices.map(project), color);
  const line = (a: Vertex, b: Vertex, color: string) => pixelLine(c, project(a), project(b), color);
  return { project, plane, line };
}

/** Each native column is placed on the south wall; z stays vertical on screen. */
function facadeContext(c: C2D, bounds: IsometricBuildingBounds): C2D {
  const face = new Proxy(c, {
    get(target, key) {
      if (key === 'fillRect') return (x: number, y: number, w: number, h: number) => {
        const left = Math.round(x), top = Math.round(y), width = Math.round(w), height = Math.round(h);
        if (width <= 0 || height <= 0) return;
        for (let u = left; u < left + width; u++) {
          const point = projectWorld(u, bounds.front, bounds.elevation - top);
          target.fillRect(Math.round(point.x - bounds.ox), Math.round(point.y - bounds.oy), 1, height);
        }
      };
      const value = Reflect.get(target, key, target);
      return typeof value === 'function' ? value.bind(target) : value;
    },
    set(target, key, value) { return Reflect.set(target, key, value, target); },
  });
  registerProjectedSignText(face, c, (x, y) => {
    const point = projectWorld(x, bounds.front, bounds.elevation - y);
    return { x: point.x - bounds.ox, y: point.y - bounds.oy };
  });
  return face;
}

function sideWall(c: C2D, bounds: IsometricBuildingBounds, profile: ObliqueShell): void {
  const { plane, line } = scene(c, bounds);
  const { frontage: u, back, front, elevation, depth } = bounds, top = elevation - profile.eave;
  const wall = shade(profile.wall, 0.73), trim = shade(profile.wall, 0.58);
  plane([[u, back, 0], [u, front, 0], [u, front, top], [u, back, top]], wall);
  // The south face has its own full-sized, individually authored elevation.
  plane([[0, front, 0], [u, front, 0], [u, front, top], [0, front, top]], profile.wall);
  for (let z = 5; z < top; z += profile.material === 'timber' ? 6 : 8) {
    if (profile.material === 'plaster') break;
    line([u, back, z], [u, front, z], '#f2ddbd32');
    if (profile.material !== 'timber') for (let v = back + 4 + (Math.floor(z / 8) % 2) * 6; v < front - 2; v += 12) {
      line([u, v, z], [u, v, Math.max(0, z - 7)], '#f2ddbd32');
    }
  }
  const floorHeight = top / profile.floors;
  for (let floor = 0; floor < profile.floors; floor++) {
    const base = Math.round(floor * floorHeight), winH = Math.min(17, Math.floor(floorHeight - 12));
    if (floor) line([u, back, base], [u, front, base], trim);
    if (winH < 6) continue;
    const count = Math.max(1, Math.floor((depth - 12) / 23)), winW = Math.min(17, Math.floor((depth - 12) / count) - 6);
    for (let index = 0; index < count; index++) {
      const v = Math.round(back + 6 + (index + 0.5) * (depth - 12) / count - winW / 2);
      const z = base + Math.max(6, Math.floor((floorHeight - winH) / 2));
      plane([[u, v, z], [u, v + winW, z], [u, v + winW, z + winH], [u, v, z + winH]], '#3d5964');
      plane([[u, v + 1, z + 2], [u, v + winW - 1, z + 2], [u, v + winW - 1, z + winH - 2], [u, v + 1, z + winH - 2]], '#89b0bd');
      line([u, v, z], [u, v + winW, z], '#d2d5c2');
      line([u, v + winW / 2, z + 2], [u, v + winW / 2, z + winH - 2], '#c9ded8');
      line([u, v + 2, z + winH - 3], [u, v + winW - 2, z + winH - 3], '#d2e5dd');
    }
  }
  line([u, back, 0], [u, front, 0], EDGE);
  line([u, back, 0], [u, back, top], EDGE);
  line([u, front, 0], [u, front, top], '#eee5cd');
  line([0, front, 0], [u, front, 0], EDGE);
}

function roofProfile(profile: ObliqueShell, bounds: IsometricBuildingBounds): readonly Point[] {
  return profile.roofline.map(([u, y], index, points) => [
    index === 0 ? 0 : index === points.length - 1 ? bounds.frontage : u,
    bounds.elevation - y,
  ] as const);
}

function roofHeight(profile: readonly Point[], u: number): number {
  for (let index = 0; index < profile.length - 1; index++) {
    const a = profile[index], b = profile[index + 1];
    if (u < a[0] || u > b[0] || a[0] === b[0]) continue;
    return a[1] + (b[1] - a[1]) * (u - a[0]) / (b[0] - a[0]);
  }
  return profile[profile.length - 1][1];
}

function roof(c: C2D, bounds: IsometricBuildingBounds, profile: ObliqueShell): readonly Point[] {
  const { plane, line } = scene(c, bounds);
  const { front, back, frontage, elevation } = bounds, ridge = roofProfile(profile, bounds);
  const eave = elevation - profile.eave, end = ridge[ridge.length - 1];
  // Close the front roof end behind the trim. The old frontal flat-roof painter
  // has inset upper corners; leaving those empty would expose sky under the mesh.
  plane([...ridge.map(([u, z]) => [u, front, z] as Vertex), [frontage, front, eave], [0, front, eave]], shade(profile.roof, 0.9));
  if (end[1] > eave) {
    plane([[frontage, back, eave], [frontage, front, eave], [frontage, front, end[1]], [frontage, back, end[1]]], shade(profile.roof, 0.73));
    for (let z = eave + 5; z < end[1]; z += 7) line([frontage, back, z], [frontage, front, z], '#dbe1ce35');
  }
  for (let index = 0; index < ridge.length - 1; index++) {
    const a = ridge[index], b = ridge[index + 1];
    const color = b[1] < a[1] ? shade(profile.roof, 0.86) : a[0] === b[0] ? shade(profile.roof, 0.68) : profile.roof;
    plane([[a[0], back, a[1]], [b[0], back, b[1]], [b[0], front, b[1]], [a[0], front, a[1]]], color);
    line([a[0], back, a[1]], [b[0], back, b[1]], EDGE);
    line([b[0], back, b[1]], [b[0], front, b[1]], '#cfd5c079');
    for (let u = a[0] + 8; u < b[0] - 3; u += 8) {
      const z = a[1] + (b[1] - a[1]) * (u - a[0]) / (b[0] - a[0]);
      line([u, back + 1, z], [u, front - 1, z], '#d8decb35');
    }
  }
  line([frontage, back, end[1]], [frontage, front, end[1]], EDGE);
  return ridge;
}

function legacyProfile(object: ObjectDef, bounds: IsometricBuildingBounds, roofColor: string): ObliqueShell {
  const { frontage: w, elevation: h } = bounds;
  const palette = ['#ead9b8', '#e5d6c6', '#dadbc6', '#e3c8ac', '#dad9d4'];
  const index = Math.abs(Number(object.style) || 0) % palette.length;
  let wall = palette[index], top = 0, eave = 16, floors = 2;
  let material: ObliqueShell['material'] = 'plaster';
  let roofline: readonly Point[] = [[0, 0], [w, 0]];
  if (object.kind === 'house' || object.kind === 'station') {
    eave = object.kind === 'house' ? Math.floor(h * 0.43) : 32;
    roofline = [[0, 10], [6, 0], [w - 6, 0], [w, 10]];
    floors = object.kind === 'house' ? 2 : 1;
  } else if (object.kind === 'apartment') {
    floors = Math.max(2, Math.floor((h - 20) / 20));
  } else if (object.kind === 'shop') {
    const walls: Record<string, string> = { greengrocer: '#cfdab2', bookstore: '#b88469', candy: '#e8cbb5', konbini: '#eef1ea', bakery: '#ebd09a', cafe: '#bfa688', pharmacy: '#e2efe9' };
    wall = walls[object.style ?? ''] ?? wall;
    material = object.style === 'bookstore' ? 'brick' : 'tile';
    top = 1; eave = object.style === 'konbini' ? 11 : 16;
    if (object.style === 'bakery' || object.style === 'cafe') {
      eave = 17; roofline = [[0, 10], [6, 0], [w - 6, 0], [w, 10]];
    } else roofline = [[0, top], [w, top]];
  } else if (object.kind === 'school') {
    top = 13; eave = 28; material = 'tile'; floors = 3;
    roofline = [[0, top], [w, top]];
  } else if (object.kind === 'university') {
    top = 4; eave = 14; material = 'brick'; wall = '#b4664f'; floors = 3;
    roofline = [[0, top], [w, top]];
  } else if (object.kind === 'office') {
    wall = roofColor; eave = 24; floors = 12; material = 'tile';
  } else if (object.kind === 'gym') {
    eave = 62; floors = 1;
    roofline = Array.from({ length: 13 }, (_, i) => {
      const x = Math.round(w * i / 12);
      return [x, 22 - Math.round(18 * Math.sqrt(Math.max(0, 1 - ((x - w / 2) / (w / 2)) ** 2)))] as const;
    });
  }
  return { roofline, eave, wall, roof: roofColor, material, floors };
}

function roofBox(c: C2D, bounds: IsometricBuildingBounds, u: number, v: number, w: number, d: number, base: number, h: number, color: string): void {
  const { plane, line } = scene(c, bounds);
  plane([[u + w, v, base], [u + w, v + d, base], [u + w, v + d, base + h], [u + w, v, base + h]], shade(color, 0.7));
  plane([[u, v + d, base], [u + w, v + d, base], [u + w, v + d, base + h], [u, v + d, base + h]], color);
  plane([[u, v, base + h], [u + w, v, base + h], [u + w, v + d, base + h], [u, v + d, base + h]], shade(color, 1.13));
  line([u, v + d, base + h], [u + w, v + d, base + h], '#e2decb');
  line([u + w, v + d, base], [u + w, v + d, base + h], EDGE);
}

function roofEquipment(c: C2D, object: ObjectDef, design: BuildingDesign, bounds: IsometricBuildingBounds, ridge: readonly Point[]): void {
  const { plane, line } = scene(c, bounds);
  const { frontage: width, back, front, depth } = bounds;
  if (isResidentialDesign(design) && design.detail === 'solar') {
    const u1 = Math.round(width * 0.58), u2 = Math.round(width * 0.88);
    const v1 = Math.round(back + depth * 0.2), v2 = Math.round(back + depth * 0.7);
    const z1 = roofHeight(ridge, u1) + 2, z2 = roofHeight(ridge, u2) + 2;
    plane([[u1, v1, z1], [u2, v1, z2], [u2, v2, z2], [u1, v2, z1]], '#355a72');
    for (let u = u1; u <= u2; u += 7) line([u, v1, roofHeight(ridge, u) + 2], [u, v2, roofHeight(ridge, u) + 2], '#92b8c2');
    for (let v = v1; v <= v2; v += 7) line([u1, v, z1], [u2, v, z2], '#92b8c2');
  } else if (isResidentialDesign(design) && design.detail === 'chimney') {
    const u = Math.round(width * 0.66), v = Math.round(back + depth * 0.25), z = roofHeight(ridge, u + 4);
    roofBox(c, bounds, u, v, 8, 7, z, 13, '#b18a6e');
    roofBox(c, bounds, u - 1, v - 1, 10, 9, z + 13, 2, '#d8d3be');
  } else if (isResidentialDesign(design) && design.detail === 'attic') {
    const u = Math.round(width * 0.6) - 9, v = Math.round(front - depth * 0.22), z = roofHeight(ridge, u + 9);
    roofBox(c, bounds, u, v - 8, 18, 8, z - 4, 12, design.wall);
    const top = z + 8;
    plane([[u - 1, v - 9, top], [u + 9, v - 9, top + 6], [u + 9, v + 1, top + 6], [u - 1, v + 1, top]], shade(design.roofColor, 1.05));
    plane([[u + 9, v - 9, top + 6], [u + 19, v - 9, top], [u + 19, v + 1, top], [u + 9, v + 1, top + 6]], shade(design.roofColor, 0.83));
    plane([[u + 5, v + 1, z], [u + 13, v + 1, z], [u + 13, v + 1, z + 6], [u + 5, v + 1, z + 6]], '#85afb9');
    line([u + 9, v + 1, z], [u + 9, v + 1, z + 6], '#e5e6d2');
  } else if (isResidentialDesign(design) && design.detail === 'pergola' && ['flat', 'stepped'].includes(design.roof)) {
    const left = 12, right = Math.min(48, width * 0.45), v1 = back + 7, v2 = back + depth * 0.55;
    for (const u of [left, right]) for (const v of [v1, v2]) {
      const z = roofHeight(ridge, u);
      line([u, v, z], [u, v, z + 9], design.trim);
    }
    for (let u = left; u <= right; u += 6) line([u, v1 - 2, roofHeight(ridge, u) + 9], [u, v2 + 2, roofHeight(ridge, u) + 9], design.trim);
    for (const v of [v1, v2]) line([left - 1, v, roofHeight(ridge, left) + 9], [right + 1, v, roofHeight(ridge, right) + 9], design.trim);
  } else if (object.facilityId === 'neighbor-izakaya') {
    const u = Math.round(width * 0.76), v = Math.round(back + depth * 0.27), z = roofHeight(ridge, u + 3);
    roofBox(c, bounds, u, v, 6, 6, z, 14, '#8c9995');
    roofBox(c, bounds, u - 1, v - 1, 8, 8, z + 14, 2, '#b6bfb2');
  } else if (object.facilityId === 'shop-konbini' || object.facilityId === 'office') {
    const u = Math.round(width * 0.62), v = Math.round(back + depth * 0.25), z = roofHeight(ridge, u + 10);
    roofBox(c, bounds, u, v, 20, 11, z, 8, '#a6b9b4');
    for (let x = u + 3; x < u + 18; x += 3) line([x, v + 12, z + 2], [x, v + 12, z + 6], '#5c7a7b');
  }
}

/** A genuine upright building on the same projected ground used by streets and actors. */
export function isometricBuildingSprite(object: ObjectDef, helpers: DesignedFacadeHelpers, entrance?: Entrance,
  legacyElevation?: (context: C2D, width: number, height: number) => void): Sprite | undefined {
  const design = buildingDesign(object);
  if (!design && !legacyElevation) return;
  const bounds = isometricBuildingBounds(object), [canvas, c] = makeCanvas(bounds.width, bounds.height);
  const profile = design ? buildingElevationProfile(design, object, bounds.frontage, bounds.elevation, helpers.topColor)
    : legacyProfile(object, bounds, helpers.topColor);
  sideWall(c, bounds, profile);
  const ridge = roof(c, bounds, profile);
  const front = facadeContext(c, bounds);
  if (design) {
    roofEquipment(c, object, design, bounds, ridge);
    drawBuildingElevation(front, object, bounds.frontage, bounds.elevation, { ...helpers, projectedRoof: true }, entrance);
  } else legacyElevation!(front, bounds.frontage, bounds.elevation);
  return { canvas, ox: bounds.ox, oy: bounds.oy };
}
