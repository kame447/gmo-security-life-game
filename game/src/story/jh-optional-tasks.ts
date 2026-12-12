import type { LifeState } from '../events/life-state';
import { JH_ADMISSIONS } from './experience/jh-admissions';
import { availableJuniorHighBirthday, JH_GIFT_ID, JH_GIFT_PREPARE_ID } from './experience/jh-gift';
import { STORY_EXPERIENCES } from './experience/integration';
import { JH_PARK_PROJECT_ID } from './experience/jh-park-project';
import { findExperienceScene, type ExperiencePosition } from './experience/registry';
import { availableOptionalEvent, OPTIONAL_STORY_EVENTS } from './optional';
import { juniorHighClassroom, juniorHighEventArea, type JuniorHighGrade } from './jh-classrooms';
import type { StorySave } from './state';

export interface JuniorHighTask {
  id: string;
  label: string;
  done: boolean;
}

/** Use the same actor precedence as StoryDirector: registered scenes, birthday, ordinary events. */
export function juniorHighDailyTasks(story: StorySave, position: ExperiencePosition, life: LifeState,
  _itemCount: (id: string) => number, hasActor: (area: string, key: string) => boolean,
  juniorGrade: JuniorHighGrade = 1): JuniorHighTask[] {
  if (story.phase !== 'stage' || position.stageId !== 'junior-high' ||
      !position.stepId?.startsWith('story.jh.admissions.') || position.stepId === JH_ADMISSIONS.schoolLife ||
      !life.experienced(JH_ADMISSIONS.orientation)) return [];

  const tasks: JuniorHighTask[] = [];
  const recordedChoice = (id: string) => story.choices[id] ?? life.history.find(entry => entry.eventId === id)?.choiceId;
  const add = (id: string, label: string, available: boolean) => {
    const choice = recordedChoice(id);
    if (choice === 'skip') return;
    const done = life.experienced(id) || Object.hasOwn(story.choices, id);
    if (done || available) tasks.push({ id, label, done });
  };
  const registered = (areaId: string, eventKey: string) => findExperienceScene(STORY_EXPERIENCES.scenes, position, life,
    { type: 'interact', areaId, eventKey, interactionId: eventKey });
  const birthday = (areaId: string, key: string) =>
    availableJuniorHighBirthday(story, position.stageId, life, areaId, key, juniorGrade);

  const labels: Readonly<Record<string, string>> = {
    'story.optional.jh.father-bike': '自宅：父と自転車を点検する',
    'story.optional.jh.study': '教室：担任に放課後の質問をする',
    'story.optional.jh.lunch': '教室：友達と趣味の話をする',
    'story.optional.bookshare': '本屋：おすすめの本を交換する',
    'story.optional.jh.grandma': '町内：おばあさんの荷物運びを手伝う',
    'story.optional.jh.snack': '駄菓子屋：友達と寄り道する',
  };
  for (const event of OPTIONAL_STORY_EVENTS) {
    if (!event.stageIds.includes('junior-high')) continue;
    const { areaId, eventKey, event: { id, title } } = event;
    const destination = juniorHighEventArea(areaId, juniorGrade);
    const area = [destination, `neighbor-${destination}`].find(a => hasActor(a, eventKey));
    const available = area !== undefined && !registered(area, eventKey) && !birthday(area, eventKey) &&
      availableOptionalEvent(position.stageId, area, eventKey, story.choices, undefined, juniorGrade)?.event.id === id;
    add(id, labels[id] ?? title, available);
  }

  const parkArea = 'town-main';
  const parkKey = 'park.friend';
  const park = hasActor(parkArea, parkKey) ? registered(parkArea, parkKey) : undefined;
  add(JH_PARK_PROJECT_ID, '公園：ハルとキャッチボールをする', park?.scene.event.id === JH_PARK_PROJECT_ID);

  const classroom = juniorHighClassroom(juniorGrade).areaIds[0];
  const classmate = 'school.classmate';
  const gift = hasActor(classroom, classmate) && !registered(classroom, classmate)
    ? birthday(classroom, classmate) : undefined;
  add(JH_GIFT_PREPARE_ID, '教室：アオイと話す', gift === JH_GIFT_PREPARE_ID);
  add(JH_GIFT_ID, '教室：アオイの誕生日を祝う', gift === JH_GIFT_ID);
  return tasks;
}
