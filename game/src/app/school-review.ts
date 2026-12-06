import type { SpawnPoint } from '../core/types';
import { LANDMARKS } from '../world';
import { CAMPUS_ENTRANCES } from '../world/campus';
import { HIGH_SCHOOL_PREVIEW_ENTRY } from '../world/school-campus';

/** The review URL opens a temporary session through the existing review mode. */
export function schoolReviewOptions(selection: string | null): { start: SpawnPoint; includeHighSchoolPreview?: boolean } | undefined {
  if (selection === 'office') {
    const entrance = CAMPUS_ENTRANCES.find(portal => portal.id === 'office-enter');
    if (!entrance) return undefined;
    return { start: { areaId: 'town-neighbor', x: entrance.from.x, y: entrance.from.y + 1, facing: 'up' } };
  }
  if (selection === 'high-school') return { start: HIGH_SCHOOL_PREVIEW_ENTRY, includeHighSchoolPreview: true };
  if (selection === 'junior-high') return { start: { areaId: 'town-main', ...LANDMARKS.schoolDoorFront, facing: 'up' } };
  return undefined;
}
