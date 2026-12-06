import type { AreaDef } from '../core/types.ts';
import type { AreaRuntime, World } from '../world/index.ts';
import { toRuntime } from '../world/runtime.ts';
import type { EditorDocument } from './types.ts';

/** Internal: callers use buildEditorWorld() so untrusted input is validated first. */
export function assembleEditorWorld(document: EditorDocument): World {
  const areas = new Map<string, AreaRuntime>();
  const group = <T extends { areaId: string }>(items: readonly T[]) => {
    const result = new Map<string, T[]>();
    for (const item of items) {
      const list = result.get(item.areaId);
      if (list) list.push(item); else result.set(item.areaId, [item]);
    }
    return result;
  };
  const objects = group(document.objects), interactions = group(document.interactions), portals = group(document.portals);
  for (const area of document.areas) {
    const { surfaces, ...areaFields } = area;
    const def: AreaDef = {
      ...areaFields, ...(area.districts ? { districts: area.districts.map(district => ({ ...district })) } : {}),
      ...(surfaces ? { surfaces: { palette: [...surfaces.palette], cells: Uint8Array.from(surfaces.cells) } } : {}),
      ground: Uint8Array.from(area.ground),
      objects: (objects.get(area.id) ?? []).map(({ areaId: _, ...o }) => ({ ...o })),
      interactions: (interactions.get(area.id) ?? []).map(({ areaId: _, objectId: __, ...i }) => ({ ...i, lines: [...i.lines] })),
      portals: (portals.get(area.id) ?? []).map(({ areaId: _, returnPortalId: __, ...p }) => ({ ...p, from: { ...p.from }, to: { ...p.to } })),
    };
    // Share building footprints and active-door carving with the exploration engine.
    areas.set(area.id, toRuntime(def));
  }
  return { areas, facilities: new Map(document.facilities.map(f => [f.id, { ...f }])),
    start: { ...document.start }, variant: document.variant ? structuredClone(document.variant) : { id: document.id, stage: 'childhood' } };
}
