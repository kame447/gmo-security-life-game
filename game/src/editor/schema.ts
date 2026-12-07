import { isAccessible, trappedIndoorArrivals } from '../world/runtime.ts';
import { officeLobbyArrivalIssues } from '../world/office-lift-network.ts';
import { T, isSolidGround } from '../world/tiles.ts';
import { furnitureById, furnitureVariant } from '../render/furniture/catalog.ts';
import type { ObjectDef, PortalDef } from '../core/types.ts';
import { objectGroundFootprint } from '../core/object-geometry.ts';
import { assembleEditorWorld } from './runtime.ts';
import { EDITOR_TABLES, EditorValidationError, type EditorDocument, type EditorEntity, type EditorTable, type EditorValidationContext, type ValidationIssue } from './types.ts';

type Check = (value: unknown, path: string, issues: ValidationIssue[]) => void;
type Fields = Record<string, Check>;
// Only these pure scalar checks can avoid constructing a path for a successful array cell.
const scalarChecks = new WeakMap<Check, (value: unknown) => boolean>();
const issue = (issues: ValidationIssue[], path: string, code: string, message: string) => { issues.push({ path, code, message }); };
export const fail = (path: string, code: string, message: string): never => { throw new EditorValidationError([{ path, code, message }]); };
const pattern = (regex: RegExp, description: string): Check => (v, p, e) => {
  if (typeof v !== 'string' || !regex.test(v)) issue(e, p, 'format', description);
};
export const idCheck = pattern(/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/, 'Expected a stable lowercase kebab-case ID');
const eventKey = pattern(/^[a-z][a-z0-9]*(?:[-.][a-z0-9]+)*$/, 'Expected a lowercase event key (dot/kebab segments)');
const text: Check = (v, p, e) => { if (typeof v !== 'string' || !v.trim()) issue(e, p, 'type', 'Expected non-empty text'); };
const boolean: Check = (v, p, e) => { if (typeof v !== 'boolean') issue(e, p, 'type', 'Expected boolean'); };
const integer = (min: number, max = 65536): Check => {
  const accepts = (v: unknown) => typeof v === 'number' && Number.isSafeInteger(v) && v >= min && v <= max;
  const check: Check = (v, p, e) => { if (!accepts(v)) issue(e, p, 'range', `Expected integer ${min}..${max}`); };
  scalarChecks.set(check, accepts); return check;
};
const literal = (...values: unknown[]): Check => {
  const accepted = new Set(values), accepts = (v: unknown) => accepted.has(v);
  const check: Check = (v, p, e) => { if (!accepts(v)) issue(e, p, 'value', `Expected ${values.join(' | ')}`); };
  scalarChecks.set(check, accepts); return check;
};
const optional = (check: Check): Check => {
  const accepts = scalarChecks.get(check);
  const wrapped: Check = (v, p, e) => { if (v !== undefined) check(v, p, e); };
  scalarChecks.set(wrapped, v => v === undefined || (accepts?.(v) ?? false));
  return wrapped;
};
const array = (check: Check, max = 10000): Check => {
  const accepts = scalarChecks.get(check);
  return (v, p, e) => {
    if (!Array.isArray(v) || v.length > max) { issue(e, p, 'type', `Expected array of at most ${max} items`); return; }
    for (let n = 0; n < v.length; n++) if (!accepts || !accepts(v[n])) check(v[n], `${p}[${n}]`, e);
  };
};
export const shape = (fields: Fields): Check => {
  const entries = Object.entries(fields).map(([key, check]) => ({ key, check, accepts: scalarChecks.get(check) }));
  return (v, p, e) => {
    if (!v || typeof v !== 'object' || Array.isArray(v) || ![Object.prototype, null].includes(Object.getPrototypeOf(v))) {
      issue(e, p, 'type', 'Expected plain JSON object'); return;
    }
    const object = v as Record<string, unknown>;
    for (const key of Object.keys(object)) if (!Object.hasOwn(fields, key)) issue(e, `${p}.${key}`, 'unknown-field', 'Unknown field');
    for (const { key, check, accepts } of entries) {
      const value = Object.hasOwn(object, key) ? object[key] : undefined;
      if (!accepts?.(value)) check(value, `${p}.${key}`, e);
    }
  };
};
const record = (keyCheck: Check, valueCheck: Check, max = 10000): Check => (v, p, e) => {
  if (!v || typeof v !== 'object' || Array.isArray(v) || ![Object.prototype, null].includes(Object.getPrototypeOf(v))) {
    issue(e, p, 'type', 'Expected plain JSON object'); return;
  }
  const entries = Object.entries(v);
  if (entries.length > max) { issue(e, p, 'range', `Expected at most ${max} entries`); return; }
  for (const [key, value] of entries) { keyCheck(key, `${p}.${key}`, e); valueCheck(value, `${p}.${key}`, e); }
};
const position = { x: integer(0), y: integer(0) };
const facing = literal('up', 'down', 'left', 'right');
const facilityId = optional(idCheck);
// Generated world objects use both named styles and digit-only sprite variants.
const objectStyle = pattern(/^(?:[a-z][a-z0-9]*(?:-[a-z0-9]+)*|[0-9]+)$/, 'Expected a named style or digit-only style');
const facilityKind = literal('home', 'school', 'university', 'office', 'gym', 'station', 'park', 'greengrocer', 'bookstore', 'candy', 'konbini', 'bakery', 'cafe', 'pharmacy');
const interactionFields: Fields = { id: idCheck, kind: literal('npc', 'object', 'sign'), name: text, ...position,
  w: optional(integer(1, 256)), h: optional(integer(1, 256)), solid: boolean, sprite: optional(idCheck), facing: optional(facing),
  eventKey, lines: array(text, 100) };
const district = shape({ id: idCheck, name: text, ...position, w: integer(1, 256), h: integer(1, 256) });
const variant = shape({ id: idCheck, stage: literal('childhood', 'student', 'adult', 'middle', 'senior'),
  facilityStates: optional(record(idCheck, literal('open', 'closed'))),
  disabledPortals: optional(array(idCheck)), disabledInteractions: optional(array(idCheck)),
  extraInteractions: optional(record(idCheck, array(shape(interactionFields)))), edgeMessage: optional(text) });
const entityChecks: Record<EditorTable, Check> = {
  areas: shape({ id: idCheck, name: text, kind: literal('outdoor', 'indoor'), width: integer(1, 256), height: integer(1, 256), ground: array(literal(...Object.values(T)), 65536), districts: optional(array(district)),
    surfaces: optional(shape({ palette: array(idCheck, 255), cells: array(integer(0, 255), 65536) })) }),
  facilities: shape({ id: idCheck, name: text, areaId: idCheck, interior: literal('full', 'interaction', 'background'), state: literal('open', 'closed'), kind: optional(facilityKind) }),
  objects: shape({ id: idCheck, areaId: idCheck, kind: idCheck, ...position, w: integer(1, 256), h: integer(1, 256), solid: boolean,
    style: optional(objectStyle), layer: optional(literal('decal', 'sorted')), facilityId, facing: optional(facing), catalogId: optional(idCheck) }),
  interactions: shape({ ...interactionFields, areaId: idCheck, objectId: optional(idCheck) }),
  portals: shape({ id: idCheck, areaId: idCheck, from: shape({ ...position, w: optional(integer(1, 256)) }),
    to: shape({ areaId: idCheck, ...position, facing }), facilityId, returnPortalId: optional(idCheck) }),
};
const documentCheck = shape({ schemaVersion: literal(1), id: idCheck, tileSize: literal(16),
  start: shape({ areaId: idCheck, ...position, facing }),
  variant: optional(variant),
  catalogs: shape({ sprites: array(idCheck), eventKeys: array(eventKey) }),
  ...Object.fromEntries(EDITOR_TABLES.map(table => [table, array(entityChecks[table], table === 'areas' ? 128 : 10000)])),
});

export function checkEntity(table: EditorTable, value: unknown, path: string, issues: ValidationIssue[]): void {
  entityChecks[table](value, path, issues);
}

/** Shared by the authoring document and the game's layout-file reader. */
export function furnitureDefinitionIssue(o: ObjectDef): string | undefined {
  if (!o.catalogId) return;
  const entry=furnitureById(o.catalogId),variant=furnitureVariant(o.catalogId,o.facing);
  if (!entry || !variant || variant.facing !== (o.facing ?? 'down') || variant.w !== o.w || variant.h !== o.h || o.solid !== entry.solid || o.layer !== entry.layer)
    return 'Unknown catalog item, orientation or footprint';
}

/** Canonical keys; array order is preserved (ground cells and dialogue lines are ordered). */
export function canonicalJSON(value: unknown): string {
  const sort = (v: unknown): unknown => {
    if (Array.isArray(v)) {
      const out = new Array(v.length);
      for (let i = 0; i < v.length; i++) out[i] = sort(v[i]);
      return out;
    }
    if (v && typeof v === 'object') {
      const rec = v as Record<string, unknown>;
      const keys = Object.keys(rec).sort();
      const out: Record<string, unknown> = {};
      for (let i = 0; i < keys.length; i++) {
        const key = keys[i], item = rec[key];
        if (item === undefined) continue;
        const sorted = sort(item);
        if (key === '__proto__') Object.defineProperty(out, key, { value: sorted, enumerable: true, configurable: true, writable: true });
        else out[key] = sorted;
      }
      return out;
    }
    return v;
  };
  return JSON.stringify(sort(value), null, 2) + '\n';
}

/** Internal copy after schema validation: values are finite JSON scalars and plain containers. */
export function canonicalCopy<T>(value: T): T {
  const copy = (v: unknown): unknown => {
    if (Array.isArray(v)) {
      const result = new Array(v.length);
      for (let n = 0; n < v.length; n++) { const item = v[n]; result[n] = item === undefined ? null : copy(item); }
      return result;
    }
    if (v && typeof v === 'object') {
      const source = v as Record<string, unknown>, result: Record<string, unknown> = {};
      for (const key of Object.keys(source).sort()) {
        if (source[key] === undefined) continue;
        const item = copy(source[key]);
        if (key === '__proto__') Object.defineProperty(result, key, { value: item, enumerable: true, configurable: true, writable: true });
        else result[key] = item;
      }
      return result;
    }
    return v === 0 ? 0 : v;
  };
  return copy(value) as T;
}

function normalize(document: EditorDocument): EditorDocument {
  const copy: EditorDocument = canonicalCopy(document);
  for (const table of EDITOR_TABLES) copy[table].sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  copy.catalogs.sprites.sort(); copy.catalogs.eventKeys.sort();
  return copy;
}
export function parseDocument(raw: unknown, context?: EditorValidationContext): EditorDocument {
  const issues = validateDocument(raw, context);
  if (issues.length) throw new EditorValidationError(issues);
  return normalize(raw as EditorDocument);
}
export const serializeDocument = (raw: unknown, context?: EditorValidationContext): string => canonicalJSON(parseDocument(raw, context));
export function loadDocument(json: string, context?: EditorValidationContext): EditorDocument {
  let raw: unknown;
  try { raw = JSON.parse(json); } catch { return fail('$', 'json', 'Invalid JSON document'); }
  return parseDocument(raw, context);
}

export function validateDocument(raw: unknown, context?: EditorValidationContext): ValidationIssue[] {
  const errors: ValidationIssue[] = [];
  documentCheck(raw, '$', errors);
  if (errors.length) return errors;
  const d = raw as EditorDocument;
  const error = (path: string, code: string, message: string) => issue(errors, path, code, message);
  const ids = new Set<string>();
  for (const table of EDITOR_TABLES) for (const entity of d[table]) {
    if (ids.has(entity.id)) error(`${table}.${entity.id}`, 'duplicate-id', `Duplicate ID ${entity.id}`);
    ids.add(entity.id);
  }
  for (const [name, values] of Object.entries(d.catalogs)) if (new Set(values).size !== values.length) error(`catalogs.${name}`, 'duplicate-id', 'Duplicate catalog entry');
  const areas = new Map(d.areas.map(a => [a.id, a]));
  const facilities = new Map(d.facilities.map(f => [f.id, f]));
  const objectsById = new Map(d.objects.map(o => [o.id, o]));
  const interactionsById = new Map(d.interactions.map(i => [i.id, i]));
  const portalsById = new Map(d.portals.map(p => [p.id, p]));
  const eventKeys = new Set(d.catalogs.eventKeys), sprites = new Set(d.catalogs.sprites);
  const byArea = <T extends { areaId: string }>(items: readonly T[]) => {
    const groups = new Map<string, T[]>();
    for (const item of items) {
      const group = groups.get(item.areaId);
      if (group) group.push(item); else groups.set(item.areaId, [item]);
    }
    return groups;
  };
  const objectsByArea = byArea(d.objects), interactionsByArea = byArea(d.interactions), portalsByArea = byArea(d.portals);
  const floorTiles = new Set<number>([T.FLOOR_WOOD, T.FLOOR_TATAMI, T.FLOOR_CLASS, T.MAT]);
  if (context && canonicalJSON(d.variant) !== canonicalJSON(context.baselineWorld.variant)) {
    error('variant', 'metadata', 'Resolved source variant metadata must be preserved');
  }
  let totalTiles = 0;
  for (const a of d.areas) {
    totalTiles += a.width * a.height;
    if (a.ground.length !== a.width * a.height) error(`areas.${a.id}.ground`, 'layer-size', 'Ground length must equal width * height');
    if (a.surfaces) {
      if (a.surfaces.cells.length !== a.width * a.height) error(`areas.${a.id}.surfaces`, 'layer-size', 'Surface length must equal width * height');
      if (new Set(a.surfaces.palette).size !== a.surfaces.palette.length) error(`areas.${a.id}.surfaces`, 'duplicate-id', 'Duplicate surface');
      const floor = new Set(['floor-wood-light','floor-wood-dark','floor-tatami','floor-carpet-beige','floor-tile-check','floor-shop-white','floor-office-white']);
      const wall = new Set(['wall-plain-cream','wall-stripe-green','wall-wood-panel','wall-shop-white']);
      for (const id of a.surfaces.palette) if (!floor.has(id) && !wall.has(id)) error(`areas.${a.id}.surfaces`, 'reference', 'Unknown surface');
      a.surfaces.cells.forEach((n, index) => {
        if (n > a.surfaces!.palette.length) error(`areas.${a.id}.surfaces`, 'reference', 'Surface index is outside palette');
        const id = a.surfaces!.palette[n - 1];
        if (id && (wall.has(id) ? a.ground[index] !== T.WALL : !floorTiles.has(a.ground[index])))
          error(`areas.${a.id}.surfaces`, 'placement', 'Surface must match the floor or back wall');
      });
    }
    const source = context?.baselineWorld.areas.get(a.id)?.def;
    if (source && canonicalJSON(a.districts) !== canonicalJSON(source.districts)) {
      error(`areas.${a.id}.districts`, 'metadata', 'Source district metadata must be preserved');
    }
    const districtIds = new Set<string>();
    for (const district of a.districts ?? []) {
      if (districtIds.has(district.id)) error(`areas.${a.id}.districts.${district.id}`, 'duplicate-id', 'Duplicate district ID');
      districtIds.add(district.id);
      if (district.x + district.w > a.width || district.y + district.h > a.height) error(`areas.${a.id}.districts.${district.id}`, 'bounds', 'District is outside area');
    }
  }
  if (totalTiles > 262144) error('areas', 'range', 'Prototype document limit is 262144 total tiles');
  const rect = (areaId: string, r: { x: number; y: number; w?: number; h?: number }, path: string) => {
    const a = areas.get(areaId);
    if (!a) error(path, 'reference', `Unknown area ${areaId}`);
    else if (r.x + (r.w ?? 1) > a.width || r.y + (r.h ?? 1) > a.height) error(path, 'bounds', 'Footprint is outside area');
  };
  for (const f of d.facilities) if (!areas.has(f.areaId)) error(`facilities.${f.id}.areaId`, 'reference', `Unknown area ${f.areaId}`);
  for (const table of ['objects', 'interactions'] as const) for (const entity of d[table]) rect(entity.areaId, entity, `${table}.${entity.id}`);
  for (const o of d.objects) if (o.catalogId) {
    const problem=furnitureDefinitionIssue(o);
    if (problem) { error(`objects.${o.id}.catalogId`, 'catalog', problem); continue; }
    const entry = furnitureById(o.catalogId)!;
    const a = areas.get(o.areaId);
    if (a) for (let y = o.y; y < o.y + o.h; y++) for (let x = o.x; x < o.x + o.w; x++) {
      const tile = a.ground[y * a.width + x];
      if (entry.placement === 'wall' ? tile !== T.WALL : isSolidGround(tile)) error(`objects.${o.id}`, 'placement', 'Furniture must match its placement surface');
    }
  }
  for (const o of d.objects) if (o.facilityId) {
    if (facilities.get(o.facilityId)?.areaId !== o.areaId) error(`objects.${o.id}.facilityId`, 'reference', 'Facility must exist in the same area');
  }
  for (const i of d.interactions) {
    if (!eventKeys.has(i.eventKey)) error(`interactions.${i.id}.eventKey`, 'reference', `Unknown event key ${i.eventKey}`);
    if ((i.kind === 'npc' && !i.sprite) || (i.sprite && !sprites.has(i.sprite))) error(`interactions.${i.id}.sprite`, 'reference', 'NPC sprite must be declared in catalogs.sprites');
    if (i.kind === 'npc' && i.objectId) error(`interactions.${i.id}.objectId`, 'reference', 'NPC cannot share an object footprint');
    if (i.objectId) {
      const o = objectsById.get(i.objectId);
      if (!o || o.areaId !== i.areaId || o.x !== i.x || o.y !== i.y || o.w !== (i.w ?? 1) || o.h !== (i.h ?? 1)) error(`interactions.${i.id}.objectId`, 'reference', 'Linked object must match area and footprint');
    }
  }
  // Existing facility entrances and return destinations move with their source building.
  // The trusted world supplies these relationships, never untrusted JSON declarations.
  // Index trusted facility portals once instead of rescanning every room for each building.
  const sourcePortalsByFacility = new Map<string, { areaId: string; portal: PortalDef }[]>();
  if (context) for (const [areaId, area] of context.baselineWorld.areas) for (const portal of area.def.portals) {
    if (!portal.facilityId) continue;
    const group = sourcePortalsByFacility.get(portal.facilityId);
    if (group) group.push({ areaId, portal });
    else sourcePortalsByFacility.set(portal.facilityId, [{ areaId, portal }]);
  }
  if (context) for (const [sourceAreaId, sourceArea] of context.baselineWorld.areas) {
    for (const source of sourceArea.def.objects) {
      if (!source.id || !source.facilityId) continue;
      const current = objectsById.get(source.id);
      if (!current) {
        if (d.facilities.some(f => f.id === source.facilityId) || d.portals.some(p => p.facilityId === source.facilityId)) {
          error(`objects.${source.id}`, 'facility-link', 'Remove the linked facility and portals with its building');
        }
        continue;
      }
      if (current.areaId !== sourceAreaId || current.facilityId !== source.facilityId) {
        error(`objects.${source.id}`, 'facility-link', 'Source facility and area must remain linked');
        continue;
      }
      const dx = current.x - source.x, dy = current.y - source.y;
      const endpoints: { path: string; dx: number; dy: number }[] = [];
      for (const { areaId: portalAreaId, portal: original } of sourcePortalsByFacility.get(source.facilityId) ?? []) {
        const changed = portalsById.get(original.id);
        if (!changed || changed.facilityId !== original.facilityId) {
          error(`portals.${original.id}`, 'facility-link', 'Source facility portal must remain linked');
          continue;
        }
        if (portalAreaId === sourceAreaId) {
          if (changed.areaId !== sourceAreaId) error(`portals.${original.id}.from`, 'facility-link', 'Entrance must remain in its facility area');
          else endpoints.push({ path: `portals.${original.id}.from`, dx: changed.from.x - original.from.x, dy: changed.from.y - original.from.y });
        }
        if (original.to.areaId === sourceAreaId) {
          if (changed.to.areaId !== sourceAreaId) error(`portals.${original.id}.to`, 'facility-link', 'Return must remain in its facility area');
          else endpoints.push({ path: `portals.${original.id}.to`, dx: changed.to.x - original.to.x, dy: changed.to.y - original.to.y });
        }
        if ((dx || dy) && portalAreaId === sourceAreaId && canonicalJSON(changed.to) !== canonicalJSON(original.to)) {
          error(`portals.${original.id}.to`, 'facility-link', 'Indoor arrival must not move with the outdoor facility');
        }
        if ((dx || dy) && original.to.areaId === sourceAreaId &&
          (changed.areaId !== portalAreaId || canonicalJSON(changed.from) !== canonicalJSON(original.from))) {
          error(`portals.${original.id}.from`, 'facility-link', 'Indoor exit must not move with the outdoor facility');
        }
      }
      // A building move requires the same displacement for every outside endpoint.
      // With the building stationary, coordinated entrance/return edits remain valid.
      const expected = dx || dy ? { dx, dy } : endpoints[0];
      if (expected) for (const endpoint of endpoints) if (endpoint.dx !== expected.dx || endpoint.dy !== expected.dy) {
        error(endpoint.path, 'facility-link', 'Facility entrance and return must move together');
      }
      if (dx || dy) for (const original of sourceArea.def.interactions) {
        if (original.kind === 'npc' || original.x < source.x || original.y < source.y ||
          original.x + (original.w ?? 1) > source.x + source.w || original.y + (original.h ?? 1) > source.y + source.h) continue;
        const changed = interactionsById.get(original.id);
        if (!changed || changed.areaId !== sourceAreaId || changed.x !== original.x + dx || changed.y !== original.y + dy) {
          error(`interactions.${original.id}`, 'facility-link', 'Facility interaction must move with its facility');
        }
      }
    }
  }
  for (const p of d.portals) {
    rect(p.areaId, p.from, `portals.${p.id}.from`);
    rect(p.to.areaId, p.to, `portals.${p.id}.to`);
    if (p.facilityId) {
      const f = facilities.get(p.facilityId);
      if (!f || (f.areaId !== p.areaId && f.areaId !== p.to.areaId)) error(`portals.${p.id}.facilityId`, 'reference', 'Facility must belong to a connected area');
      else if (f.state === 'closed') error(`portals.${p.id}.facilityId`, 'reference', 'Closed facility cannot have an active portal');
    }
    if (p.returnPortalId) {
      const back = portalsById.get(p.returnPortalId);
      if (!back || back.id === p.id || back.areaId !== p.to.areaId || back.to.areaId !== p.areaId || back.returnPortalId !== p.id || back.facilityId !== p.facilityId) error(`portals.${p.id}.returnPortalId`, 'portal-pair', 'Reciprocal portal area/facility references do not match');
    }
  }
  rect(d.start.areaId, d.start, 'start');
  const railPoint = shape({ areaId: idCheck, ...position });
  const railLink = shape({ from: railPoint, to: railPoint });
  for (const [n, link] of (context?.railLinks ?? []).entries()) {
    railLink(link, `context.railLinks[${n}]`, errors);
    if (errors.length) continue;
    rect(link.from.areaId, link.from, `context.railLinks[${n}].from`);
    rect(link.to.areaId, link.to, `context.railLinks[${n}].to`);
  }
  if (errors.length) return errors;

  type Footprint = { x: number; y: number; w?: number; h?: number };
  const cells = (r: Footprint, width: number): number[] => {
    const indices: number[] = [];
    for (let y = r.y; y < r.y + (r.h ?? 1); y++) for (let x = r.x; x < r.x + (r.w ?? 1); x++) indices.push(y * width + x);
    return indices;
  };
  for (const a of d.areas) {
    const baseline = context?.baselineWorld.areas.get(a.id);
    const originalObjects = new Map(baseline?.def.objects.map(o => [o.id, o]));
    const originalInteractions = new Map(baseline?.def.interactions.map(i => [i.id, i]));
    const sameFootprint = (left: Footprint, right: Footprint) => left.x === right.x && left.y === right.y &&
      (left.w ?? 1) === (right.w ?? 1) && (left.h ?? 1) === (right.h ?? 1);
    const originalObject = (id: string) => {
      const current = objectsById.get(id);
      const source = originalObjects.get(id);
      return !!current && current.areaId === a.id && !!source && source.kind === current.kind && source.solid === current.solid && sameFootprint(current, source);
    };
    const originalInteraction = (id: string) => {
      const current = interactionsById.get(id);
      const source = originalInteractions.get(id);
      return !!current && current.areaId === a.id && !!source && source.kind === current.kind && source.solid === current.solid && sameFootprint(current, source);
    };
    const originalGround = (index: number) => {
      if (!baseline) return false;
      const x = index % a.width, y = Math.floor(index / a.width);
      return x < baseline.width && y < baseline.height && a.ground[index] === baseline.ground[y * baseline.width + x];
    };
    const solids = new Map<number, string[]>(), interactions = new Set<number>(), portals = new Set<number>();
    for (const o of (objectsByArea.get(a.id) ?? []).filter(o => o.solid)) for (const index of cells(objectGroundFootprint(o), a.width)) {
      const overlapping = solids.get(index) ?? [];
      const newGroundOverlap = isSolidGround(a.ground[index]) && !(originalObject(o.id) && originalGround(index));
      const newObjectOverlap = overlapping.some(id => !(originalObject(id) && originalObject(o.id)));
      if (newGroundOverlap || newObjectOverlap) error(`objects.${o.id}`, 'overlap', 'Solid object overlaps terrain or another solid object');
      overlapping.push(o.id); solids.set(index, overlapping);
    }
    for (const i of (interactionsByArea.get(a.id) ?? [])) for (const index of cells(i, a.width)) {
      const newGroundOverlap = isSolidGround(a.ground[index]) && !(originalInteraction(i.id) && originalGround(index));
      const newObjectOverlap = (solids.get(index) ?? []).some(id => id !== i.objectId && !(originalInteraction(i.id) && originalObject(id)));
      if (interactions.has(index) || newGroundOverlap || newObjectOverlap) error(`interactions.${i.id}`, 'overlap', 'Interaction overlaps terrain, a solid object, or another interaction');
      interactions.add(index);
    }
    for (const p of (portalsByArea.get(a.id) ?? [])) for (const index of cells(p.from, a.width)) {
      if (portals.has(index) || interactions.has(index)) error(`portals.${p.id}`, 'overlap', 'Portal overlaps another portal or an interaction');
      portals.add(index);
    }
  }
  if (errors.length) return errors;
  const world = assembleEditorWorld(d);
  const walkable = (areaId: string, x: number, y: number) => {
    const a = world.areas.get(areaId)!;
    return x >= 0 && y >= 0 && x < a.width && y < a.height && a.solid[y * a.width + x] === 0;
  };
  const safeArrival = (areaId: string, x: number, y: number, path: string) => {
    const a = world.areas.get(areaId)!;
    if (!walkable(areaId, x, y) || a.portalAt.has(y * a.width + x)) error(path, 'arrival', 'Arrival must be walkable and outside portal triggers');
  };
  safeArrival(d.start.areaId, d.start.x, d.start.y, 'start');
  for (const p of d.portals) safeArrival(p.to.areaId, p.to.x, p.to.y, `portals.${p.id}.to`);
  for (const [n, link] of (context?.railLinks ?? []).entries()) {
    safeArrival(link.from.areaId, link.from.x, link.from.y, `context.railLinks[${n}].from`);
    safeArrival(link.to.areaId, link.to.x, link.to.y, `context.railLinks[${n}].to`);
    const source = context!.baselineWorld.areas.get(link.from.areaId);
    const current = world.areas.get(link.from.areaId)!;
    if (!source) { error(`context.railLinks[${n}].from`, 'reference', 'Rail source is absent from trusted world'); continue; }
    // If the trusted source has a boarding interaction next to this point,
    // preserve the same actionable interaction at that position.
    for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
      const x = link.from.x + dx, y = link.from.y + dy;
      if (x < 0 || y < 0 || x >= source.width || y >= source.height) continue;
      const original = source.interactionAt.get(y * source.width + x);
      if (!original || !['travel.station.board', 'station.ticket', 'neighbor.station.ticket', 'office.elevator.panel'].includes(original.eventKey)) continue;
      const changed = x < current.width && y < current.height ? current.interactionAt.get(y * current.width + x) : undefined;
      if (!changed || changed.id !== original.id || changed.eventKey !== original.eventKey) {
        error(`context.railLinks[${n}].from`, 'rail-link', 'Source boarding interaction must remain actionable');
      }
    }
  }
  if (errors.length) return errors;
  const departures = new Map<string, Map<number, { areaId: string; x: number; y: number }[]>>();
  for (const link of context?.railLinks ?? []) {
    const area = world.areas.get(link.from.areaId)!;
    let byTile = departures.get(link.from.areaId);
    if (!byTile) { byTile = new Map(); departures.set(link.from.areaId, byTile); }
    const index = link.from.y * area.width + link.from.x;
    const targets = byTile.get(index);
    if (targets) targets.push(link.to); else byTile.set(index, [link.to]);
  }
  const reached = new Map(d.areas.map(a => [a.id, new Set<number>()]));
  const queue: { areaId: string; x: number; y: number }[] = [];
  const visit = (areaId: string, x: number, y: number, a = world.areas.get(areaId)!, seen = reached.get(areaId)!) => {
    if (x < 0 || y < 0 || x >= a.width || y >= a.height) return;
    const index = y * a.width + x;
    if (a.solid[index] === 0 && !seen.has(index)) { seen.add(index); queue.push({ areaId, x, y }); }
  };
  visit(d.start.areaId, d.start.x, d.start.y);
  for (let head = 0; head < queue.length; head++) {
    const p = queue[head], a = world.areas.get(p.areaId)!;
    const door = a.portalAt.get(p.y * a.width + p.x);
    // Entering a trigger teleports immediately; its original-area neighbors are not exits.
    if (door) { visit(door.to.areaId, door.to.x, door.to.y); continue; }
    // Only explicit links supplied by the trusted caller model an optional boarding action.
    for (const to of departures.get(p.areaId)?.get(p.y * a.width + p.x) ?? []) visit(to.areaId, to.x, to.y);
    const seen = reached.get(p.areaId)!;
    visit(p.areaId, p.x - 1, p.y, a, seen); visit(p.areaId, p.x + 1, p.y, a, seen);
    visit(p.areaId, p.x, p.y - 1, a, seen); visit(p.areaId, p.x, p.y + 1, a, seen);
  }
  for (const a of d.areas) if (!reached.get(a.id)!.size) error(`areas.${a.id}`, 'unreachable', 'Area is unreachable from start');
  for (const p of d.portals) if (!cells(p.from, areas.get(p.areaId)!.width).some(index => reached.get(p.areaId)!.has(index))) error(`portals.${p.id}`, 'unreachable', 'Portal is unreachable from start');
  for (const i of d.interactions) {
    if (!isAccessible(world.areas.get(i.areaId)!, i, reached.get(i.areaId)!)) error(`interactions.${i.id}`, 'unreachable', 'Interaction cannot be approached from start');
  }
  for (const portal of trappedIndoorArrivals(world, context?.railLinks)) {
    error(`portals.${portal.id}.to`, 'unreachable', 'Arrival cannot reach an exit in its destination area');
  }
  for (const message of officeLobbyArrivalIssues(world)) {
    error('areas.office-lobby', 'unreachable', message);
  }
  return errors;
}

export function locationless(entity: EditorEntity, table: EditorTable): unknown {
  if (table === 'objects' || table === 'interactions') {
    const { areaId: _, x: __, y: ___, ...rest } = entity as EditorDocument['objects'][number];
    return rest;
  }
  if (table === 'portals') {
    const { areaId: _, from, ...rest } = entity as EditorDocument['portals'][number];
    const { x: __, y: ___, ...size } = from;
    return { ...rest, from: size };
  }
  return entity;
}
