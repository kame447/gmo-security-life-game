import { afterEach, describe, expect, it, vi } from 'vitest';
import { objectGroundFootprint } from '../src/core/object-geometry';
import { canonicalJSON } from '../src/editor/schema';
import { buildAreaMap } from '../src/minimap/model';
import { buildingRepresentativeColor } from '../src/render/building-colors';
import { outdoorForObject } from '../src/render/outdoor/catalog';
import { objectSprite } from '../src/render/sprites';
import { buildWorld, AREA_FACTORIES } from '../src/world';
import { createTown, FACILITIES } from '../src/world/town';
import { toRuntime } from '../src/world/runtime';
import { AREA_LAYOUTS, staleLayouts } from '../src/world/layouts';
import { areaFingerprint, initialLayout, layoutArea, plainArea } from '../src/world/layouts/codec';
import { WorldEditorModel } from '../src/world-editor/model';
import { OutdoorModel } from '../src/world-editor/outdoor/model';
import { prepareSave } from '../src/world-editor/persistence';
import { STORE_CONTACTS } from '../src/data/stores';

const { storefront } = vi.hoisted(() => ({ storefront: vi.fn() }));
vi.mock('../src/render/stores', async original => ({
  ...await original<typeof import('../src/render/stores')>(), drawShopExterior: storefront,
}));
const ID = 'town-shop-60-59';
const target = (area = createTown()) => area.objects.find(o => o.id === ID)!;
/** Compare a saved cafe elevation on the same plot; its linkage is still background-only. */
function oldTown() {
  const old = createTown(); Object.assign(target(old), { kind: 'shop', style: 'cafe' }); return old;
}
afterEach(() => { vi.clearAllMocks(); vi.unstubAllGlobals(); });

describe('F5 background residence', () => {
  it('keeps its stable background identity and lack of store linkage in the replanned residential block', () => {
    const area = createTown(), object = target(area), old = oldTown();
    expect(object).toEqual({ id: ID, kind: 'apartment', x: 60, y: 82, w: 8, h: 8, style: 'apartment-ochre-gallery',
      solid: true, facilityId: undefined, layer: 'sorted' });
    expect(area.objects.filter(o => o.id === ID)).toHaveLength(1);
    expect(toRuntime(area).solid).toEqual(toRuntime(old).solid);
    expect(area.portals).toEqual(old.portals); expect(area.interactions).toEqual(old.interactions);
    expect(area.portals.some(p => p.from.x >= object.x && p.from.x < object.x + object.w && p.from.y >= object.y && p.from.y < object.y + object.h)).toBe(false);
    expect(area.interactions.some(i => i.x >= object.x && i.x < object.x + object.w && i.y >= object.y && i.y < object.y + object.h)).toBe(false);
    expect(area.objects.filter(o => o.kind === 'shop')).toHaveLength(7); expect(STORE_CONTACTS).toHaveLength(7);
  });

  it('uses its authored apartment sprite without calling the store painter', () => {
    const fillText = vi.fn();
    class Canvas {
      width = 0; height = 0;
      readonly ctx = { fillStyle: '', imageSmoothingEnabled: false, fillRect: vi.fn(), fillText };
      getContext() { return this.ctx; }
    }
    vi.stubGlobal('document', { createElement: () => new Canvas() });
    const object = target(), sprite = objectSprite(object);
    expect(sprite).toBe(objectSprite({ kind: 'apartment', style: object.style, x: 0, y: 0, w: object.w, h: object.h, solid: true }));
    expect(sprite.canvas.width).toBe(128); expect(sprite.canvas.height).toBe(128);
    expect(sprite.ox).toBe(0); expect(sprite.oy).toBe(0);
    expect(storefront).not.toHaveBeenCalled(); expect(fillText).not.toHaveBeenCalled();
  });

  it('changes the map building color to residential without adding a name or marker', () => {
    const area = createTown(), map = buildAreaMap(toRuntime(area), FACILITIES);
    const previous = buildAreaMap(toRuntime(oldTown()), FACILITIES);
    const object = target(), color = buildingRepresentativeColor(object), ground = objectGroundFootprint(object);
    expect(color).toBe('#86735b');
    expect(buildingRepresentativeColor(target(oldTown()))).toBe('#64776a');
    expect(map.markers).toEqual(previous.markers);
    expect(map.markers.some(m => m.id === ID)).toBe(false);
    expect(map.cells).toEqual(previous.cells);
    for (let y = 0; y < map.height; y++) for (let x = 0; x < map.width; x++) {
      const inside = x >= ground.x && x < ground.x + ground.w && y >= ground.y && y < ground.y + ground.h;
      expect(map.colors[y * map.width + x]).toBe(inside ? color : previous.colors[y * map.width + x]);
    }
  });

  it('retains outdoor editing protection and round-trips through the public save plan', () => {
    const world = buildWorld(), model = new WorldEditorModel(world), outdoor = new OutdoorModel(model);
    expect(outdoorForObject(target())?.id).toBe('apartment-ochre-gallery');
    expect(outdoorForObject(target(oldTown()))?.id).toBe('shop-cafe');
    expect(outdoor.readOnlyReason(ID)).toBe(''); expect(outdoor.protectedReason(ID)).toBe('');
    const before = structuredClone(model.document);
    expect(() => outdoor.move(ID, 63, 82)).toThrow('壁やほかの家具と重なっています');
    expect(model.document).toEqual(before);
    outdoor.move(ID, 61, 82);
    const plan = prepareSave({ changes: model.session.exportChanges() }, world);
    expect(plan.files).toHaveLength(1); expect(plan.files[0].relativePath).toBe('data/world/areas/town-main.json');
    const restored = layoutArea(JSON.parse(plan.files[0].text), createTown());
    expect(target(restored)).toMatchObject({ id: ID, kind: 'apartment', style: 'apartment-ochre-gallery', x: 61, y: 82, w: 8, h: 8, solid: true });
  });

  it('loads a saved cafe footprint unchanged, including its old position and generic appearance', () => {
    const old = oldTown(); Object.assign(target(old), { x: 60, y: 59, w: 6, h: 6 });
    const saved = initialLayout(old, 'createTown');
    const raw = canonicalJSON(saved), restored = layoutArea(JSON.parse(raw), createTown());
    expect(plainArea(restored)).toEqual(plainArea(old));
    expect(target(restored)).toMatchObject({ id: ID, kind: 'shop', style: 'cafe', x: 60, y: 59, w: 6, h: 6 });
    expect(canonicalJSON(initialLayout(restored, 'createTown'))).toBe(raw);
  });

  it('keeps the existing stale-source warning and save refusal for an installed old town layout', () => {
    const saved = initialLayout(oldTown(), 'createTown');
    expect(saved.source.fingerprint).not.toBe(areaFingerprint(createTown()));
    AREA_LAYOUTS.push(saved);
    try {
      expect(staleLayouts(AREA_FACTORIES.map(create => create()))).toContain('town-main');
      const world = buildWorld(), model = new WorldEditorModel(world);
      expect(() => prepareSave({ changes: model.session.exportChanges() }, world)).toThrow('生成元が変わっています');
    } finally { AREA_LAYOUTS.pop(); }
  });
});
