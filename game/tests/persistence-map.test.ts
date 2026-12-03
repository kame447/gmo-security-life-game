import { describe, expect, it } from 'vitest';
import { canonicalJSON } from '../src/editor/schema.ts';
import { evaluationDocument, inventoryMap, roundTripMap, sourceIdentities } from '../src/editor-persistence/map.ts';
import { buildWorld, findPath, getStationFlow } from '../src/world/index.ts';
import { isSolidTile } from '../src/world/runtime.ts';
import { STATION_FLOW_IDS } from '../src/world/station-flow.ts';
import { persistenceWorld } from './fixtures/persistence-world.ts';

describe('read-only inventory and fidelity measurements', () => {
  it('inventories all current areas with explicit IDs and separately derived collision cells', () => {
    const world = buildWorld(), before = structuredClone(world), report = inventoryMap(world);
    expect(report.areas.map(a => [a.areaId, a.objects.sourceId, a.objects.auxiliary, a.portals.sourceId])).toEqual([
      ['high-school-interior', 16, 0, 1], ['home-family-2f', 7, 0, 1], ['home-family-interior', 14, 0, 2],
      ['office-interior', 27, 0, 1], ['school-classroom-interior', 21, 0, 1],
      ['shop-bakery-interior', 10, 0, 1], ['shop-bookstore-interior', 10, 0, 1],
      ['shop-cafe-interior', 23, 0, 1], ['shop-candy-interior', 6, 0, 1],
      ['shop-greengrocer-interior', 9, 0, 1], ['shop-konbini-interior', 12, 0, 1],
      ['shop-pharmacy-interior', 10, 0, 1], ['station-main-interior', 3, 0, 1],
      ['station-neighbor-interior', 3, 0, 1], ['town-main', 270, 0, 10],
      // town-neighbor: the high school, university and office buildings and signs replace a house (Issue #86).
      ['town-neighbor', 16, 0, 4], ['university-interior', 17, 0, 1],
    ]);
    expect(report.areas.reduce((n, a) => n + a.facilities.sourceId, 0)).toBe(16);
    // Two cafe chairs occupied by seated visitors are now authored as decals; the campus rooms add boards, a screen and windows.
    expect(report.areas.reduce((n, a) => n + a.decals.sourceId, 0)).toBe(37);
    // F5 preserves town-shop-60-59 while changing its kind to apartment. Campus furniture IDs carry coordinates.
    expect(report.areas.reduce((n, a) => n + a.coordinatePatternObjectIds, 0)).toBe(381);
    expect(report.areas.reduce((n, a) => n + a.groundSolidCells.auxiliary, 0)).toBe(3280);
    // Six additional shop visitors occupy previously walkable cells; the seated ones are on already-solid chairs.
    expect(report.areas.reduce((n, a) => n + a.runtimeSolidCells.auxiliary, 0)).toBe(6141); // Two ticket machines add four interaction-solid cells.
    expect(report.duplicateSourceIds).toEqual([]);
    expect(world).toEqual(before);
  });
  it('indexes both ticket machines and keeps the entrance, machine and gate connected', () => {
    const world = buildWorld();
    for (const stationId of STATION_FLOW_IDS) {
      const { gate, machine } = getStationFlow(stationId);
      const area = world.areas.get(gate.areaId)!;
      const entrance = [...world.areas.values()].flatMap(room => room.def.portals)
        .find(portal => portal.facilityId === stationId && portal.to.areaId === area.def.id)!.to;
      const exit = area.def.portals.find(portal => portal.facilityId === stationId)!.from;
      expect(area.objects.find(object => object.id === machine.object.id)).toEqual(machine.object);
      expect(area.interactions.find(item => item.id === machine.interaction.id)).toEqual(machine.interaction);
      for (let x = machine.object.x; x < machine.object.x + machine.object.w; x++) {
        const y = machine.object.y;
        expect(area.interactionAt.get(y * area.width + x)?.eventKey).toBe('travel.ticket-machine');
        expect(isSolidTile(area, x, y)).toBe(true);
      }
      expect(findPath(area, entrance, machine.front)).not.toBeNull();
      expect(findPath(area, machine.front, gate.front)).not.toBeNull();
      expect(findPath(area, gate.outside, exit)).not.toBeNull();
    }
  });
  it('reports anonymous-object addresses as auxiliary and detects duplicate source IDs', () => {
    const world = persistenceWorld(), area = world.areas.get('fixture-yard')!;
    delete area.def.objects[0].id;
    const identity = sourceIdentities(world).find(i => i.table === 'objects')!;
    expect(identity).toMatchObject({ sourceId: false, sourceIndex: 0, areaId: 'fixture-yard' });
    expect(identity.id).toBe('reference-fixture-yard-object-0');
    expect(inventoryMap(world).areas.find(a => a.areaId === 'fixture-yard')!.objects).toEqual({ total: 1, sourceId: 0, auxiliary: 1 });
    area.def.objects[0].id = 'fixture-clerk';
    expect(inventoryMap(world).duplicateSourceIds).toEqual([{ id: 'fixture-clerk', count: 2 }]);
  });
  it('measures current geometry/masks/indexes as equal while exposing metadata and normalization losses', () => {
    const world = buildWorld(), before = structuredClone(world), report = roundTripMap(world);
    for (const area of report.areas) {
      expect(area).toMatchObject({ groundEqual: true, solidMaskEqual: true, portalIndexEqual: true,
        interactionIndexEqual: true, interactionsEqual: true, portalsEqual: true, objectsEqualIgnoringAddedDisplayIds: true, addedDisplayIds: 0 });
    }
    expect(report.areas.find(a => a.areaId === 'town-main')!.lostDistricts).toBe(4);
    expect(report.variantEqual).toBe(false);
    expect(report.variantAfter).toEqual({ id: 'evaluation-map-document', stage: 'childhood' });
    expect(report.startEqualWhenProvidedFromSource).toBe(true);
    expect(report.facilitiesEqual).toBe(true);
    expect(report.areaIterationOrderChanged).toBe(true);
    expect(report.facilityIterationOrderChanged).toBe(true);
    expect(report.normalizedOrderChanges).toHaveLength(33);
    expect(report.backendAccepted).toBe(false);
    // Shape validation now accepts numeric styles; raw, unlinked data is still rejected for overlaps.
    // The three campus signs stand on their board objects, like the existing town board.
    expect(report.backendIssues).toHaveLength(244);
    expect(report.backendIssues.every(issue => issue.code === 'overlap')).toBe(true);
    expect(world).toEqual(before);
  });
  it('does not infer paired-door or object links and preserves the existing store portal references', () => {
    const document = evaluationDocument(buildWorld());
    expect(document.portals.every(p => p.returnPortalId === undefined)).toBe(true);
    expect(document.interactions.every(i => i.objectId === undefined)).toBe(true);
    const entering = document.portals.find(p => p.id === 'konbini-enter')!;
    expect(entering).toMatchObject({ areaId: 'town-main', facilityId: 'shop-konbini', to: { areaId: 'shop-konbini-interior' } });
    const back = document.portals.find(p => p.areaId === entering.to.areaId && p.to.areaId === entering.areaId)!;
    expect(back.facilityId).toBe('shop-konbini');
  });
  it('keeps variant rules in the fingerprint source but does not pretend the document can reconstruct them', () => {
    const variant = { id: 'fixture-age', stage: 'adult' as const, disabledInteractions: ['home-mother'],
      facilityStates: { 'home-family': 'closed' as const }, edgeMessage: 'Fixture variant.' };
    const report = roundTripMap(buildWorld(variant));
    expect(canonicalJSON(report.variantBefore)).toBe(canonicalJSON(variant));
    expect(report.variantAfter).not.toHaveProperty('disabledInteractions');
    expect(report.variantAfter).not.toHaveProperty('facilityStates');
    expect(report.variantAfter.stage).toBe('childhood');
  });
});
