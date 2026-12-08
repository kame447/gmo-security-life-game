import type { AreaDef, SpawnPoint } from '../core/types';
import { campusChair as chair, campusFixture as fixture, campusNotice as notice, campusPerson as person,
  campusPortal as portal, campusRoom as room } from './campus-rooms';
import { NEIGHBOR_PLACES } from './towns/neighbor-plan';

export const VOCATIONAL_ENTRY: SpawnPoint = { areaId: 'vocational-lobby-interior', x: 13, y: 7, facing: 'up' };
export const VOCATIONAL_LOCATIONS = {
  workshop: { areaId: 'vocational-workshop-interior', x: 12, y: 7 },
  sharedPc: { areaId: 'vocational-computer-interior', x: 9, y: 10 },
  career: { areaId: 'vocational-career-interior', x: 11, y: 5 },
  application: { areaId: 'vocational-career-interior', x: 7, y: 10 },
  notes: { areaId: 'vocational-career-interior', x: 3, y: 9 },
} as const;
export const VOCATIONAL_TUTOR_KEY = 'vocational.workshop.tutor';

const rooms = [
  { name: '制作実習室', number: '101', areaId: VOCATIONAL_LOCATIONS.workshop.areaId, lobbyX: 4, width: 24 },
  { name: '共用PC室', number: '102', areaId: VOCATIONAL_LOCATIONS.sharedPc.areaId, lobbyX: 13, width: 20 },
  { name: 'キャリア支援室', number: '103', areaId: VOCATIONAL_LOCATIONS.career.areaId, lobbyX: 22, width: 18 },
] as const;
type Room = typeof rooms[number];

function lobby(): AreaDef {
  const area = room(VOCATIONAL_ENTRY.areaId, '隣町専門学校 玄関', 29, 10);
  portal(area, 'vocational-school-exit', { x: 13, y: 9, w: 2 },
    { areaId: 'town-neighbor', ...NEIGHBOR_PLACES.vocationalSchool.front, facing: 'down' }, 'vocational-school');
  for (const spec of rooms) {
    portal(area, `${spec.areaId}-enter`, { x: spec.lobbyX, y: 0, w: 2 },
      { areaId: spec.areaId, x: spec.width / 2 - 1, y: 12, facing: 'up' });
    notice(area, spec.lobbyX + 2, 0, 3, spec.name, [`${spec.name}は隣の扉から入れます。`], spec.number);
  }
  notice(area, 2, 6, 4, '専門学校の校内案内',
    ['左から制作実習室、共用PC室、キャリア支援室です。'], 'MAP', true);
  fixture(area, 'bench', 21, 7, 4, 1, 'up');
  fixture(area, 'plant', 26, 7);
  return area;
}

function classroom(spec: Room): AreaDef {
  const area = room(spec.areaId, `隣町専門学校 ${spec.name}`, spec.width, 15, spec.number === '101');
  portal(area, `${spec.areaId}-exit`, { x: spec.width / 2 - 1, y: 14, w: 2 },
    { areaId: VOCATIONAL_ENTRY.areaId, x: spec.lobbyX, y: 2, facing: 'down' });
  return area;
}

function workshop(): AreaDef {
  const area = classroom(rooms[0]);
  fixture(area, 'whiteboard', 6, 0, 8, 1, 'down', false);
  fixture(area, 'campus-tool-cabinet', 18, 2, 4, 1);
  fixture(area, 'campus-pinboard', 19, 8, 2, 1);
  for (const y of [4, 9]) {
    fixture(area, 'campus-project-bench', 4, y, 7, 2);
    chair(area, 5, y + 2, 'up');
    chair(area, 9, y + 2, 'up');
  }
  fixture(area, 'campus-computer-desk', 16, 5, 3, 1);
  fixture(area, 'campus-art-table', 16, 10, 5, 2);
  const { x, y } = VOCATIONAL_LOCATIONS.workshop;
  person(area, 'vocational-workshop-tutor', '実習担当の河村先生', x, y, 'teacher', VOCATIONAL_TUTOR_KEY,
    ['地図を広げるなら左の制作机へ。完成した作品は右の掲示板に並べて確認できます。']);
  person(area, 'vocational-workshop-student', '実習中の学生', 18, 7, 'univ-student', 'vocational.workshop.student',
    ['この案内を初めて見る人がどこで迷うか、友達に試してもらうんだ。'], 'up');
  return area;
}

function computerRoom(): AreaDef {
  const area = classroom(rooms[1]);
  fixture(area, 'screen', 5, 0, 7, 1, 'down', false);
  for (const x of [3, 8, 13]) {
    fixture(area, 'campus-computer-desk', x, 4, 3, 1);
    chair(area, x + 1, 5, 'up', false, true);
  }
  fixture(area, 'campus-computer-desk', 8, 10, 3, 1);
  fixture(area, 'campus-tool-cabinet', 15, 10, 3, 1);
  return area;
}

function careerRoom(): AreaDef {
  const area = classroom(rooms[2]);
  fixture(area, 'bookshelf', 2, 2, 5, 1);
  fixture(area, 'campus-advice-table', 10, 6, 4, 2);
  chair(area, 11, 8, 'up');
  fixture(area, 'campus-application-desk', 6, 10, 3, 1);
  fixture(area, 'campus-leaflet-rack', 3, 9, 2, 1);
  fixture(area, 'bench', 13, 11, 3, 1, 'up');
  return area;
}

export const VOCATIONAL_AREA_FACTORIES: readonly (() => AreaDef)[] = [lobby, workshop, computerRoom, careerRoom];
