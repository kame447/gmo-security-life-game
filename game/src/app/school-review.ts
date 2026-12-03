import type { SpawnPoint } from '../core/types';
import { LANDMARKS } from '../world';
import { HIGH_SCHOOL_PREVIEW_ENTRY } from '../world/school-campus';

/** The review URL opens a temporary session through the existing review mode. */
export function schoolReviewOptions(selection: string | null): { start: SpawnPoint; includeHighSchoolPreview?: boolean } | undefined {
  if (selection === 'high-school') return { start: HIGH_SCHOOL_PREVIEW_ENTRY, includeHighSchoolPreview: true };
  if (selection === 'junior-high') return { start: { areaId: 'town-main', ...LANDMARKS.schoolDoorFront, facing: 'up' } };
  return undefined;
}
