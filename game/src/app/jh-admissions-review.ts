import { DEFAULT_APPEARANCE } from '../core/appearance';
import type { SpawnPoint } from '../core/types';
import { LifeState } from '../events/life-state';
import { canStand, positionAt } from '../map/explorer';
import { createSave, type SaveData } from '../state/save';
import { STORY_ERRANDS, STORY_STAGES } from '../story/config';
import { JH_ADMISSIONS } from '../story/experience/jh-admissions';
import { juniorHighClassroom, juniorHighClassroomActors } from '../story/jh-classrooms';
import { installExperiencePlacements } from '../story/experience/registry';
import { newStoryState, type StorySave } from '../story/state';
import type { World } from '../world';

const ROLL_SEEDS = {
  // The first attempt's thresholds are 1 and 97. On the second attempt, seed 6 gives 2.
  'jh-admissions-pass': 15,
  'jh-admissions-retry': 6,
} as const;

export type JhAdmissionsReviewId = keyof typeof ROLL_SEEDS;

export function isJhAdmissionsReview(id: string): id is JhAdmissionsReviewId {
  return Object.hasOwn(ROLL_SEEDS, id);
}

function startingPoint(world: World): SpawnPoint {
  for (const areaId of juniorHighClassroom(3).areaIds) {
    const area = world.areas.get(areaId);
    const classmate = area?.interactions.find(actor => actor.eventKey === 'school.classmate');
    if (!area || !classmate) continue;
    const { x, y } = classmate;
    const candidates: SpawnPoint[] = [
      { areaId, x, y: y + 1, facing: 'up' }, { areaId, x: x + 1, y, facing: 'left' },
      { areaId, x, y: y - 1, facing: 'down' }, { areaId, x: x - 1, y, facing: 'right' },
    ];
    const point = candidates.find(candidate => {
      const spot = positionAt(candidate);
      return !area.portalAt.has(candidate.y * area.width + candidate.x) && canStand(area, spot.x, spot.y);
    });
    if (point) return point;
  }
  throw new Error('No available junior-high admissions review starting point');
}

/** Start the normal admissions flow with a reproducible outcome. The caller selects the separate local review slot. */
export function createJhAdmissionsReviewSave(world: World, id: JhAdmissionsReviewId): SaveData {
  const stageIndex = STORY_STAGES.findIndex(stage => stage.id === 'junior-high');
  const steps = STORY_STAGES[stageIndex]?.steps;
  const start = steps?.findIndex(step => step.eventId === JH_ADMISSIONS.application || step.eventId === JH_ADMISSIONS.legacyCareer);
  if (!steps || start === undefined || start < 0) throw new Error('Junior-high admissions opening step unavailable');

  const restore = installExperiencePlacements(world, juniorHighClassroomActors([JH_ADMISSIONS.application]));
  let point: SpawnPoint;
  try { point = startingPoint(world); } finally { restore(); }
  const save = createSave(world, positionAt(point), DEFAULT_APPEARANCE, { moneyYen: 12_000, items: [] });
  save.story = {
    ...newStoryState(), phase: 'stage', stageIndex, bikeChoice: 'site-a',
    errandsDone: STORY_ERRANDS.map(errand => errand.id),
    stepsDone: [...steps.slice(0, start).map(step => step.eventId), JH_ADMISSIONS.schoolLife],
  } satisfies StorySave;
  save.life = new LifeState({ rollSeed: ROLL_SEEDS[id] }).toJSON();
  if (save.phone) save.phone.owned = true;
  return save;
}
