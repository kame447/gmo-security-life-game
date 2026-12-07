/** Read-only frame classification shared by the browser audit and its regression tests. */
export function createGroundAudit({ canStand, toRuntime, schools }) {
  return (game, sequence, procession) => {
    if (game.seated) return 'seated';
    const { area, player } = game;
    if (canStand(area, player.x, player.y)) return 'walkable';
    if (!game.inputLocked || !procession?.active || sequence?.phase !== 'to-gym') return 'blocked';
    const school = schools[sequence.school];
    if (!school) return 'blocked';
    const seatKey = procession.segment === 'gather' && area.def.id === school.classroom ? school.classroomSeat
      : procession.segment === 'gym' && area.def.id === school.gym ? school.seat : undefined;
    const seat = seatKey && area.interactions.find(actor => actor.kind === 'object' && actor.eventKey === seatKey);
    const chair = seat && area.objects.find(object => object.kind === 'chair-wood' &&
      object.x === seat.x && object.y === seat.y && (object.w ?? 1) === 1 && (object.h ?? 1) === 1);
    if (!chair) return 'blocked';
    // Standing up and sitting down cross this one chair's footprint. Rebuild an audit-only
    // collision layer so walls, ground, other furniture and every NPC remain obstacles.
    // The live world's objects, collision map and player are never modified.
    const withoutOwnChair = toRuntime({ ...area.def, ground: area.ground, interactions: area.interactions,
      objects: area.objects.map(object => object === chair ? { ...object, solid: false } : object) });
    return canStand(withoutOwnChair, player.x, player.y) ? 'seat-transition' : 'blocked';
  };
}
